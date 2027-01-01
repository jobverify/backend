import assert from 'node:assert/strict';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import AdminAudit from '../src/models/AdminAudit.js';
import BlacklistedToken from '../src/models/BlacklistedToken.js';
import User from '../src/models/User.js';
import Job from '../src/models/Job.js';
import { currentVacancy } from '../src/jobVerification/engine.js';
import { checkAtsVacancyAvailability } from '../src/services/atsVacancyAvailability.js';
import { recheckApplicationAvailability } from '../src/services/applicationAvailabilityService.js';
import { readJobDatasetSummary } from '../src/services/jobDatasetSummaryService.js';
import { getVacancyRecheckSchedule, tickVacancyRecheckSchedule, updateVacancyRecheckSchedule } from '../src/services/vacancyRecheckSchedule.js';
import { getApplicationAvailability } from '../src/utils/applicationAvailability.js';
import { applyPublicJobVisibility } from '../src/utils/publicJobVisibility.js';

test('admin vacancy rechecks persist independently and only one worker claims a due run', { timeout: 120_000 }, async t => {
  const mongo = await MongoMemoryServer.create({ binary: { version: '8.2.6',
    downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/', import.meta.url)) } });
  await mongoose.connect(mongo.getUri(), { autoIndex: false });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });

  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'vacancy-recheck-test-secret-with-32-characters';
  t.after(() => { if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret; });
  t.mock.method(User, 'findById', id => ({ select: async () => ({ _id: id, role: id === 'admin' ? 'admin' : 'user', isVerified: true }) }));
  t.mock.method(BlacklistedToken, 'findOne', async () => null);
  t.mock.method(AdminAudit, 'create', async () => ({}));

  const { default: adminRoutes } = await import('../src/routes/adminRoutes.js');
  const app = express();
  app.use(express.json()).use('/api/admin', adminRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const request = async (method, suffix = '', { user = 'admin', body } = {}) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/pipeline/vacancy-rechecks${suffix}`, {
      method,
      headers: { 'Content-Type': 'application/json',
        ...(user ? { Authorization: `Bearer ${jwt.sign({ id: user }, process.env.JWT_SECRET)}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, payload: await response.json() };
  };
  for (const [method, suffix] of [['GET', ''], ['PUT', ''], ['POST', '/run']]) {
    assert.equal((await request(method, suffix, { user: null })).status, 401);
    assert.equal((await request(method, suffix, { user: 'member' })).status, 403);
  }
  const initial = (await request('GET')).payload.data;
  assert.equal(initial.enabled, true);
  assert.equal(initial.intervalMinutes, 1);
  const body = { enabled: false, mode: 'daily', time: '04:30', revision: initial.revision };
  assert.equal((await request('PUT', '', { body: { ...body, time: '24:00' } })).status, 400);
  assert.equal((await request('PUT', '', { body: { ...body, mode: 'interval', intervalMinutes: 0 } })).status, 400);
  const paused = await request('PUT', '', { body });
  assert.equal(paused.payload.data.nextRunAt, null);
  assert.equal((await request('PUT', '', { body })).status, 409);

  let now = Date.now();
  let runs = 0;
  const recheck = async () => { runs++; return { checked: 1, open: 1, closed: 0, inconclusive: 0, failed: 0 }; };
  const clock = () => now;
  assert.equal(await tickVacancyRecheckSchedule({ clock, recheck }), null);
  assert.equal((await request('POST', '/run')).status, 202);
  assert.equal((await request('POST', '/run')).status, 409);
  now = Date.now();
  await Promise.all([tickVacancyRecheckSchedule({ clock, recheck }), tickVacancyRecheckSchedule({ clock, recheck })]);
  assert.equal(runs, 1);
  const afterManual = await getVacancyRecheckSchedule({ now });
  assert.equal(afterManual.enabled, false);
  assert.equal(afterManual.state, 'idle');
  assert.equal(afterManual.lastRun.trigger, 'manual');
  assert.equal(afterManual.lastRun.open, 1);

  await t.test('a schedule edit during a run owns the next planned start', async () => {
    const scheduled = await updateVacancyRecheckSchedule({ enabled: true, mode: 'interval', intervalMinutes: 5,
      revision: afterManual.revision }, { now });
    now = +scheduled.nextRunAt - 1;
    assert.equal(await tickVacancyRecheckSchedule({ clock, recheck }), null);
    now++;
    let start;
    let finish;
    const started = new Promise(resolve => { start = resolve; });
    const waitForFinish = new Promise(resolve => { finish = resolve; });
    const task = tickVacancyRecheckSchedule({ clock, recheck: async () => { start(); await waitForFinish; return recheck(); } });
    await started;
    assert.equal((await getVacancyRecheckSchedule({ now })).state, 'running');
    const edited = await updateVacancyRecheckSchedule({ enabled: true, mode: 'daily', time: '12:30',
      revision: scheduled.revision }, { now });
    finish();
    assert.equal((await task).trigger, 'schedule');
    assert.deepEqual((await getVacancyRecheckSchedule({ now })).nextRunAt, edited.nextRunAt);
  });

  await t.test('exact ATS results keep confirmation history, close after a repeat miss, and can reopen', async () => {
    let checkAt = new Date('2026-12-30T06:00:00Z');
    const url = 'https://job-boards.greenhouse.io/acme/jobs/12345';
    const job = {
      _id: new mongoose.Types.ObjectId(), title: 'Engineering Intern', company: 'Acme', location: 'Pune, India',
      jobType: 'Internship', jobId: '12345', source: 'acme', status: 'active', isPublicIndia: true,
      sourceUrl: url, applyUrl: url, postedAt: new Date('2026-12-29T06:00:00Z'),
      sourceDescription: 'Build, test, and support production software with a team of engineers.',
    };
    await Job.collection.insertMany([job, { ...job, _id: new mongoose.Types.ObjectId(), applicationUrlIsGeneric: true }]);
    let status = 200;
    const check = async (target, options) => {
      assert.equal(target, 'https://boards-api.greenhouse.io/v1/boards/acme/jobs/12345');
      assert.equal(options.accept, 'application/json');
      return { url: target, status, body: JSON.stringify({ id: 12345, title: job.title }), observedAt: checkAt.toISOString() };
    };
    const checkAts = row => checkAtsVacancyAvailability(row, { now: () => checkAt, verify: (record, target) => currentVacancy(record, target, check) });
    const refresh = () => recheckApplicationAvailability({ now: checkAt, checkAts });
    const stored = () => Job.findById(job._id).lean();
    const visible = async options => Boolean(await Job.exists(applyPublicJobVisibility({ _id: job._id, status: 'active' }, {}, checkAt, options)));
    const first = await refresh();
    assert.deepEqual(first, { checked: 1, open: 1, closed: 0, inconclusive: 0, failed: 0 });
    const openedAt = checkAt;
    assert.deepEqual((await stored()).applicationAvailability.lastVerifiedAt, openedAt);

    status = 404;
    checkAt = (await stored()).applicationAvailability.nextCheckAt;
    assert.equal((await refresh()).inconclusive, 1);
    assert.equal(await visible(), true);
    assert.equal(getApplicationAvailability(await stored(), url, checkAt).status, 'available');
    checkAt = (await stored()).applicationAvailability.nextCheckAt;
    assert.equal((await refresh()).closed, 1);
    assert.equal(await visible(), false);
    assert.equal(await visible({ includeClosedVacancies: true }), true);
    assert.equal((await readJobDatasetSummary()).totalJobs, 1);

    status = 429;
    checkAt = (await stored()).applicationAvailability.nextCheckAt;
    assert.equal((await refresh()).inconclusive, 1);
    assert.equal(await visible(), false);
    const closed = await stored();
    assert.equal(getApplicationAvailability(closed, url, checkAt).status, 'unavailable');
    assert.deepEqual(closed.applicationAvailability.lastVerifiedAt, openedAt);

    status = 200;
    checkAt = closed.applicationAvailability.nextCheckAt;
    assert.equal((await refresh()).open, 1);
    assert.equal(await visible(), true);
    const reopened = await stored();
    assert.deepEqual(reopened.applicationAvailability.lastVerifiedAt, checkAt);
    assert.equal((await readJobDatasetSummary()).totalJobs, 2);
  });
});
