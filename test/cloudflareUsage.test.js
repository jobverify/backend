import assert from 'node:assert/strict';
import test from 'node:test';
import { createCloudflareUsageService } from '../src/services/cloudflareUsage.js';

const ACCOUNT = 'a'.repeat(32);
const TOKEN = 'usage-token-must-never-appear-in-output';
const environment = () => ({ CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CLOUDFLARE_USAGE_API_TOKEN: TOKEN });
const instant = '2026-12-20T15:20:35.000Z';
const row = (date, sum) => ({ dimensions: { date }, sum });
const datasets = () => ({
  workersInvocationsAdaptive: [row('2026-12-19', { requests: 50, errors: 2 }), row('2026-12-20', { requests: 12, errors: 0 }), row('2026-12-20', { requests: 8, errors: 1 })],
  durableObjectsInvocationsAdaptiveGroups: [row('2026-12-20', { requests: 50 })],
  durableObjectsPeriodicGroups: [row('2026-12-20', { duration: 7055.5, rowsRead: 8280, rowsWritten: 6472, exceededMemoryErrors: 2 })],
  durableObjectsSqlStorageGroups: [
    { dimensions: { date: '2026-12-19', namespaceId: 'namespace' }, max: { storedBytes: 50000 } },
    { dimensions: { date: '2026-12-20', namespaceId: 'namespace' }, max: { storedBytes: 12288 } },
  ],
  aiInferenceAdaptiveGroups: [row('2026-12-20', { totalNeurons: 173.4142 })],
  r2OperationsAdaptiveGroups: [
    { dimensions: { actionType: 'ListObjects', responseStatusCode: 200, storageClass: 'Standard' }, sum: { requests: 10 } },
    { dimensions: { actionType: 'PutObject', responseStatusCode: 400, storageClass: 'Standard' }, sum: { requests: 3 } },
    { dimensions: { actionType: 'GetObject', responseStatusCode: 200, storageClass: 'Standard' }, sum: { requests: 20 } },
    { dimensions: { actionType: 'GetObject', responseStatusCode: 403, storageClass: 'Standard' }, sum: { requests: 100 } },
    { dimensions: { actionType: 'DeleteObject', responseStatusCode: 200, storageClass: 'Standard' }, sum: { requests: 99 } },
  ],
  r2StorageAdaptiveGroups: [
    { dimensions: { datetime: '2026-12-19T00:00:00Z', bucketName: 'first', storageClass: 'Standard' }, max: { payloadSize: 1000, metadataSize: 2 } },
    { dimensions: { datetime: '2026-12-20T15:00:00Z', bucketName: 'first', storageClass: 'Standard' }, max: { payloadSize: 10, metadataSize: 2 } },
    { dimensions: { datetime: '2026-12-20T15:00:00Z', bucketName: 'second', storageClass: 'Standard' }, max: { payloadSize: 8, metadataSize: 3 } },
  ],
});
const restResults = () => ({
  '/observability/usage/limit': { plan: 'free', limit: { daily: 500000000, unit: 'bytes' }, status: 'normal' },
  '/subscriptions': [{ state: 'Paid', price: 0, currency: 'USD', frequency: 'monthly',
    current_period_start: '2026-11-25T04:15:11Z', current_period_end: '2026-12-25T00:00:00Z',
    rate_plan: { id: 'r2_paid', public_name: 'R2 Paid' } },
  { state: 'Paid', price: 0, rate_plan: { id: 'free', public_name: 'Cloudflare Free Plan', scope: 'zone' } }],
  '/alerting/v3/policies': [{ name: 'Billing Budget Alert', enabled: true, alert_type: 'billing_budget_alert', filters: { total_spend_dollars: ['0.01 0.02 0.05 0.10'] } }],
  '/workers/observability/usage': { events: 999, breakdown: [
    { bin: '2026-12-20 00:00:00', service: 'backend', count: 999, eventSize: 100 },
    { bin: '2026-12-20 00:00:00', service: 'relay', count: 888, eventSize: 200 },
  ] },
});
function provider({ data = datasets(), rest = restResults(), fault, delay = false } = {}) {
  const calls = [];
  let active = 0;
  let peak = 0;
  const fetch = async (input, options = {}) => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://api.cloudflare.com');
    assert.equal(options.headers.Authorization, `Bearer ${TOKEN}`);
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    const body = options.body ? JSON.parse(options.body) : null;
    const key = body ? Object.keys(data).find(name => body.query.includes(name)) : Object.keys(rest).find(path => url.pathname.endsWith(path));
    calls.push({ url, options, body, key });
    active += 1;
    peak = Math.max(peak, active);
    if (delay) await new Promise(resolve => setTimeout(resolve, 3));
    try {
      if (fault) {
        const response = fault(key, body);
        if (response) return response;
      }
      assert.ok(key, `Unexpected provider request ${url.pathname}`);
      return Response.json(body ? { data: { viewer: { accounts: [{ usage: data[key] }] } }, errors: null } : { success: true, result: rest[key] });
    } finally { active -= 1; }
  };
  return { fetch, calls, get peak() { return peak; } };
}
const metric = (data, id) => data.metrics.find(item => item.id === id);

