import assert from 'node:assert/strict';
import test from 'node:test';
import { createApplicationAvailabilityChecker } from '../src/services/applicationAvailabilityService.js';
import { applicationAvailabilityPatch } from '../src/utils/applicationAvailability.js';

const url = 'https://hrmax.myadrenalin.com/CandidateMAX/#/?CompanyID=ECON';
const job = { title: 'Machine Learning Engineer Trainee', city: 'Chennai', company: 'VisAI Labs', applyUrl: url };
const vacancy = { JOB_REQUEST_CODE: 'REQ-003', FUNCTION_NAME: job.title, LOCATION_NAME: 'Chennai', OFFER_FILLED: '0' };
const healthy = {
  landing: { IsValid: true, ErrorMessage: null, Data: [{ Header: [{ HeaderID: 'header' }], News: [], CompanyDetails: [], SocialConnect: [], DigitalHr: [] }] },
  search: { IsValid: true, ErrorMessage: null, Data: [] },
  vacancies: { IsValid: true, ErrorMessage: null, Data: [{ VacancyInformation: [vacancy], AppliedStatus: [] }] },
};
const makeFetch = (replies = healthy, requests = []) => async (target, init) => {
  requests.push({ target, body: JSON.parse(init.body) });
  assert.equal(new URL(target).origin, 'https://hrmax.myadrenalin.com');
  assert.equal(init.redirect, 'error');
  const key = target.endsWith('/GetLandingPage') ? 'landing'
    : target.endsWith('/GetSearchList') ? 'search'
      : target.endsWith('/GetVacancyInformationWithoutToken') ? 'vacancies' : null;
  assert.ok(key, 'Only observed read-only portal endpoints are allowed');
  return new Response(JSON.stringify(replies[key]), { status: 200, headers: { 'content-type': 'application/json' } });
};

test('HTTP 200 API errors pause applications without declaring the job closed', async () => {
  const check = createApplicationAvailabilityChecker({ fetchImpl: makeFetch({ ...healthy,
    search: { IsValid: false, ErrorMessage: 'Internal System Error Contact Your Administrator', Data: [] } }) });
  const result = await check(job);
  assert.equal(result.status, 'temporarily_unavailable');
  assert.equal(result.reasonCode, 'portal_api_error');
  assert.equal(result.url, url);
  assert.equal(result.failureCount, 1);
});

test('missing landing headers cannot verify applications even if a vacancy payload exists', async () => {
  const check = createApplicationAvailabilityChecker({ fetchImpl: makeFetch({ ...healthy,
    landing: { ...healthy.landing, Data: [{ Header: [], CompanyDetails: [] }] } }) });
  assert.equal((await check(job)).status, 'temporarily_unavailable');
});

test('a healthy empty vacancy list leaves the advertised job unconfirmed', async () => {
  const check = createApplicationAvailabilityChecker({ fetchImpl: makeFetch({ ...healthy,
    vacancies: { ...healthy.vacancies, Data: [{ VacancyInformation: [], AppliedStatus: [] }] } }) });
  const result = await check(job);
  assert.equal(result.status, 'unverified');
  assert.equal(result.reasonCode, 'role_not_confirmed');
});

test('shared portal requests retain independent title and location matching for every job', async () => {
  const requests = [];
  const check = createApplicationAvailabilityChecker({ fetchImpl: makeFetch(healthy, requests) });
  const results = await Promise.all([check(job), check({ ...job, title: 'QA Analyst Trainee' }),
    check({ ...job, city: 'Bangalore' })]);
  assert.deepEqual(results.map(r => r.status), ['available', 'unverified', 'unverified']);
  assert.equal(requests.length, 3);
  assert.deepEqual(requests.find(r => r.target.endsWith('GetVacancyInformationWithoutToken')).body,
    { CompanyID: 'ECON', Flag: 'OP' });
  assert.ok(results[0].lastVerifiedAt instanceof Date);
});

