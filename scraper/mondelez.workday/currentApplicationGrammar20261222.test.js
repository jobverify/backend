import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import * as primary from './script.js';
import * as alias from '../mondelezinternational.workday/script.js';
import { controlledHarness, authority } from '../../reports/scraper-fixes-20261220-latest/mondelez-independent/controlled-fixture.mjs';

const fixture = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(gunzipSync(
  fs.readFileSync(new URL('./test-data/current-application-grammar-20261222.json.gz', import.meta.url)))));
assert.equal(fixture.records.length, 25);
const body = index => Buffer.from(fixture.records[index - 1].bodyBase64, 'base64');
const payload = index => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body(index)));
for (const record of fixture.records) assert.equal(createHash('sha256').update(Buffer.from(record.bodyBase64, 'base64')).digest('hex'), record.sha256);
assert.equal(fixture.records[24].sha256, 'e8e2b425d8bcbcfc303672ad7eb8fde28f3893ecd27ccf2f5fcfe276700a74e3');
const input = () => ({ listing: payload(9).hits.find(row => row.objectID === 'R-183385'), detail: payload(25)[0],
  locations: payload(8), observedAt: fixture.records[0].startedAt });
const withPath = (value, path) => {
  value.detail.External_Job_Path[0] = path;
  value.detail.External_Apply_URL[0] = `${path}/apply`;
};

for (const [module, source] of [[primary, 'mondelez'], [alias, 'mondelezinternational']]) {
  test(`${source} retains the genuine -2 native identity as a foreign criteria hold`, () => {
    const value = input(), before = structuredClone(value);
    const result = module.inspectMondelezNativeRole(value);
    assert.deepEqual(value, before);
    assert.equal(result.id, 'R-183385');
    assert.equal(result.source, source);
    assert.equal(result.country, 'Poland');
    assert.ok(result.countryEvidence.every(row => row.countryCode === 'PL'));
    assert.equal(result.job, null, 'Identity qualification must not admit unresolved criteria');
    assert.ok(result.holds.includes('country-outside-selected-scope'));
    assert.ok(result.holds.some(reason => /unqualified-markup-criteria/.test(reason)));
    assert.deepEqual(result.listing, value.listing);
    assert.deepEqual(result.detail, value.detail);
    assert.deepEqual(result.criteria.hiring, value.detail.Hiring_Requirement_Data[0]);
    assert.deepEqual(result.criteria.requisition, value.detail.Job_Requisition_Detail_Data[0]);
    assert.match(result.detail.External_Job_Path[0], /_R-183385-2$/);
    assert.equal(result.detail.External_Apply_URL[0], `${result.detail.External_Job_Path[0]}/apply`);
    assert.equal(result.sourceScopeComplete, false);
    assert.equal(result.companyGlobalTotal, null);
    assert.equal(result.companyIndiaTotal, null);
    assert.equal(result.lifecycleCleanupAllowed, false);
  });
}

test('malformed decimal ordinals remain hard identity failures', () => {
  for (const suffix of ['-0', '-00', '-01', '-+2', '--2', '-2.0', '-2e3', '-2-extra', '-2-1', '- 2', '-two']) {
    const value = input();
    withPath(value, value.detail.External_Job_Path[0].replace(/-2$/, suffix));
    assert.throws(() => primary.inspectMondelezNativeRole(value), /application identity/);
  }
});

test('the suffixed path must retain the exact indexed and native requisition', () => {
  for (const suffix of ['R-183384-2', 'R-1833851', 'R-1833850-2']) {
    const value = input();
    withPath(value, value.detail.External_Job_Path[0].replace(/R-183385-2$/, suffix));
    assert.throws(() => primary.inspectMondelezNativeRole(value), /application identity/);
  }
});

test('foreign origins and noncanonical application URLs remain hard failures', () => {
  for (const change of [path => path.replace('wd3.myworkdaysite.com', 'unrelated.example'),
    path => path.replace('https:', 'http:'), path => path.replace('https://', 'https://user@'),
    path => path.replace('.com/', '.com:8443/'), path => `${path}?redirect=elsewhere`, path => `${path}#fragment`,
    path => path.replace('/Wroclaw-Poland/', '/Wroclaw%2FPoland/')]) {
    const value = input(); withPath(value, change(value.detail.External_Job_Path[0]));
    assert.throws(() => primary.inspectMondelezNativeRole(value), /application identity/);
  }
});

test('foreign tenant or posting site cannot reuse a genuine requisition suffix', () => {
  for (const change of [path => path.replace('/mdlz/', '/unrelated/'), path => path.replace('/External/', '/Internal/')]) {
    const value = input(); withPath(value, change(value.detail.External_Job_Path[0]));
    assert.throws(() => primary.inspectMondelezNativeRole(value), /application identity/);
  }
});

test('application URL must exactly extend the original suffixed job path', () => {
  for (const change of [url => url.replace('-2/apply', '/apply'), url => url.replace('-2/apply', '-3/apply'),
    url => `${url}?source=extra`, url => url.replace('/mdlz/', '/unrelated/')]) {
    const value = input(); value.detail.External_Apply_URL[0] = change(value.detail.External_Apply_URL[0]);
    assert.throws(() => primary.inspectMondelezNativeRole(value), /application identity/);
  }
});

test('independent native requisition and posting references remain mandatory', () => {
  for (const change of [value => { value.detail.Job_Requisition_ID[0] = 'R-183384'; },
    value => { value.detail.Job_Requisition_Reference[0].ID.find(id => id.type[0] === 'Job_Requisition_ID')._ = 'R-183384'; },
    value => { value.detail.Job_Posting_ID[0] = 'JOB_POSTING-3-366757'; }]) {
    const value = input(); change(value);
    assert.throws(() => primary.inspectMondelezNativeRole(value), /requisition identity|posting identity/);
  }
});