test('unconfigured does not fall back to deployment credentials or call the provider', async () => {
  let called = false;
  const get = createCloudflareUsageService({ env: { CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CLOUDFLARE_API_TOKEN: TOKEN }, now: () => new Date(instant), fetch: async () => { called = true; } });
  const data = await get();
  assert.equal(data.status, 'unconfigured');
  assert.equal(data.workersPlan, 'unknown');
  assert.ok(data.metrics.every(item => item.used === null && item.status === 'unavailable'));
  assert.equal(called, false);
  assert.equal(JSON.stringify(data).includes(TOKEN), false);
});

test('provider values retain units, UTC periods and current snapshots rather than historical maxima', async () => {
  const api = provider({ delay: true });
  const get = createCloudflareUsageService({ env: environment(), now: () => new Date(instant), fetch: api.fetch });
  const data = await get();
  assert.equal(data.status, 'ok');
  assert.equal(data.nextDailyReset, '2026-12-21T00:00:00.000Z');
  assert.equal(data.checkedAt, instant);
  assert.equal(data.historyDays, 7);
  assert.equal(data.workersPlan, 'free');
  for (const [id, used, allowance, unit] of [
    ['workers_requests', 20, 100000, 'requests'], ['do_requests', 50, 100000, 'requests'],
    ['do_duration', 7055.5, 13000, 'GB-seconds'], ['do_reads', 8280, 5000000, 'rows'],
    ['do_writes', 6472, 100000, 'rows'], ['do_storage', 12288, 5000000000, 'bytes'],
    ['ai_neurons', 173.4142, 10000, 'neurons'], ['logs_bytes', 300, 500000000, 'bytes'],
    ['r2_storage', 23, 10000000000, 'bytes'], ['r2_class_a', 13, 1000000, 'operations'], ['r2_class_b', 20, 10000000, 'operations'],
  ]) {
    assert.equal(metric(data, id).used, used, id);
    assert.equal(metric(data, id).allowance, allowance, id);
    assert.equal(metric(data, id).unit, unit, id);
  }
  assert.deepEqual(metric(data, 'workers_requests').peak, { date: '2026-12-19', value: 50 });
  assert.equal(metric(data, 'workers_requests').history.length, 7);
  assert.equal(metric(data, 'workers_requests').period.start, '2026-12-20T00:00:00.000Z');
  assert.equal(metric(data, 'r2_class_a').period.start, '2026-11-25T04:15:11.000Z');
  assert.equal(metric(data, 'r2_class_a').period.end, '2026-12-25T00:00:00.000Z');
  assert.match(metric(data, 'r2_storage').note, /GB-month/);
  assert.equal(data.billing.charges.value, null);
  assert.equal(data.billing.charges.status, 'unavailable');
  assert.match(data.billing.charges.note, /invoice/i);
  assert.deepEqual(data.billing.alerts[0].thresholds, [0.01, 0.02, 0.05, 0.1]);
  assert.equal(data.billing.alerts[0].currency, 'USD');
  assert.ok(api.calls.length <= 15);
  assert.ok(api.peak <= 4);
  assert.ok(api.calls.every(call => !call.url.pathname.includes('/billable') && !call.url.pathname.includes('/workers/standard')));
  for (const call of api.calls.filter(call => call.body)) {
    assert.equal(call.body.variables.a, ACCOUNT);
    assert.match(call.body.query, /limit:\s*10000/);
  }
});