test('a filled role and a malformed vacancy response do not enable Apply', async () => {
  for (const vacancies of [
    { ...healthy.vacancies, Data: [{ VacancyInformation: [{ ...vacancy, OFFER_FILLED: '1' }] }] },
    { IsValid: true, Data: [{}] },
  ]) {
    const check = createApplicationAvailabilityChecker({ fetchImpl: makeFetch({ ...healthy, vacancies }) });
    assert.notEqual((await check(job)).status, 'available');
  }
});

test('company parameters are preserved and different company portals do not share observations', async () => {
  const requests = [];
  const check = createApplicationAvailabilityChecker({ fetchImpl: makeFetch(healthy, requests) });
  await Promise.all([check(job), check({ ...job, applyUrl: url.replace('ECON', 'OTHER') })]);
  assert.equal(requests.length, 6);
  assert.deepEqual([...new Set(requests.map(r => r.body.CompanyID))].sort(), ['ECON', 'OTHER']);
});

test('missing company scope is unconfirmed and lookalike hosts are never fetched', async () => {
  const check = createApplicationAvailabilityChecker({ fetchImpl: async () => { throw new Error('Unexpected request'); } });
  assert.equal((await check({ ...job, applyUrl: 'https://hrmax.myadrenalin.com/CandidateMAX/' })).status, 'unverified');
  assert.equal(await check({ ...job, applyUrl: 'https://hrmax.myadrenalin.com.evil.test/CandidateMAX/#/?CompanyID=ECON' }), null);
});

test('failures back off, recover, and preserve the last successful verification', async () => {
  let instant = new Date('2026-12-20T08:00:00Z');
  let broken = true;
  const requests = [];
  const check = createApplicationAvailabilityChecker({ now: () => new Date(instant),
    fetchImpl: (...args) => makeFetch(broken ? { ...healthy,
      search: { IsValid: false, ErrorMessage: 'Internal System Error', Data: [] } } : healthy, requests)(...args) });
  const first = await check(job);
  assert.equal(first.nextCheckAt.toISOString(), '2026-12-20T08:15:00.000Z');
  await check({ ...job, applicationAvailability: first });
  assert.equal(requests.length, 3);
  instant = new Date(first.nextCheckAt);
  const second = await check({ ...job, applicationAvailability: first });
  assert.equal(second.nextCheckAt.toISOString(), '2026-12-20T10:15:00.000Z');
  assert.equal(second.failureCount, 2);
  broken = false;
  instant = new Date(second.nextCheckAt);
  const recovered = await check({ ...job, applicationAvailability: second });
  assert.equal(recovered.status, 'available');
  assert.equal(recovered.failureCount, 0);
  assert.equal(recovered.lastVerifiedAt.toISOString(), '2026-12-20T10:15:00.000Z');
  broken = true;
  instant = new Date(recovered.nextCheckAt);
  const failedAgain = await check({ ...job, applicationAvailability: recovered });
  assert.equal(failedAgain.lastVerifiedAt.toISOString(), recovered.lastVerifiedAt.toISOString());
});

test('a network failure cannot fall back to available', async () => {
  const check = createApplicationAvailabilityChecker({ fetchImpl: async () => { throw new Error('timeout'); } });
  assert.equal((await check(job)).status, 'temporarily_unavailable');
});

test('rescraping an unavailable application preserves its earlier successful verification', () => {
  const old = { url, status: 'available', checkedAt: new Date('2026-12-19'), lastVerifiedAt: new Date('2026-12-19') };
  const patch = applicationAvailabilityPatch({ applicationAvailability: { url, status: 'temporarily_unavailable',
    checkedAt: new Date('2026-12-20'), failureCount: 1 } }, { applicationAvailability: old });
  assert.equal(patch.applicationAvailability.lastVerifiedAt.toISOString(), '2026-12-19T00:00:00.000Z');
});

