import assert from 'node:assert/strict';
import test from 'node:test';
import { refreshCompanyClassifications, loadCompanyClassifications, companyClassificationIdentity, COMPANY_CLASSIFICATION_VERSION } from '../src/services/companyClassificationService.js';

const clock = new Date('2026-12-20T12:00:00Z');
const fixture = { key: 'fresh-employer', name: 'Fresh Employer', domains: ['fresh-employer.com'] };
const page = (body, url = 'https://fresh-employer.com/') => ({ status: 200, url, headers: { 'content-type': 'text/html' }, body });
const storage = (companies = [fixture]) => {
  const records = new Map();
  let match;
  const jobModel = { aggregate: pipeline => { match = pipeline[0].$match; return { exec: async () => companies }; } };
  const profileModel = {
    find: () => ({ lean: () => ({ exec: async () => [...records.values()] }) }),
    bulkWrite: async operations => { for (const { updateOne } of operations) records.set(updateOne.filter._id, { _id: updateOne.filter._id, ...updateOne.update.$set }); },
  };
  return { records, jobModel, profileModel, getMatch: () => match };
};

test('a classification refresh saves both company dimensions, deduplicates companies, and reuses recent evidence', async () => {
  const store = storage([fixture, fixture, { key: 'oracle', name: 'Oracle', domains: ['oracle.com'] }]);
  let requests = 0;
  const options = { ...store, now: () => clock, fetchPage: async () => {
    requests++;
    return page('<title>Fresh Employer</title><meta content="Our cloud-based CRM software platform helps businesses." name="description">');
  } };
  const summary = await refreshCompanyClassifications(options);
  assert.equal(summary.totalCompanies, 2);
  assert.equal(summary.classifiedCompanies, 2);
  assert.equal(summary.unclassifiedCompanies, 0);
  assert.equal(requests, 1, 'catalog employers need no external lookup');
  const saved = store.records.get(fixture.key);
  assert.equal(saved.businessModel, 'product');
  assert.equal(saved.industry, 'software');
  assert.equal(saved.method, 'website-rules');
  assert.equal(saved.sourceUrl, 'https://fresh-employer.com/');
  assert.equal(saved.identity, companyClassificationIdentity(fixture));
  assert.equal(saved.classifierVersion, COMPANY_CLASSIFICATION_VERSION);
  assert.equal(store.getMatch().status, 'active');
  assert.equal(store.getMatch().isPublicIndia, true);
  await refreshCompanyClassifications(options);
  assert.equal(requests, 1, 'fresh owned evidence is reused on the next classification run');
  const loaded = await loadCompanyClassifications([fixture], { profileModel: store.profileModel });
  assert.equal(loaded.get(fixture.key).industry.id, 'software');
});

test('unsupported, shared ATS and unrelated website evidence remain unknown', async () => {
  const companies = [fixture, { key: 'ats', name: 'Unknown', domains: ['tenant.oraclecloud.com'] }, { key: 'generic', name: 'Generic Employer', domains: [] }];
  for (const response of [
    page('<title>Our software platform</title>', 'https://unrelated.com/'),
    page('<title>Access denied</title><meta name="description" content="Our cloud software platform">'),
    page('<title>Fresh Employer</title><meta name="description" content="Customers in banking, manufacturing and healthcare.">'),
    { ...page('error'), status: 503 },
  ]) {
    const store = storage(companies);
    let calls = 0;
    const result = await refreshCompanyClassifications({ ...store, now: () => clock, fetchPage: async () => { calls++; return response; } });
    assert.equal(result.classifiedCompanies, 0);
    assert.equal(result.unclassifiedCompanies, 3);
    assert.equal(calls, 1);
    assert.equal(store.records.get(fixture.key).industry, 'unclassified');
  }
});

test('saved classifications cannot follow changed identities or outdated classification rules', async () => {
  const store = storage();
  await refreshCompanyClassifications({ ...store, now: () => clock, fetchPage: async () => page('<title>IT Services Company</title>') });
  assert.equal((await loadCompanyClassifications([fixture], store)).get(fixture.key).businessModel.id, 'services');
  for (const company of [{ ...fixture, name: 'Different Employer' }, { ...fixture, domains: ['different.com'] }]) {
    assert.equal((await loadCompanyClassifications([company], store)).size, 0);
  }
  store.records.get(fixture.key).classifierVersion = 'outdated';
  assert.equal((await loadCompanyClassifications([fixture], store)).size, 0);
});

