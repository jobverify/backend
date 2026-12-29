import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import * as primary from './script.js';
import * as alias from '../mondelezinternational.workday/script.js';
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js';
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js';
import { withRetry, getRetryMetadata } from '../../scraper-support/utils/retry.js';

const fixture = name => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(gunzipSync(fs.readFileSync(new URL(`./test-data/${name}`, import.meta.url)))));
const model = fixture('current-native-20261221.json.gz'), authority = fixture('current-authority-20261221.json.gz');
const hash = text => createHash('sha256').update(text).digest('hex');
for (const record of Object.values(authority.records)) assert.equal(hash(Buffer.from(record.body)), record.sha256);
const listing = () => JSON.parse(model.records.listing.body);
const detail = () => JSON.parse(model.records.detail.body);
const current = () => listing().hits.find(row => row.objectID === 'R-180799');
const onePage = () => ({ ...listing(), hits: [current()], nbHits: 1, nbPages: 1, page: 0, hitsPerPage: 20 });
const collect = (options, module = primary) => {
  assert.equal(typeof module.collectMondelezNative, 'function', 'current source-local collector interface is absent');
  return module.collectMondelezNative(options);
};
const makeResponse = (url, body, headers, status = 200) => {
  const generatedHeaders = { ...headers };
  if (body !== null && Object.hasOwn(generatedHeaders, 'content-length') && !generatedHeaders['content-encoding']) {
    generatedHeaders['content-length'] = String(Buffer.byteLength(body));
  }
  const response = new Response(body, { status, headers: generatedHeaders });
  Object.defineProperty(response, 'url', { value: url });
  return response;
};
function harness({ mutate, envelope = onePage, nativeDetail = detail } = {}) {
  let clock = 0;
  const reads = [], counters = new Map();
  const fetchImpl = async (url, request) => {
    const key = request.method === 'POST' ? `${url}|${request.body}` : url;
    const call = (counters.get(key) || 0) + 1; counters.set(key, call);
    const entry = { url, request, call, at: clock }; reads.push(entry);
    assert.equal(request.redirect, 'manual'); assert.equal(request.credentials, 'omit');
    assert.ok(request.signal instanceof AbortSignal);
    let body, headers, status = 200;
    const packet = Object.values(authority.records).find(record => record.url === url);
    if (packet) ({ body, headers } = packet);
    else if (url === authority.redirect.url || url === authority.redirect.responseURL) {
      status = 301; body = null; headers = authority.redirect.headers;
    } else if (url === 'https://jobs-api.mdlzapps.cloud/jobs/getActiveLocation') {
      assert.equal(request.method, 'POST'); assert.equal(request.body, '{}');
      body = model.records.locations.body; headers = model.records.locations.headers;
    } else if (url === authority.query.url) {
      assert.equal(request.method, 'POST');
      const parsed = JSON.parse(request.body), expected = JSON.parse(authority.query.request.body);
      assert.deepEqual(parsed.facetFilters, expected.facetFilters);
      assert.equal(parsed.hitsPerPage, 20); assert.equal(parsed.query, '');
      assert.equal(request.headers['x-algolia-api-key'], authority.query.request.headers['x-algolia-api-key']);
      body = JSON.stringify(envelope(parsed.page ?? 0, call)); headers = model.records.listing.headers;
    } else if (url === authority.detail.url) {
      assert.equal(request.method, 'POST');
      const payload = JSON.parse(request.body);
      assert.deepEqual(Object.keys(payload), ['siteId', 'jobId']); assert.equal(payload.siteId, 'foodService');
      assert.equal(request.headers.appid, authority.detail.request.headers.appid);
      body = JSON.stringify(nativeDetail(payload.jobId, call)); headers = model.records.detail.headers;
    } else assert.fail(`Unexpected source request: ${url}`);
    const value = { body, headers: { ...headers }, status, url };
    mutate?.(value, entry);
    return makeResponse(value.url, value.body, value.headers, value.status);
  };
  return { reads, options: { fetchImpl, observedAt: '2026-12-21T02:43:47.458Z',
    testIO: { monotonic: () => clock, sleep: async milliseconds => { clock += milliseconds; } } } };
}
const auditOf = jobs => {
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false);
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true);
  const audit = jobs.nativeCollectionEvidence;
  assert.equal(audit.sourceScopeComplete, false); assert.equal(audit.companyGlobalTotal, null);
  assert.equal(audit.companyIndiaTotal, null); assert.equal(audit.lifecycleCleanupAllowed, false);
  return audit;
};