test('older scraper observations cannot replace newer application verification', () => {
  const previous = { url, status: 'available', checkedAt: new Date('2026-12-20T09:00:00Z'),
    lastVerifiedAt: new Date('2026-12-20T09:00:00Z'), nextCheckAt: new Date('2026-12-21T09:00:00Z'), failureCount: 0 };
  const patch = applicationAvailabilityPatch({ applicationAvailability: { url, status: 'temporarily_unavailable',
    checkedAt: new Date('2026-12-20T08:00:00Z'), failureCount: 1 } }, { applicationAvailability: previous });
  assert.equal(patch.applicationAvailability.status, 'available');
  assert.equal(patch.applicationAvailability.lastVerifiedAt.toISOString(), '2026-12-20T09:00:00.000Z');
});

test('a rescrape preserves retry backoff even when it did not load the previous observation', () => {
  const previous = { url, status: 'temporarily_unavailable', checkedAt: new Date('2026-12-20T08:00:00Z'),
    failureCount: 1, lastVerifiedAt: new Date('2026-12-19T08:00:00Z') };
  const patch = applicationAvailabilityPatch({ applicationAvailability: { url, status: 'temporarily_unavailable',
    checkedAt: new Date('2026-12-20T08:15:00Z'), failureCount: 1 } }, { applicationAvailability: previous });
  assert.equal(patch.applicationAvailability.failureCount, 2);
  assert.equal(patch.applicationAvailability.nextCheckAt.toISOString(), '2026-12-20T10:15:00.000Z');
});

test('a landing entry without HeaderID is broken configuration, not working applications', async () => {
  const check = createApplicationAvailabilityChecker({ fetchImpl: makeFetch({ ...healthy,
    landing: { ...healthy.landing, Data: [{ Header: [{}] }] } }) });
  assert.equal((await check(job)).status, 'temporarily_unavailable');
});

test('multiword locations match complete portal location labels while missing location stays unconfirmed', async () => {
  const check = createApplicationAvailabilityChecker({ fetchImpl: makeFetch({ ...healthy,
    vacancies: { ...healthy.vacancies, Data: [{ VacancyInformation: [{ ...vacancy, LOCATION_NAME: 'New Delhi, India' }] }] } }) });
  assert.equal((await check({ ...job, city: 'New Delhi' })).status, 'available');
  assert.equal((await check({ ...job, city: null, location: null })).status, 'unverified');
});

test('a newer shared portal outage overrides a previously verified role before its next daily check', async () => {
  let instant = new Date('2026-12-20T08:00:00Z');
  let broken = false;
  const requests = [];
  const check = createApplicationAvailabilityChecker({ now: () => new Date(instant),
    fetchImpl: (...args) => makeFetch(broken ? { ...healthy,
      search: { IsValid: false, ErrorMessage: 'Internal System Error', Data: [] } } : healthy, requests)(...args) });
  const verified = await check(job);
  instant = new Date('2026-12-20T08:16:00Z'); broken = true;
  await check({ ...job, title: 'QA Analyst Trainee' });
  instant = new Date('2026-12-20T08:17:00Z');
  assert.equal((await check({ ...job, applicationAvailability: verified })).status, 'temporarily_unavailable');
  assert.equal(requests.length, 6);
});

test('fresh scraper records share the company outage backoff between runs', async () => {
  let instant = new Date('2026-12-20T08:00:00Z');
  const requests = [];
  const check = createApplicationAvailabilityChecker({ now: () => new Date(instant),
    fetchImpl: makeFetch({ ...healthy, search: { IsValid: false, ErrorMessage: 'Internal System Error', Data: [] } }, requests) });
  await check(job);
  instant = new Date('2026-12-20T08:15:00Z');
  await check({ ...job });
  assert.equal(requests.length, 6);
  instant = new Date('2026-12-20T09:00:00Z');
  const duringBackoff = await check({ ...job });
  assert.equal(requests.length, 6);
  assert.equal(duringBackoff.nextCheckAt.toISOString(), '2026-12-20T10:15:00.000Z');
});