test('network failures preserve supported evidence but database errors fail the refresh', async () => {
  const store = storage();
  await refreshCompanyClassifications({ ...store, now: () => clock, fetchPage: async () => page('<title>Software Testing Services</title>') });
  const later = new Date(clock.getTime() + 8 * 86400000);
  const result = await refreshCompanyClassifications({ ...store, now: () => later, fetchPage: async () => { throw new Error('unavailable'); } });
  assert.equal(result.websiteFailures, 1);
  assert.equal(store.records.get(fixture.key).businessModel, 'services');
  assert.equal(store.records.get(fixture.key).industry, 'it-services');
  assert.equal(new Date(store.records.get(fixture.key).websiteCheckedAt).getTime(), clock.getTime());
  await assert.rejects(() => refreshCompanyClassifications({ ...store, now: () => later,
    profileModel: { ...store.profileModel, bulkWrite: async () => { throw new Error('database unavailable'); } },
  }), /database unavailable/);
});

test('cancelled refreshes do not publish and an exhausted website budget still classifies known employers', async () => {
  const store = storage([fixture, { key: 'oracle', name: 'Oracle', domains: [] }]);
  const controller = new AbortController(); controller.abort();
  const stopped = await refreshCompanyClassifications({ ...store, signal: controller.signal });
  assert.equal(stopped.cancelled, true);
  assert.equal(store.records.size, 0);
  const result = await refreshCompanyClassifications({ ...store, budgetMs: 0, now: () => clock,
    fetchPage: () => assert.fail('exhausted budget must not fetch'),
  });
  assert.equal(result.classifiedCompanies, 1);
  assert.equal(result.unclassifiedCompanies, 1);
  assert.equal(result.budgetExhausted, true);
});

test('a late pipeline cancellation and conflicting employer identities never publish guessed profiles', async () => {
  const store = storage();
  const stopped = await refreshCompanyClassifications({ ...store, now: () => clock, canPublish: async () => false,
    fetchPage: async () => page('<title>Cloud software platform</title>'),
  });
  assert.equal(stopped.cancelled, true);
  assert.equal(store.records.size, 0);
  const conflict = storage([{ key: 'conflict', name: 'Oracle', domains: ['citi.com'] }]);
  const summary = await refreshCompanyClassifications({ ...conflict, fetchPage: () => assert.fail('conflicting identities must not fetch') });
  assert.equal(summary.unclassifiedCompanies, 1);
  assert.equal(conflict.records.get('conflict').industry, 'unclassified');
});

test('configured Recruiterflow, Paylocity and Eightfold tenants never classify their unrelated employers', async () => {
  const store = storage([
    { key: 'coinswitch', name: 'CoinSwitch', domains: ['recruiterflow.com'] },
    { key: 'clarity', name: 'Clarity', domains: ['recruiting.paylocity.com'] },
    { key: 'fluke', name: 'Fluke', domains: ['fortive.eightfold.ai'] },
  ]);
  let requests = 0;
  await refreshCompanyClassifications({ ...store, fetchPage: async url => {
    requests++;
    return page('<title>Recruitment Software Platform</title>', url);
  } });
  assert.equal(requests, 0, 'a vendor homepage is not employer evidence');
  assert.equal(store.records.get('coinswitch').businessModel, 'unclassified');
  assert.equal(store.records.get('clarity').industry, 'unclassified');
});

test('progress failures stop admission and drain pending website checks before returning', async () => {
  const store = storage([fixture, { ...fixture, key: 'second' }, { ...fixture, key: 'third' }]);
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  let requests = 0, settled = false;
  const result = refreshCompanyClassifications({ ...store, concurrency: 2, now: () => clock,
    fetchPage: async () => { if (++requests === 2) await pending; return page('<title>IT Services</title>'); },
    onProgress: () => { throw new Error('progress storage failed'); },
  }).finally(() => { settled = true; });
  // Observe rejection immediately so it cannot become unhandled while checking drainage.
  const rejected = assert.rejects(result, /progress storage failed/);
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(settled, false, 'the second website check is still owned by this refresh');
  } finally { release(); }
  await rejected;
  assert.equal(requests, 2);
  assert.equal(store.records.size, 0);
});