test('controlled one-role envelope performs current authority and two separate detail phases', async () => {
  const h = harness(), jobs = await collect(h.options), audit = auditOf(jobs);
  assert.equal(jobs.length, 1); assert.equal(jobs[0].jobId, 'R-180799');
  assert.equal(jobs[0].source, 'mondelez'); assert.equal(audit.filteredCensusComplete, true);
  assert.equal(audit.observations.length, 1); assert.deepEqual(audit.observations[0].holds, []);
  assert.deepEqual(audit.observations[0].openingDetail, detail()[0]);
  assert.deepEqual(audit.observations[0].closingDetail, detail()[0]);
  assert.deepEqual(audit.observations[0].openingListing, current());
  assert.deepEqual(audit.observations[0].closingListing, current());
  assert.equal(h.reads.filter(row => row.url === authority.detail.url).length, 2);
  assert.equal(h.reads.filter(row => row.url === authority.query.url).length, 2);
  assert.equal(h.reads.filter(row => row.url === authority.records.home.url).length, 2);
  assert.ok(h.reads.every(row => !row.url.includes('/apply')));
  assert.equal(readSourceObservationEvidence(jobs, 'mondelez').observedVacancyCount, 1);
  for (const receipt of audit.receipts.filter(row => row.status === 200)) assert.equal(typeof receipt.rawText, 'string');
});

test('both default aliases use the native collector with exact source identity', async () => {
  for (const [module, source, company] of [[primary, 'mondelez', 'Mondelez'], [alias, 'mondelezinternational', 'Mondelez International']]) {
    assert.equal(module.run, module.collectMondelezNative, 'registered default must use current native collector');
    const h = harness(), jobs = await module.run(h.options);
    assert.equal(jobs[0].source, source); assert.equal(jobs[0].company, company);
    assert.equal(jobs.nativeCollectionEvidence.source, source);
    assert.equal(readSourceObservationEvidence(jobs, source).observedVacancyCount, 1);
  }
});

test('current active corporate authority is required before any ATS read', async () => {
  const h = harness({ mutate: (value, entry) => {
    if (entry.url === authority.records.home.url) value.body = '<html><body><template><a href="/careers/jobs/">Search jobs</a></template></body></html>';
  } });
  await assert.rejects(collect(h.options), /corporate.*jobs|authority/i);
  assert.equal(h.reads.length, 1);
});

test('changed selected current program bytes stop before a native query', async () => {
  const h = harness({ mutate: (value, entry) => { if (entry.url === authority.records.listing.url) value.body += '\n/* changed */'; } });
  await assert.rejects(collect(h.options), /program|fingerprint/i);
  assert.ok(h.reads.every(row => row.url !== authority.query.url));
});

test('native query cannot continue with contradictory page/count or repeated requisitions', async () => {
  for (const envelope of [() => ({ ...onePage(), page: 1 }), () => ({ ...onePage(), nbHits: 2 }),
    () => ({ ...onePage(), hits: [current(), current()], nbHits: 2 })]) {
    const h = harness({ envelope });
    let attempts = 0;
    await assert.rejects(withRetry(() => { attempts++; return collect(h.options); }, { attempts: 3, baseDelayMs: 0, label: 'mondelez-contract-control' }), error => {
      assert.match(error.cause?.message || error.message, /page|count|duplicate|census/i);
      assert.equal(getRetryMetadata(error).attemptsUsed, 1);
      assert.equal(error.cause?.failureKind, 'parser_or_contract_error');
      assert.equal(error.cause?.nativeCollectionEvidence.lifecycleCleanupAllowed, false);
      return true;
    });
    assert.equal(attempts, 1);
    assert.ok(h.reads.every(row => row.url !== authority.detail.url));
  }
});

