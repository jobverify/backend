import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import * as primary from './script.js';
import * as alias from '../mondelezinternational.workday/script.js';

const fixture = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(gunzipSync(
  fs.readFileSync(new URL('./test-data/current-application-20261221.json.gz', import.meta.url)))));
assert.equal(fixture.records.length, 19);
const body = index => Buffer.from(fixture.records[index - 1].bodyBase64, 'base64');
const payload = index => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body(index)));
for (const record of fixture.records) assert.equal(createHash('sha256').update(Buffer.from(record.bodyBase64, 'base64')).digest('hex'), record.sha256);
assert.equal(fixture.records[18].sha256, 'de2e40570ad400336d588b286a448e983b6b88b3c8e2257d46c16fd3ea0ec940');
const input = () => ({ listing: payload(9).hits.find(row => row.objectID === 'R-184934'), detail: payload(19)[0],
  locations: payload(8), observedAt: fixture.records[0].startedAt });
const withPath = (value, path) => {
  value.detail.External_Job_Path[0] = path;
  value.detail.External_Apply_URL[0] = `${path}/apply`;
};

for (const [module, source] of [[primary, 'mondelez'], [alias, 'mondelezinternational']]) {
  test(`${source} retains the genuine suffixed native identity as a criteria hold`, () => {
    const value = input(), before = structuredClone(value);
    const result = module.inspectMondelezNativeRole(value);
    assert.deepEqual(value, before);
    assert.equal(result.id, 'R-184934');
    assert.equal(result.source, source);
    assert.equal(result.country, 'India');
    assert.equal(result.job, null, 'Identity qualification must not admit unresolved criteria');
    assert.ok(result.holds.some(reason => /unknown-criteria:Similar_Jobs_Reference/.test(reason)));
    assert.ok(result.holds.some(reason => /unqualified-markup-criteria/.test(reason)));
    assert.deepEqual(result.listing, value.listing);
    assert.deepEqual(result.detail, value.detail);
    assert.deepEqual(result.criteria.hiring, value.detail.Hiring_Requirement_Data[0]);
    assert.deepEqual(result.criteria.requisition, value.detail.Job_Requisition_Detail_Data[0]);
    assert.match(result.detail.External_Job_Path[0], /_R-184934-1$/);
    assert.equal(result.detail.External_Apply_URL[0], `${result.detail.External_Job_Path[0]}/apply`);
    assert.equal(result.sourceScopeComplete, false);
    assert.equal(result.companyGlobalTotal, null);
    assert.equal(result.companyIndiaTotal, null);
    assert.equal(result.lifecycleCleanupAllowed, false);
  });
}

test('malformed or ambiguous application suffixes remain hard identity failures', () => {
  for (const suffix of ['-0', '-+1', '-01', '-1-extra', '-1-1']) {
    const value = input();
    withPath(value, value.detail.External_Job_Path[0].replace(/-1$/, suffix));
    assert.throws(() => primary.inspectMondelezNativeRole(value), /application identity/);
  }
});

test('the suffixed path must retain the exact indexed and native requisition', () => {
  for (const suffix of ['R-184933-1', 'R-1849341', 'R-1849340-1']) {
    const value = input();
    withPath(value, value.detail.External_Job_Path[0].replace(/R-184934-1$/, suffix));
    assert.throws(() => primary.inspectMondelezNativeRole(value), /application identity/);
  }
});

test('foreign origins and noncanonical application URLs remain hard failures', () => {
  for (const change of [path => path.replace('wd3.myworkdaysite.com', 'unrelated.example'),
    path => path.replace('https:', 'http:'), path => path.replace('https://', 'https://user@'),
    path => path.replace('.com/', '.com:8443/'), path => `${path}?redirect=elsewhere`, path => `${path}#fragment`,
    path => path.replace('/India-Remote/', '/India%2FRemote/')]) {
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
  for (const change of [url => url.replace('-1/apply', '/apply'), url => url.replace('-1/apply', '-2/apply'),
    url => `${url}?source=extra`, url => url.replace('/mdlz/', '/unrelated/')]) {
    const value = input(); value.detail.External_Apply_URL[0] = change(value.detail.External_Apply_URL[0]);
    assert.throws(() => primary.inspectMondelezNativeRole(value), /application identity/);
  }
});

test('independent native requisition and posting references remain mandatory', () => {
  for (const change of [value => { value.detail.Job_Requisition_ID[0] = 'R-184933'; },
    value => { value.detail.Job_Requisition_Reference[0].ID.find(id => id.type[0] === 'Job_Requisition_ID')._ = 'R-184933'; },
    value => { value.detail.Job_Posting_ID[0] = 'JOB_POSTING-3-366724'; }]) {
    const value = input(); change(value);
    assert.throws(() => primary.inspectMondelezNativeRole(value), /requisition identity|posting identity/);
  }
});

test('actual source retains the held second role and reaches the next request within the saved prefix boundary', async () => {
  const reads = [], stop = Object.assign(new Error('Controlled end of nineteen genuine responses'), {
    code: 'MONDELEZ_SAVED_PREFIX_END', abortRetries: true,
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
  assert.equal(reads.length, 20);
  assert.deepEqual(reads[19], { url: 'https://jobs-api.mdlzapps.cloud/jobs/getJobById', method: 'POST',
    body: JSON.stringify({ siteId: 'foodService', jobId: 'R-184669' }) });
  const audit = failure.nativeCollectionEvidence;
  assert.equal(audit.observedRecordCount, 51);
  const row = audit.observations.find(value => value.id === 'R-184934');
  assert.deepEqual(row.openingDetail, payload(19)[0]);
  assert.deepEqual(row.openingListing, input().listing);
  assert.ok(row.openingModel);
  assert.equal(row.job, null);
  assert.ok(row.holds.some(reason => /unknown-criteria:Similar_Jobs_Reference/.test(reason)));
  assert.ok(row.holds.some(reason => /unqualified-markup-criteria/.test(reason)));
  assert.equal(audit.observations[0].openingModel.job.jobId, 'R-180799');
  assert.equal(audit.filteredCensusComplete, false);
  assert.equal(audit.sourceScopeComplete, false);
  assert.equal(audit.companyGlobalTotal, null);
  assert.equal(audit.companyIndiaTotal, null);
  assert.equal(audit.lifecycleCleanupAllowed, false);
});