test('successful empty daily datasets mean zero while missing numeric fields remain unavailable', async () => {
  const data = datasets();
  data.workersInvocationsAdaptive = [];
  data.aiInferenceAdaptiveGroups = [row('2026-12-20', { totalNeurons: null })];
  data.durableObjectsPeriodicGroups = [row('2026-12-20', { duration: 0, rowsRead: 0, rowsWritten: 0 })];
  const result = await createCloudflareUsageService({ env: environment(), now: () => new Date(instant), fetch: provider({ data }).fetch })();
  assert.equal(metric(result, 'workers_requests').used, 0);
  assert.equal(metric(result, 'workers_requests').status, 'ok');
  assert.equal(metric(result, 'ai_neurons').used, null);
  assert.equal(metric(result, 'ai_neurons').status, 'unavailable');
  assert.equal(metric(result, 'do_duration').used, 0);
  assert.equal(metric(result, 'do_memory_errors').used, null);
  assert.equal(result.status, 'partial');
});

test('provider errors and truncated datasets are isolated and never expose upstream secrets', async () => {
  const data = datasets();
  data.workersInvocationsAdaptive = Array.from({ length: 10000 }, () => row('2026-12-20', { requests: 1, errors: 0 }));
  const api = provider({ data, fault: key => key === 'aiInferenceAdaptiveGroups'
    ? Response.json({ errors: [{ message: `Permission denied ${TOKEN}` }] })
    : key === '/workers/observability/usage' ? new Response(`secret ${TOKEN}`, { status: 403 }) : null });
  const result = await createCloudflareUsageService({ env: environment(), now: () => new Date(instant), fetch: api.fetch })();
  assert.equal(result.status, 'partial');
  for (const id of ['workers_requests', 'ai_neurons', 'logs_bytes']) assert.equal(metric(result, id).used, null);
  assert.equal(metric(result, 'do_duration').used, 7055.5);
  assert.equal(JSON.stringify(result).includes(TOKEN), false);
  assert.ok(result.warnings.some(item => /truncat/i.test(item.code + item.message)));
});

test('paid or unknown plans do not inherit free quotas from a zone subscription', async () => {
  for (const plan of ['paid', null]) {
    const rest = restResults();
    rest['/observability/usage/limit'].plan = plan;
    const result = await createCloudflareUsageService({ env: environment(), now: () => new Date(instant), fetch: provider({ rest }).fetch })();
    assert.equal(result.workersPlan, plan || 'unknown');
    for (const id of ['workers_requests', 'do_requests', 'do_duration', 'do_reads', 'do_writes', 'do_storage', 'ai_neurons', 'logs_bytes']) {
      assert.equal(metric(result, id).allowance, null, id);
      assert.ok(metric(result, id).note.length > 0);
    }
  }
});

test('unknown R2 billing cycles do not use a calendar-month fallback', async () => {
  const rest = restResults();
  delete rest['/subscriptions'][0].current_period_start;
  const api = provider({ rest });
  const result = await createCloudflareUsageService({ env: environment(), now: () => new Date(instant), fetch: api.fetch })();
  assert.equal(result.billing.cycle, null);
  assert.equal(metric(result, 'r2_class_a').used, null);
  assert.equal(metric(result, 'r2_class_b').used, null);
  assert.ok(!api.calls.some(call => call.key === 'r2OperationsAdaptiveGroups'));
});

test('cache deduplicates concurrent reads and refreshes after 60 seconds or UTC midnight', async () => {
  const api = provider({ delay: true });
  let time = Date.parse(instant);
  const get = createCloudflareUsageService({ env: environment(), now: () => new Date(time), fetch: api.fetch });
  const first = await Promise.all([get(), get(), get()]);
  const count = api.calls.length;
  assert.equal(count, 11);
  assert.deepEqual(first[0], first[1]);
  time += 59000;
  await get();
  assert.equal(api.calls.length, count);
  time += 1001;
  await get();
  assert.equal(api.calls.length, count * 2);

  time = Date.parse('2026-12-20T23:59:50Z');
  await get();
  const beforeMidnight = api.calls.length;
  time = Date.parse('2026-12-21T00:00:01Z');
  await get();
  assert.equal(api.calls.length, beforeMidnight + count);
});

test('credential changes cannot reuse a prior account cache and thrown errors are categorical', async () => {
  const env = environment();
  const api = provider();
  const get = createCloudflareUsageService({ env, now: () => new Date(instant), fetch: api.fetch });
  await get();
  delete env.CLOUDFLARE_USAGE_API_TOKEN;
  assert.equal((await get()).status, 'unconfigured');
  const result = await createCloudflareUsageService({ env: environment(), now: () => new Date(instant), fetch: async () => { throw new Error(`Bearer ${TOKEN}`); } })();
  assert.equal(result.status, 'partial');
  assert.ok(result.metrics.every(item => item.used === null));
  assert.equal(JSON.stringify(result).includes(TOKEN), false);
});