test('original 51-hit opening envelope is not silently represented as one complete role', async () => {
  const h = harness({ envelope: page => page === 0 ? listing() : { ...listing(), page, hits: [], nbHits: 51, nbPages: 3 } });
  await assert.rejects(collect(h.options), error => {
    assert.ok(error.nativeCollectionEvidence.observations.length >= 20);
    assert.equal(error.nativeCollectionEvidence.filteredCensusComplete, false);
    assert.equal(error.nativeCollectionEvidence.lifecycleCleanupAllowed, false); return true;
  });
});

test('a missing native detail remains an observation and never becomes an admitted job', async () => {
  const h = harness({ nativeDetail: () => [] }), jobs = await collect(h.options), audit = auditOf(jobs);
  assert.equal(jobs.length, 0); assert.equal(audit.observations.length, 1);
  assert.ok(audit.observations[0].holds.some(value => /detail-unavailable/.test(value)));
  assert.notEqual(readInventoryEvidence(jobs).status, 'verified-empty');
});

test('a closing mandatory criterion change is retained and held', async () => {
  const h = harness({ nativeDetail: (_id, call) => {
    const record = detail(); if (call === 2) record[0].Mandatory_Certification = ['Current registration required']; return record;
  } });
  const jobs = await collect(h.options), row = auditOf(jobs).observations[0];
  assert.equal(jobs.length, 0); assert.deepEqual(row.closingDetail.Mandatory_Certification, ['Current registration required']);
  assert.ok(row.holds.some(value => /closing-detail.*changed|unknown-criteria/.test(value)));
});

test('a closing indexed description change cannot borrow opening full-detail credit', async () => {
  const h = harness({ envelope: (_page, call) => {
    const value = onePage(); if (call === 2) value.hits[0].Job_Posting_Description[0] += ' Current certification required.'; return value;
  } });
  const jobs = await collect(h.options), row = auditOf(jobs).observations[0];
  assert.equal(jobs.length, 0); assert.ok(row.holds.some(value => /closing-listing.*changed|description-conflict/.test(value)));
});

test('closing explicit location-country changes invalidate opening country admission', async () => {
  const h = harness({ mutate: (value, entry) => {
    if (entry.url.endsWith('/getActiveLocation') && entry.call === 2) {
      const countries = JSON.parse(value.body); countries.find(row => row.countryCode === 'IN').countryName = 'Unqualified'; value.body = JSON.stringify(countries);
    }
  } });
  await assert.rejects(collect(h.options), error => {
    assert.match(error.message, /explicit India country identity|closing native.*country/i);
    assert.equal(error.nativeCollectionEvidence.lifecycleCleanupAllowed, false);
    assert.equal(error.nativeCollectionEvidence.filteredCensusComplete, false); return true;
  });
  assert.equal(h.reads.filter(row => row.url.endsWith('/getActiveLocation')).length, 2);
});

test('foreign native application identity remains a hard error with retained evidence', async () => {
  const h = harness({ nativeDetail: () => { const rows = detail(); rows[0].External_Apply_URL[0] = rows[0].External_Apply_URL[0].replace('/mdlz/', '/other/'); return rows; } });
  await assert.rejects(collect(h.options), error => {
    assert.match(error.message, /application identity/i);
    assert.equal(error.nativeCollectionEvidence.observations[0].openingDetail.External_Apply_URL[0], detail()[0].External_Apply_URL[0].replace('/mdlz/', '/other/')); return true;
  });
});

