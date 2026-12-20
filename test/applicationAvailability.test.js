import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeResponseJob } from '../src/controllers/jobController.js';

const url = 'https://hrmax.myadrenalin.com/CandidateMAX/#/?CompanyID=ECON';
const checkedAt = new Date('2026-12-20T08:00:00Z');

for (const status of ['temporarily_unavailable', 'unverified', 'unavailable']) {
  test(`a non-Workday ${status} observation pauses Apply without expiring the listing`, () => {
    const job = normalizeResponseJob({ title: 'Machine Learning Engineer Trainee',
      status: 'active', applyUrl: url, applicationAvailability: {
        url, status, reason: 'The employer portal could not confirm applications.', checkedAt,
        nextCheckAt: new Date('2026-12-21T08:00:00Z'),
      } });
    assert.equal(job.applicationStatus, status);
    assert.match(job.applicationStatusReason, /could not confirm/);
    assert.equal(job.status, 'active');
    assert.equal(job.applicationUrl, url);
  });
}

test('unchecked CandidateMAX portals are unconfirmed rather than assumed available', () => {
  assert.equal(normalizeResponseJob({ applyUrl: url }).applicationStatus, 'unverified');
});

test('a successful check for a different company cannot enable the current portal', () => {
  const job = normalizeResponseJob({ applyUrl: url, applicationAvailability: {
    url: 'https://hrmax.myadrenalin.com/CandidateMAX/#/?CompanyID=OTHER',
    status: 'available', checkedAt: new Date(), nextCheckAt: new Date(Date.now() + 86400000),
  } });
  assert.equal(job.applicationStatus, 'unverified');
});

test('an expired successful CandidateMAX check must be verified again', () => {
  const job = normalizeResponseJob({ applyUrl: url, applicationAvailability: {
    url, status: 'available', checkedAt: new Date('2020-01-01'), nextCheckAt: new Date('2020-01-02'),
  } });
  assert.equal(job.applicationStatus, 'unverified');
});

test('a generic employer portal is not a confirmed application route', () => {
  assert.equal(normalizeResponseJob({ applyUrl: 'https://careers.example.test/',
    applicationUrlIsGeneric: true }).applicationStatus, 'unverified');
});

test('opening an existing CandidateMAX listing checks and persists its failed application portal', async t => {
  const { getJobById } = await import('../src/controllers/jobController.js');
  const { default: Job } = await import('../src/models/Job.js');
  const raw = { _id: '665f47f5f65f3f4d2e1d1001', title: 'Machine Learning Engineer Trainee',
    company: 'VisAI Labs', status: 'active', city: 'Chennai', applyUrl: url,
    sourceUrl: 'https://visailabs.com/careers/' };
  t.mock.method(Job, 'findOne', async () => raw);
  const writes = [];
  for (const method of ['updateOne', 'updateMany']) t.mock.method(Job, method, (filter, update) => ({ exec: async () => { writes.push({ filter, update }); return { matchedCount: 1, modifiedCount: 1 }; } }));
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    IsValid: false, ErrorMessage: 'Internal System Error Contact Your Administrator', Data: [],
  }), { status: 200 }));
  const res = { set() { return this; }, status(value) { this.statusCode = value; return this; },
    json(body) { this.body = body; return this; } };
  await getJobById({ params: { id: raw._id }, siteSettings: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.applicationStatus, 'temporarily_unavailable');
  assert.equal(res.body.data.status, 'active');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].filter.applyUrl, url);
});

test('unconfirmed applications cannot be promoted, including unchecked shared portals', async () => {
  const { isApplicationPromotionEligible } = await import('../src/utils/applicationAvailability.js');
  for (const entry of [
    { applyUrl: url },
    { applyUrl: 'https://careers.example.test/', applicationUrlIsGeneric: true },
    ...['temporarily_unavailable', 'unverified', 'unavailable'].map(status => ({
      applyUrl: 'https://careers.example.test/role', applicationAvailability: {
        url: 'https://careers.example.test/role', status, checkedAt: new Date(), nextCheckAt: new Date(Date.now() + 3600000),
      },
    })),
  ]) assert.equal(isApplicationPromotionEligible(entry), false);
});

test('expired Workday failure observations do not block promotion after the detail state has expired', async () => {
  const { isApplicationPromotionEligible } = await import('../src/utils/applicationAvailability.js');
  const listing = { applyUrl: 'https://example.wd1.myworkdayjobs.com/jobs/job/IN/role',
    workdayApplicationStatus: 'temporarily_unavailable', workdayApplicationStatusCheckedAt: new Date('2020-01-01') };
  assert.equal(normalizeResponseJob(listing).applicationStatus, 'available');
  assert.equal(isApplicationPromotionEligible(listing), true);
});