test('actual source retains the held eighth role and reaches the next request within the saved prefix boundary', async () => {
  const reads = [], stop = Object.assign(new Error('Controlled end of twenty-five genuine responses'), {
    code: 'MONDELEZ_GRAMMAR_PREFIX_END', abortRetries: true,
  });
  let clock = 0, failure;
  const fetchImpl = async (url, request) => {
    const index = reads.length; reads.push({ url, method: request.method, body: request.body ?? null });
    if (index === fixture.records.length) throw stop;
    const packet = fixture.records[index];
    assert.ok(packet, 'No source request beyond the one controlled terminal boundary');
    assert.equal(url, packet.url);
    assert.equal(request.method, packet.request.method);
    assert.equal(request.body ?? null, packet.request.body);
    assert.deepEqual(Object.fromEntries(new Headers(request.headers)), packet.request.headers);
    assert.equal(request.redirect, 'manual'); assert.equal(request.credentials, 'omit');
    const response = new Response(Buffer.from(packet.bodyBase64, 'base64'), { status: packet.status, headers: packet.headers });
    Object.defineProperty(response, 'url', { value: packet.responseURL });
    return response;
  };
  try {
    await primary.run({ fetchImpl, observedAt: fixture.records[0].startedAt,
      testIO: { monotonic: () => clock, sleep: async milliseconds => { clock += milliseconds; } } });
  } catch (error) { failure = error; }
  assert.equal(failure === stop, true, `The model must reach the controlled boundary; received ${failure?.message}`);
  assert.equal(reads.length, 26);
  assert.deepEqual(reads[25], { url: 'https://jobs-api.mdlzapps.cloud/jobs/getJobById', method: 'POST',
    body: JSON.stringify({ siteId: 'foodService', jobId: 'R-183384' }) });
  const audit = failure.nativeCollectionEvidence;
  assert.equal(audit.observedRecordCount, 54);
  const row = audit.observations.find(value => value.id === 'R-183385');
  assert.deepEqual(row.openingDetail, payload(25)[0]);
  assert.deepEqual(row.openingListing, input().listing);
  assert.ok(row.openingModel);
  assert.equal(row.job, null);
  assert.ok(row.holds.some(reason => /country-outside-selected-scope/.test(reason)));
  assert.ok(row.holds.some(reason => /unqualified-markup-criteria/.test(reason)));
  assert.equal(audit.observations.find(value => value.id === 'R-180799').openingModel.job.jobId, 'R-180799');
  assert.equal(audit.filteredCensusComplete, false);
  assert.equal(audit.sourceScopeComplete, false);
  assert.equal(audit.companyGlobalTotal, null);
  assert.equal(audit.companyIndiaTotal, null);
  assert.equal(audit.lifecycleCleanupAllowed, false);
});

test('synthetic higher decimal ordinals preserve the independently qualified native job ID and exact URLs', () => {
  for (const ordinal of ['2', '3', '12', '9007199254740993']) {
    const detail = payload(22)[0], listing = payload(9).hits.find(row => row.objectID === 'R-180799');
    const value = { detail, listing, locations: payload(8), observedAt: fixture.records[0].startedAt };
    const jobPath = `${detail.External_Job_Path[0]}-${ordinal}`;
    withPath(value, jobPath);
    const before = structuredClone(value), result = primary.inspectMondelezNativeRole(value);
    assert.deepEqual(value, before);
    assert.deepEqual(result.holds, []);
    assert.equal(result.id, 'R-180799');
    assert.equal(result.job.jobId, 'R-180799');
    assert.equal(result.job.requisitionId, 'R-180799');
    assert.equal(result.job.jobUrl, jobPath);
    assert.equal(result.job.applyUrl, `${jobPath}/apply`);
    assert.equal(result.job.lifecycleCleanupAllowed, false);
  }
});

test('different valid opening and closing ordinals remain a full-record identity hold', async () => {
  const h = controlledHarness({ held: false, maxRequests: 32 });
  let clock = 0, detailCalls = 0;
  const fetchImpl = async (url, request) => {
    const response = await h.fetchImpl(url, request);
    if (url !== authority.detail.url) return response;
    const native = JSON.parse(await response.text());
    const suffix = ++detailCalls === 1 ? '3' : '12';
    native[0].External_Job_Path[0] += `-${suffix}`;
    native[0].External_Apply_URL[0] = `${native[0].External_Job_Path[0]}/apply`;
    const raw = JSON.stringify(native), headers = new Headers(response.headers);
    if (headers.has('content-length') && !headers.has('content-encoding')) headers.set('content-length', String(Buffer.byteLength(raw)));
    return Object.defineProperty(new Response(raw, { status: response.status, headers }), 'url', { value: response.url });
  };
  const jobs = await primary.run({ fetchImpl, observedAt: '2026-12-21T02:43:47.458Z',
    testIO: { monotonic: () => clock, sleep: async milliseconds => { clock += milliseconds; } } });
  assert.equal(detailCalls, 2);
  assert.equal(jobs.length, 0);
  const audit = jobs.nativeCollectionEvidence, row = audit.observations[0];
  assert.equal(row.openingModel.job.jobId, 'R-180799');
  assert.equal(row.closingModel.job.jobId, 'R-180799');
  assert.match(row.openingDetail.External_Job_Path[0], /_R-180799-3$/);
  assert.match(row.closingDetail.External_Job_Path[0], /_R-180799-12$/);
  assert.ok(row.holds.includes('closing-detail-record-changed'));
  assert.equal(row.job, null);
  assert.equal(audit.companyGlobalTotal, null);
  assert.equal(audit.companyIndiaTotal, null);
  assert.equal(audit.lifecycleCleanupAllowed, false);
});