test('terminal HTTP rejection stops the entire source and preserves exact requested/received metadata', async () => {
  const h = harness({ mutate: value => { value.status = 403; value.body = 'Denied'; } });
  await assert.rejects(collect(h.options), error => {
    assert.equal(error.httpStatus, 403); assert.equal(error.requestedUrl, authority.records.home.url);
    assert.equal(error.responseUrl, authority.records.home.url);
    assert.equal(error.nativeCollectionEvidence.receipts[0].bodyComplete, false); return true;
  });
  assert.equal(h.reads.length, 1);
});

test('observed response URL and MIME are mandatory exact transport evidence', async () => {
  for (const mutate of [value => { value.url = 'https://unrelated.example/'; }, value => { value.headers['content-type'] = 'application/json'; }]) {
    const h = harness({ mutate }); await assert.rejects(collect(h.options), /response.*identity|MIME/i); assert.equal(h.reads.length, 1);
  }
});

test('opaque rejection disposal cannot block the terminal result or read its body', async () => {
  let reads = 0, cancellations = 0;
  const h = harness(); h.options.fetchImpl = async url => ({ status: 429, url, redirected: false,
    headers: new Headers({ 'content-type': 'text/html' }), body: { getReader() { reads++; throw Error('body must remain unread'); },
      cancel() { cancellations++; return new Promise(() => {}); } } });
  await assert.rejects(collect(h.options), error => error.httpStatus === 429);
  assert.equal(reads, 0); assert.equal(cancellations, 1);
});

test('caller cancellation remains terminal even when fetch ignores its signal', async () => {
  const controller = new AbortController(), reason = new DOMException('Caller stopped', 'AbortError');
  const originalDescriptors = Object.getOwnPropertyDescriptors(reason);
  const h = harness(); h.options.signal = controller.signal;
  h.options.fetchImpl = async () => { queueMicrotask(() => controller.abort(reason)); return new Promise(() => {}); };
  await assert.rejects(collect(h.options), error => error === reason);
  assert.deepEqual(Object.getOwnPropertyDescriptors(reason), originalDescriptors);
});

test('request deadline covers a stalled body and stops without a later request', async () => {
  let calls = 0, cancellations = 0;
  const h = harness(); h.options.requestTimeoutMs = 20;
  h.options.fetchImpl = async url => { calls++; return { status: 200, url, redirected: false,
    headers: new Headers({ 'content-type': 'text/html' }), body: { getReader: () => ({ read: () => new Promise(() => {}),
      cancel: () => { cancellations++; return new Promise(() => {}); } }) } }; };
  await assert.rejects(collect(h.options), error => error.code === 'ETIMEDOUT');
  assert.equal(calls, 1); assert.equal(cancellations, 1);
});

test('early timer wakes still maintain at least 1100 monotonic milliseconds between dispatches', async () => {
  let clock = 0, calls = 0;
  const h = harness(); h.options.testIO = { monotonic: () => clock, sleep: async duration => { clock += Math.max(1, duration - 1); } };
  const original = h.options.fetchImpl, dispatched = [];
  h.options.fetchImpl = async (...args) => { calls++; dispatched.push(clock); return original(...args); };
  await collect(h.options); assert.ok(calls > 3);
  for (let index = 1; index < dispatched.length; index++) assert.ok(dispatched[index] - dispatched[index - 1] >= 1100);
});

test('zero selected search rows are incomplete company coverage and never verified zero', async () => {
  const h = harness({ envelope: () => ({ ...onePage(), hits: [], nbHits: 0, nbPages: 0 }) });
  const jobs = await collect(h.options), audit = auditOf(jobs);
  assert.equal(jobs.length, 0); assert.equal(audit.observations.length, 0);
  assert.notEqual(readInventoryEvidence(jobs).status, 'verified-empty');
  assert.equal(audit.companyIndiaTotal, null);
});
