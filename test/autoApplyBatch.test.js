import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import User from '../src/models/User.js';
import Application from '../src/models/Application.js';
import ApplicationEvent from '../src/models/ApplicationEvent.js';
import Attempt from '../src/models/AutoApplyAttempt.js';
import * as worker from '../src/services/autoApplyService.js';

const batchService = await import('../src/services/autoApplyBatchService.js').catch(() => ({}));
const profiles = await import('../src/services/autoApplyProfileService.js').catch(() => ({}));
const details = { name: 'Ada Example', firstName: 'Ada', lastName: 'Example', email: 'ada@example.test', phone: '+919876543210', location: 'Bengaluru', linkedin: '', website: '' };
const field = (key, label, kind = 'text') => ({ key, label, kind, required: true, maxLength: 5000, options: [] });
const baseFields = [field('name', 'Full name'), field('email', 'Email', 'email'), field('resume', 'Resume', 'file')];

test('selected-job batches bind authorization and pause only applications needing answers', { timeout: 90000 }, async t => {
  assert.equal(typeof batchService.createAutoApplyBatch, 'function', 'Selected jobs need a durable batch API');
  assert.equal(typeof profiles.saveAutoApplyProfile, 'function', 'Application details must be explicitly saved');
  process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 }, binary: { version: '8.2.6', downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/', import.meta.url)) } });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await mongoose.connect(mongo.getUri());
  const { default: Batch } = await import('../src/models/AutoApplyBatch.js');
  const { default: Profile } = await import('../src/models/AutoApplyProfile.js');
  await Promise.all([Batch.init(), Profile.init(), Attempt.init(), Application.init(), ApplicationEvent.init()]);
  const user = { _id: new mongoose.Types.ObjectId(), email: details.email, profile: { name: details.name }, sessionVersion: 0, resumeFeaturesAllowed: true };
  const other = { _id: new mongoose.Types.ObjectId(), email: 'other@example.test', sessionVersion: 0, resumeFeaturesAllowed: true };
  await User.collection.insertMany([user, other]);
  const ids = Array.from({ length: 8 }, () => String(new mongoose.Types.ObjectId()));
  const changedPdfs = new Map();
  const targetOverrides = new Map();
  const loadSource = async (_owner, id) => ({ job: { _id: id, status: 'active', title: `Engineer ${ids.indexOf(id) + 1}`, company: 'Example',
    applicationUrl: targetOverrides.get(id) || `https://jobs.lever.co/example/12345678-1234-1234-1234-${String(ids.indexOf(id) + 1).padStart(12, '0')}` },
    pdf: Buffer.from(changedPdfs.get(id) || '%PDF-current'), generationId: `generation-${id}`, jobHash: `job-${id}`, profile: details });
  let sends = 0; let uncertain = false; const sentAnswers = [];
  const browser = {
    inspect: async ({ url }) => ({ manifest: { fields: url.includes('000000000001') ? baseFields : [...baseFields, field('why', 'Why this employer?', 'textarea')], action: 'https://jobs.lever.co/example/submit', method: 'post' } }),
    submit: async ({ beforeSubmit, answers }) => { await beforeSubmit(); sends++; sentAnswers.push(answers); return uncertain ? { status: 'unconfirmed', reason: 'No acknowledgement.' } : { status: 'applied', confirmation: 'Application received' }; },
  };
  const options = { enabled: true, loadSource, browser, settings: {} };
  let batch;
  const prepare = async (jobIds, requestKey) => {
    const preview = await batchService.previewAutoApplyBatch(user, { jobIds }, options);
    return { requestKey, profileRevision: preview.profileRevision, confirmed: true,
      jobs: preview.items.map(({ jobId, sourceKey }) => ({ jobId, sourceKey })) };
  };

  await t.test('profiles are private, revision checked and confirmed', async () => {
    assert.equal((await profiles.getAutoApplyProfile(user)).revision, 0);
    await assert.rejects(profiles.saveAutoApplyProfile(user, { revision: 0, details, savedAnswers: [] }), /confirm/i);
    const saved = await profiles.saveAutoApplyProfile(user, { revision: 0, confirmed: true, details, savedAnswers: [] });
    assert.equal(saved.revision, 1);
    assert.ok(saved.confirmedAt);
    assert.equal((await profiles.getAutoApplyProfile(other)).details.email, other.email);
    await assert.rejects(profiles.saveAutoApplyProfile(user, { revision: 0, confirmed: true, details, savedAnswers: [] }), /changed|reload/i);
  });

  await t.test('preflight has no side effects and rejects stale resumes or missing consent', async () => {
    const input = await prepare([ids[0], ids[1]], 'selection-1');
    assert.equal(await Attempt.countDocuments(), 0);
    await assert.rejects(batchService.createAutoApplyBatch(user, { ...input, confirmed: false }, options), /authoriz|confirm/i);
    changedPdfs.set(ids[0], '%PDF-changed');
    await assert.rejects(batchService.createAutoApplyBatch(user, input, options), /changed|resume/i);
    assert.equal(await Attempt.countDocuments(), 0);
    changedPdfs.clear();
    const results = await Promise.all([batchService.createAutoApplyBatch(user, input, options), batchService.createAutoApplyBatch(user, input, options)]);
    batch = results[0];
    assert.equal(batch.id, results[1].id);
    assert.equal(await Batch.countDocuments(), 1);
    assert.equal(await Attempt.countDocuments(), 2);
    await assert.rejects(batchService.getAutoApplyBatch(other._id, batch.id), error => error.statusCode === 404);
    await assert.rejects(batchService.createAutoApplyBatch(user, { ...input, jobs: [input.jobs[0]] }, options), /key|selection/i);
    await profiles.saveAutoApplyProfile(user, { revision: 1, confirmed: true, details: { ...details, name: 'Changed Later' }, savedAnswers: [] });
    assert.equal((await batchService.createAutoApplyBatch(user, input, options)).id, batch.id);
  });

  await t.test('known answers submit under the original snapshot while missing questions pause', async () => {
    for (let i = 0; i < 5; i++) await worker.processAutoApplyQueue(options);
    const progress = await batchService.getAutoApplyBatch(user._id, batch.id);
    assert.equal(progress.items.find(item => item.jobId === ids[0]).status, 'applied');
    assert.equal(progress.items.find(item => item.jobId === ids[1]).status, 'review');
    assert.equal(sends, 1);
    assert.equal(sentAnswers[0].name, details.name, 'Later profile edits must not change an authorized application');
    assert.equal(await Application.countDocuments({ status: 'applied' }), 1);
  });

  await t.test('explicitly remembered answers can complete subsequent jobs at that employer', async () => {
    const row = (await batchService.getAutoApplyBatch(user._id, batch.id)).items.find(item => item.jobId === ids[1]);
    await worker.approveAutoApplyAttempt(user, row.id, { reviewToken: row.reviewToken, confirm: true, rememberAnswers: true,
      answers: { name: details.name, email: details.email, why: 'I use Example products.' } }, options);
    await worker.processAutoApplyQueue(options);
    const profile = await profiles.getAutoApplyProfile(user);
    assert.equal(profile.savedAnswers.length, 1);
    assert.equal(profile.savedAnswers[0].employer, 'jobs.lever.co/example');
    const next = await batchService.createAutoApplyBatch(user, await prepare([ids[2]], 'selection-2'), options);
    await worker.processAutoApplyQueue(options);
    await worker.processAutoApplyQueue(options);
    assert.equal((await batchService.getAutoApplyBatch(user._id, next.id)).items[0].status, 'applied');
    assert.equal(sends, 3);
  });

  await t.test('cancelled and unconfirmed applications are never sent again automatically', async () => {
    const next = await batchService.createAutoApplyBatch(user, await prepare([ids[3], ids[4]], 'selection-3'), options);
    await worker.cancelAutoApplyAttempt(user._id, next.items[0].id);
    uncertain = true;
    for (let i = 0; i < 5; i++) await worker.processAutoApplyQueue(options);
    const progress = await batchService.getAutoApplyBatch(user._id, next.id);
    assert.equal(progress.items[0].status, 'cancelled');
    assert.equal(progress.items[1].status, 'unconfirmed');
    assert.equal(sends, 4);
    assert.equal(await Application.countDocuments({ status: 'applied' }), 3);
    const preview = await batchService.previewAutoApplyBatch(user, { jobIds: [ids[4]] }, options);
    assert.equal(preview.items[0].eligible, false);
  });

  await t.test('duplicate job records cannot submit the same employer vacancy twice', async () => {
    targetOverrides.set(ids[6], 'https://jobs.lever.co/example/12345678-1234-1234-1234-000000000001');
    assert.equal((await batchService.previewAutoApplyBatch(user, { jobIds: [ids[6]] }, options)).items[0].eligible, false);
    targetOverrides.clear();
    targetOverrides.set(ids[7], 'https://jobs.lever.co/example/12345678-1234-1234-1234-000000000007');
    const preview = await batchService.previewAutoApplyBatch(user, { jobIds: [ids[6], ids[7]] }, options);
    assert.equal(preview.items[0].eligible, true);
    assert.equal(preview.items[1].eligible, false);
    targetOverrides.clear();
  });

  await t.test('malformed or oversized selections are rejected before creating attempts', async () => {
    const before = await Attempt.countDocuments();
    for (const jobs of [{}, 'not-a-list', [null], []]) {
      await assert.rejects(batchService.createAutoApplyBatch(user, { confirmed: true, requestKey: 'bad-selection', profileRevision: 1, jobs }, options), error => error.statusCode === 400);
    }
    await assert.rejects(batchService.previewAutoApplyBatch(user, { jobIds: Array.from({ length: 11 }, () => String(new mongoose.Types.ObjectId())) }, options), error => error.statusCode === 400);
    assert.equal(await Attempt.countDocuments(), before);
  });

  await t.test('concurrent worker processes share one browser slot', async () => {
    const next = await batchService.createAutoApplyBatch(user, await prepare([ids[6], ids[7]], 'selection-concurrent'), options);
    let release, enter;
    const started = new Promise(resolve => { enter = resolve; });
    const wait = new Promise(resolve => { release = resolve; });
    const first = worker.processAutoApplyQueue({ ...options, browser: { ...browser, inspect: async input => { enter(); await wait; return browser.inspect(input); } } });
    await started;
    try { assert.equal((await worker.processAutoApplyQueue(options)).processed, 0); }
    finally { release(); await first; }
    for (const item of next.items) await worker.cancelAutoApplyAttempt(user._id, item.id);
    assert.equal(sends, 4);
  });

  await t.test('request replay stays idempotent before the managed secondary index rollout', async () => {
    const jobId = String(new mongoose.Types.ObjectId());
    targetOverrides.set(jobId, 'https://jobs.lever.co/example/12345678-1234-1234-1234-000000000009');
    const input = await prepare([jobId], 'without-secondary-index');
    await Batch.collection.dropIndex('user_1_requestKey_1');
    try {
      const results = await Promise.all([batchService.createAutoApplyBatch(user, input, options), batchService.createAutoApplyBatch(user, input, options)]);
      assert.equal(results[0].id, results[1].id);
      assert.equal(await Batch.countDocuments({ user: user._id, requestKey: input.requestKey }), 1);
      assert.equal(results[0].items[0].status, 'queued_inspection');
      await worker.cancelAutoApplyAttempt(user._id, results[0].items[0].id);
    } finally { await Batch.createIndexes(); targetOverrides.delete(jobId); }
  });

  await t.test('equivalent Greenhouse URLs are rejected at preview, creation and the final send boundary, including legacy attempts', async () => {
    const [firstId, aliasId] = [String(new mongoose.Types.ObjectId()), String(new mongoose.Types.ObjectId())];
    targetOverrides.set(firstId, 'https://boards.greenhouse.io/example/jobs/123/');
    targetOverrides.set(aliasId, 'https://job-boards.greenhouse.io/example/jobs/123');
    const application = new mongoose.Types.ObjectId();
    const first = { ...worker.buildAutoApplyAttempt(await loadSource(user, firstId), user, application),
      _id: `${user._id}:${firstId}`, user: user._id, job: new mongoose.Types.ObjectId(firstId), status: 'applied', submitStartedAt: new Date() };
    delete first.targetKey;
    await Attempt.collection.insertOne(first);
    assert.equal((await batchService.previewAutoApplyBatch(user, { jobIds: [aliasId] }, options)).items[0].eligible, false);
    const profile = await profiles.getAutoApplyProfile(user);
    const input = { requestKey: 'greenhouse-alias', profileRevision: profile.revision, confirmed: true,
      jobs: [{ jobId: aliasId, sourceKey: worker.autoApplySourceKey(await loadSource(user, aliasId)) }] };
    const skipped = await batchService.createAutoApplyBatch(user, input, options);
    assert.equal(skipped.items[0].status, 'skipped');
    await Attempt.create({ ...worker.buildAutoApplyAttempt(await loadSource(user, aliasId), user, application),
      _id: `${user._id}:${aliasId}`, user: user._id, job: aliasId, status: 'queued_submission', approvedAt: new Date(),
      manifest: { fields: baseFields }, answers: { name: details.name, email: details.email } });
    await worker.processAutoApplyQueue(options);
    assert.equal((await Attempt.findById(`${user._id}:${aliasId}`).lean()).status, 'blocked');
    assert.equal(sends, 4, 'Equivalent legacy URLs must never cause a second send');
    await Attempt.deleteMany({ user: user._id, job: { $in: [firstId, aliasId] } });
    const preview = await batchService.previewAutoApplyBatch(user, { jobIds: [firstId, aliasId] }, options);
    assert.deepEqual(preview.items.map(item => item.eligible), [true, false]);
    const together = await batchService.createAutoApplyBatch(user, { ...input, requestKey: 'greenhouse-alias-together',
      jobs: await Promise.all([firstId, aliasId].map(async jobId => ({ jobId, sourceKey: worker.autoApplySourceKey(await loadSource(user, jobId)) }))) }, options);
    assert.deepEqual(together.items.map(item => item.status), ['queued_inspection', 'skipped']);
    await worker.cancelAutoApplyAttempt(user._id, together.items[0].id);
    targetOverrides.delete(firstId); targetOverrides.delete(aliasId);
  });

  await t.test('older pending selections remain visible, history is paged and finished work is included in incremental refreshes', async () => {
    const jobId = String(new mongoose.Types.ObjectId());
    const data = worker.buildAutoApplyAttempt(await loadSource(other, jobId), other, new mongoose.Types.ObjectId());
    const attemptId = `${other._id}:${jobId}`;
    const rows = Array.from({ length: 8 }, (_, i) => ({ _id: randomUUID(), user: other._id, requestKey: `history-${i}`, requestHash: 'hash',
      profileRevision: 1, profileSnapshot: { details, savedAnswers: [] }, authorizedAt: new Date('2025-01-01'), sessionVersion: 0,
      createdAt: new Date(Date.UTC(2025, 0, i + 1)), updatedAt: new Date(Date.UTC(2025, 0, i + 1)),
      items: [{ jobId, ...(i === 0 ? { attemptId, reviewToken: data.reviewToken } : { skipReason: 'Unavailable' }) }] }));
    await Attempt.create({ ...data, _id: attemptId, user: other._id, job: jobId, batchId: rows[0]._id, status: 'review' });
    await Batch.insertMany(rows);
    const first = await batchService.listAutoApplyBatches(other._id, { enabled: true });
    assert.ok(first.batches.some(row => row.id === rows[0]._id), 'An old application needing answers must remain accessible');
    assert.equal(first.batches.length, 6);
    assert.ok(first.nextCursor);
    const older = await batchService.listAutoApplyBatches(other._id, { enabled: true, cursor: first.nextCursor });
    assert.equal(older.nextCursor, null);
    assert.equal(new Set([...first.batches, ...older.batches].map(row => row.id)).size, 8);
    await worker.cancelAutoApplyAttempt(other._id, attemptId);
    const refreshed = await batchService.listAutoApplyBatches(other._id, { enabled: true, updatedSince: first.checkedAt });
    assert.equal(refreshed.batches.find(row => row.id === rows[0]._id)?.items[0].status, 'cancelled', 'An old pending row must receive its final outcome');
    await assert.rejects(batchService.listAutoApplyBatches(other._id, { cursor: 'invalid' }), error => error.statusCode === 400);
    await assert.rejects(batchService.listAutoApplyBatches(other._id, { updatedSince: 'invalid' }), error => error.statusCode === 400);
    await Attempt.deleteOne({ _id: attemptId });
    await Batch.deleteMany({ user: other._id });
  });

  await t.test('revoked resume access blocks queued jobs and deletion removes private application data', async () => {
    const next = await batchService.createAutoApplyBatch(user, await prepare([ids[5]], 'selection-4'), options);
    await User.updateOne({ _id: user._id }, { $set: { resumeFeaturesAllowed: false } });
    await worker.processAutoApplyQueue(options);
    assert.equal((await batchService.getAutoApplyBatch(user._id, next.id)).items[0].status, 'blocked');
    assert.equal(sends, 4);
    await User.deleteOne({ _id: user._id });
    await worker.cleanupInactiveAutoApplyData(user._id);
    assert.equal(await Batch.countDocuments({ user: user._id }), 0);
    assert.equal(await Profile.countDocuments({ user: user._id }), 0);
  });
});