test('empty non-Standard storage rows retain the Standard reference and report source freshness', async () => {
  const data = datasets();
  data.r2StorageAdaptiveGroups.push({ dimensions: { datetime: '2026-12-20T14:00:00Z', bucketName: 'first', storageClass: 'InfrequentAccess' }, max: { payloadSize: 0, metadataSize: 0 } });
  const result = await createCloudflareUsageService({ env: environment(), now: () => new Date(instant), fetch: provider({ data }).fetch })();
  assert.equal(metric(result, 'r2_storage').used, 23);
  assert.equal(metric(result, 'r2_storage').allowance, 10000000000);
  assert.equal(metric(result, 'r2_storage').sourceAsOf, '2026-12-20T14:00:00.000Z');
  assert.match(metric(result, 'do_storage').period.label, /daily peak/i);
  assert.match(metric(result, 'do_storage').note, /daily peak/i);
});

test('stale or incomplete storage snapshots never become zero current storage', async () => {
  for (const rows of [[], [{ dimensions: { datetime: '2026-12-18T12:00:00Z', bucketName: 'first', storageClass: 'Standard' }, max: { payloadSize: 0, metadataSize: 0 } }],
    [{ dimensions: { datetime: '2026-12-20T14:00:00Z', bucketName: 'first', storageClass: 'Standard' }, max: { payloadSize: 0 } }]]) {
    const data = datasets();
    data.r2StorageAdaptiveGroups = rows;
    const result = await createCloudflareUsageService({ env: environment(), now: () => new Date(instant), fetch: provider({ data }).fetch })();
    assert.equal(metric(result, 'r2_storage').used, null);
    assert.equal(metric(result, 'r2_storage').status, 'unavailable');
  }
});

test('a refresh already in progress at midnight cannot serve yesterday to a new request', async () => {
  const api = provider({ delay: true });
  let time = Date.parse('2026-12-20T23:59:59Z');
  const get = createCloudflareUsageService({ env: environment(), now: () => new Date(time), fetch: api.fetch });
  const yesterday = get();
  time = Date.parse('2026-12-21T00:00:01Z');
  const today = get();
  const [before, after] = await Promise.all([yesterday, today]);
  assert.equal(before.nextDailyReset, '2026-12-21T00:00:00.000Z');
  assert.equal(after.nextDailyReset, '2026-12-22T00:00:00.000Z');
  assert.equal(api.calls.length, 22);
  assert.ok(api.peak <= 4);
});

test('changing the configured account refreshes rather than sharing the old account cache', async () => {
  const env = environment();
  const api = provider();
  const get = createCloudflareUsageService({ env, now: () => new Date(instant), fetch: api.fetch });
  await get();
  env.CLOUDFLARE_ACCOUNT_ID = 'b'.repeat(32);
  await get();
  assert.equal(api.calls.length, 22);
  const queries = api.calls.filter(call => call.body);
  assert.equal(queries.at(-1).body.variables.a, 'b'.repeat(32));
});

test('limited, restricted or sampled Observability ingestion warns even when log usage is below the shared allowance', async () => {
  for (const configuration of [{ status: 'limited', sample_rate: 0 }, { status: 'restricted', sample_rate: 1 }, { status: 'normal', sample_rate: 0.5 }]) {
    const rest = restResults();
    rest['/observability/usage/limit'] = { ...rest['/observability/usage/limit'], ...configuration, resets_at: '2026-12-20T20:00:00Z' };
    const result = await createCloudflareUsageService({ env: environment(), now: () => new Date(instant), fetch: provider({ rest }).fetch })();
    assert.equal(result.status, 'partial');
    assert.equal(metric(result, 'logs_bytes').used, 300);
    assert.ok(result.warnings.some(item => /observability/i.test(item.code) && /limit|sampl/i.test(item.message)));
    assert.match(metric(result, 'logs_bytes').note, /shared account.*Observability/i);
    assert.match(metric(result, 'logs_bytes').note, /2026-12-20T20:00:00.000Z/);
    assert.equal(result.nextDailyReset, '2026-12-21T00:00:00.000Z');
  }
});
