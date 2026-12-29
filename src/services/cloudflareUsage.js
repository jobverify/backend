const API = 'https://api.cloudflare.com/client/v4';
const DAY = 86400000;
const CACHE_MS = 60000;
const ROW_LIMIT = 10000;
const SOURCES = {
  workers: 'https://developers.cloudflare.com/workers/platform/pricing/',
  objects: 'https://developers.cloudflare.com/durable-objects/platform/pricing/',
  ai: 'https://developers.cloudflare.com/workers-ai/platform/pricing/',
  logs: 'https://developers.cloudflare.com/observability/pricing/',
  r2: 'https://developers.cloudflare.com/r2/pricing/',
};
const SPECS = [
  ['workers_requests', 'Workers', 'Requests', 'requests', 100000, 'workers'],
  ['do_requests', 'Durable Objects', 'Requests', 'requests', 100000, 'objects'],
  ['do_duration', 'Durable Objects', 'Compute duration', 'GB-seconds', 13000, 'objects'],
  ['do_reads', 'Durable Objects', 'Rows read', 'rows', 5000000, 'objects'],
  ['do_writes', 'Durable Objects', 'Rows written', 'rows', 100000, 'objects'],
  ['do_storage', 'Durable Objects', 'Stored data', 'bytes', 5000000000, 'objects'],
  ['ai_neurons', 'Workers AI', 'Neurons', 'neurons', 10000, 'ai'],
  ['logs_bytes', 'Workers Logs', 'Log ingestion', 'bytes', null, 'logs'],
  ['r2_storage', 'R2', 'Stored data', 'bytes', 10000000000, 'r2'],
  ['r2_class_a', 'R2', 'Class A operations', 'operations', 1000000, 'r2'],
  ['r2_class_b', 'R2', 'Class B operations', 'operations', 10000000, 'r2'],
  ['workers_errors', 'Workers', 'Errors', 'requests', null, 'workers'],
  ['do_memory_errors', 'Durable Objects', 'Memory limit errors', 'requests', null, 'objects'],
];
const QUERIES = {
  workers: ['workersInvocationsAdaptive', 'dimensions { date scriptName status eventType } sum { requests errors cpuTimeUs }'],
  doRequests: ['durableObjectsInvocationsAdaptiveGroups', 'dimensions { date status } sum { requests errors }'],
  doCompute: ['durableObjectsPeriodicGroups', 'dimensions { date } sum { duration activeTime rowsRead rowsWritten exceededCpuErrors exceededMemoryErrors fatalInternalErrors }'],
  doStorage: ['durableObjectsSqlStorageGroups', 'dimensions { date namespaceId } max { storedBytes }'],
  ai: ['aiInferenceAdaptiveGroups', 'count dimensions { date errorCode } sum { totalNeurons totalInputTokens totalOutputTokens }'],
  r2Storage: ['r2StorageAdaptiveGroups', 'dimensions { datetime bucketName storageClass } max { payloadSize metadataSize objectCount }'],
  r2Operations: ['r2OperationsAdaptiveGroups', 'dimensions { actionType responseStatusCode storageClass } sum { requests }'],
};
const CLASS_A = new Set(['ListBuckets', 'PutBucket', 'ListObjects', 'PutObject', 'CopyObject', 'CompleteMultipartUpload', 'CreateMultipartUpload', 'LifecycleStorageTierTransition', 'ListMultipartUploads', 'UploadPart', 'UploadPartCopy', 'ListParts', 'PutBucketEncryption', 'PutBucketCors', 'PutBucketLifecycleConfiguration']);
const CLASS_B = new Set(['HeadBucket', 'HeadObject', 'GetObject', 'UsageSummary', 'GetBucketEncryption', 'GetBucketLocation', 'GetBucketCors', 'GetBucketLifecycleConfiguration']);
const FREE_OPERATIONS = new Set(['DeleteObject', 'DeleteBucket', 'AbortMultipartUpload']);
const numeric = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const iso = value => new Date(value).toISOString();
const dateOf = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
const validTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

function blankReport(time) {
  const start = Date.UTC(time.getUTCFullYear(), time.getUTCMonth(), time.getUTCDate());
  const next = start + DAY;
  return {
    status: 'unconfigured', checkedAt: time.toISOString(), cacheSeconds: 60,
    nextDailyReset: iso(next), historyDays: 7, workersPlan: 'unknown',
    billing: { subscriptions: [], r2Plan: 'unknown', cycle: null,
      charges: { status: 'unavailable', value: null, note: 'Final charges are unavailable. Usage analytics are not an invoice or a cost estimate.' }, alerts: [] },
    metrics: SPECS.map(([id, product, label, unit, _allowance, source]) => ({
      id, product, label, unit, used: null, allowance: null, status: 'unavailable',
      period: { kind: id.endsWith('_storage') ? 'snapshot' : id.startsWith('r2_class') ? 'cycle' : 'day',
        label: id.endsWith('_storage') ? 'Latest reported snapshot' : id.startsWith('r2_class') ? 'Billing cycle unavailable' : 'Today (UTC)',
        start: id.startsWith('r2_') || id === 'do_storage' ? null : iso(start),
        end: id.startsWith('r2_') || id === 'do_storage' ? null : iso(next) },
      behavior: 'unknown', sourceUrl: SOURCES[source], note: 'Usage is unavailable.', history: [], peak: null,
    })), warnings: [],
  };
}

async function parallelLimit(jobs, limit = 4) {
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, async () => {
    while (cursor < jobs.length) await jobs[cursor++]();
  }));
}

/** Account analytics stay on the server. Only explicitly configured usage credentials are accepted. */
export function createCloudflareUsageService({ env = process.env, fetch: fetcher = (...args) => globalThis.fetch(...args), now = () => new Date() } = {}) {
  let cache;
  let inFlight;
  let cacheKey;
  let generation = 0;
  let activeRequests = 0;
  const requestQueue = [];
  const withRequestSlot = async operation => {
    if (activeRequests >= 4) await new Promise(resolve => requestQueue.push(resolve));
    else activeRequests += 1;
    try { return await operation(); }
    finally {
      const next = requestQueue.shift();
      if (next) next();
      else activeRequests -= 1;
    }
  };

  async function collect(time, account, token) {
    const report = blankReport(time);
    const current = time.getTime();
    const today = Date.parse(report.nextDailyReset) - DAY;
    const historyStart = today - 6 * DAY;
    const days = Array.from({ length: 7 }, (_, index) => iso(historyStart + index * DAY).slice(0, 10));
    const warnings = new Set();
    const warn = (code, message) => {
      if (!warnings.has(code)) { warnings.add(code); report.warnings.push({ code, message }); }
    };
    const cleanText = (value, fallback = '') => typeof value === 'string' ? value.split(token).join('[redacted]').slice(0, 200) : fallback;
    const request = (path, body, label) => withRequestSlot(async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetcher(`${API}${path}`, {
          method: body ? 'POST' : 'GET', redirect: 'error', signal: controller.signal,
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json' },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        if (!response.ok) { await response.body?.cancel(); throw new Error('provider'); }
        const payload = await response.json();
        if (!payload || payload.success === false || (Array.isArray(payload.errors) && payload.errors.length)) throw new Error('provider');
        return payload;
      } catch {
        warn(`${label}_unavailable`, `${label.replaceAll('_', ' ')} could not be retrieved from Cloudflare.`);
        return null;
      } finally { clearTimeout(timeout); }
    });
    const rest = async (path, label) => {
      const payload = await request(`/accounts/${account}${path}`, null, label);
      if (!payload || payload.result == null) {
        warn(`${label}_unavailable`, `${label.replaceAll('_', ' ')} is unavailable.`);
        return null;
      }
      return payload.result;
    };
    const graph = async (key, from = historyStart) => {
      const [dataset, fields] = QUERIES[key];
      const order = key === 'r2Storage' ? ', orderBy: [datetime_DESC]' : '';
      const query = `query Usage($a: string!) { viewer { accounts(filter: {accountTag: $a}) { usage: ${dataset}(limit: ${ROW_LIMIT}, filter: {datetime_geq: "${iso(from)}", datetime_leq: "${time.toISOString()}"}${order}) { ${fields} } } } }`;
      const payload = await request('/graphql', { query, variables: { a: account } }, key);
      const rows = payload?.data?.viewer?.accounts?.[0]?.usage;
      if (!Array.isArray(rows)) { warn(`${key}_unavailable`, `${key} analytics are unavailable.`); return null; }
      if (rows.length >= ROW_LIMIT) { warn(`${key}_truncated`, `${key} reached the analytics row limit; totals are unavailable.`); return null; }
      return rows;
    };
    const data = {};
    const jobs = [
      async () => { data.plan = await rest('/observability/usage/limit', 'workers_plan'); },
      async () => { data.subscriptions = await rest('/subscriptions', 'subscriptions'); },
      async () => { data.alerts = await rest('/alerting/v3/policies', 'budget_alerts'); },
      async () => { data.logs = await rest(`/workers/observability/usage?from=${historyStart}&to=${current}&tz=UTC`, 'logs'); },
      ...Object.keys(QUERIES).filter(key => key !== 'r2Operations').map(key => async () => { data[key] = await graph(key); }),
    ];
    await parallelLimit(jobs);

    report.workersPlan = ['free', 'paid'].includes(data.plan?.plan) ? data.plan.plan : 'unknown';
    if (report.workersPlan === 'unknown') warn('workers_plan_unknown', 'The Workers plan could not be confirmed. Free allowances are not assumed.');
    const subscriptions = Array.isArray(data.subscriptions) ? data.subscriptions : [];
    if (data.subscriptions && !Array.isArray(data.subscriptions)) warn('subscriptions_unavailable', 'Cloudflare subscription details are unavailable.');
    report.billing.subscriptions = subscriptions.slice(0, 100).map(item => ({
      name: cleanText(item?.rate_plan?.public_name, 'Cloudflare subscription'), price: numeric(item?.price) ? item.price : null,
      currency: cleanText(item?.currency, 'unknown'), cadence: cleanText(item?.frequency, 'unknown'),
    }));
    const r2 = subscriptions.find(item => item?.rate_plan?.id === 'r2_paid');
    if (r2) report.billing.r2Plan = 'paygo';
    if (r2 && validTime(r2.current_period_start) && validTime(r2.current_period_end)) {
      const begin = Date.parse(r2.current_period_start);
      const end = Date.parse(r2.current_period_end);
      if (begin <= current && end > current && current - begin <= 31 * DAY) report.billing.cycle = { start: iso(begin), end: iso(end) };
    }
    if (report.billing.cycle) data.r2Operations = await graph('r2Operations', Date.parse(report.billing.cycle.start));
    else warn('r2_cycle_unavailable', 'The active R2 billing cycle is unavailable; operation allowances and totals cannot be compared.');
    if (Array.isArray(data.alerts)) {
      report.billing.alerts = data.alerts.filter(item => item?.alert_type === 'billing_budget_alert').slice(0, 100).map(item => ({
        name: cleanText(item.name, 'Billing budget alert'), enabled: item.enabled === true, currency: 'USD',
        thresholds: [...new Set([item.filters?.total_spend_dollars].flat(2).filter(value => value != null)
          .flatMap(value => String(value).split(/[\s,]+/)).filter(Boolean).map(Number).filter(numeric))].sort((a, b) => a - b),
      }));
    } else if (data.alerts) warn('budget_alerts_unavailable', 'Billing budget alert configuration is unavailable.');

    const byId = Object.fromEntries(report.metrics.map(item => [item.id, item]));
    const free = report.workersPlan === 'free';
    for (const [id, , , , allowance] of SPECS) {
      const item = byId[id];
      const isR2 = id.startsWith('r2_');
      const informational = id === 'workers_errors' || id === 'do_memory_errors';
      item.allowance = isR2 ? (r2 && (id === 'r2_storage' || report.billing.cycle) ? allowance : null) : free ? allowance : null;
      item.behavior = informational ? 'informational' : isR2 ? (r2 ? 'billable' : 'unknown') : free ? 'hard_limit' : report.workersPlan === 'paid' ? 'billable' : 'unknown';
      item.note = informational ? 'Informational analytics; this is not a quota.'
        : isR2 ? 'Standard storage free allowance; additional usage can be billed. Analytics can differ from billed usage.'
          : free ? 'Account usage against the Workers Free allowance. Daily allowances reset at midnight UTC.'
            : 'Daily usage is shown without a free allowance because the Workers plan is paid or unconfirmed.';
      if (id.endsWith('_storage')) item.period.end = time.toISOString();
      if (id.startsWith('r2_class') && report.billing.cycle) item.period = { kind: 'cycle', label: 'Current R2 billing cycle', ...report.billing.cycle };
    }
    byId.logs_bytes.allowance = free && data.plan?.limit?.unit === 'bytes' && numeric(data.plan.limit.daily) ? data.plan.limit.daily : null;
    byId.logs_bytes.note = 'Reported Workers log ingestion contributes to the shared account Observability allowance; other products may also consume it. Measured as eventSize bytes, not event count. Analytics may be delayed.';
    if (!free) byId.logs_bytes.note += ' The free allowance is not assumed for a paid or unconfirmed Workers plan.';
    if (['limited', 'restricted'].includes(data.plan?.status) || (numeric(data.plan?.sample_rate) && data.plan.sample_rate < 1)) {
      let message = 'Cloudflare is limiting or sampling account Observability ingestion; reported logs may be incomplete.';
      if (data.plan?.status === 'restricted') message += ' Cloudflare reports a restriction unrelated to the daily limit; contact Cloudflare support.';
      if (validTime(data.plan?.resets_at)) message += ` Provider reset: ${iso(data.plan.resets_at)}.`;
      warn('observability_ingestion_limited', message);
      byId.logs_bytes.note += ` ${message}`;
    }
    byId.do_duration.note += ' Duration is reported directly in GB-seconds.';
    byId.do_storage.period.label = 'Latest reported daily peak';
    byId.do_storage.note = free ? 'Sum of the latest reported daily peak for each SQLite namespace against the 5 GB account allowance. This is not a point-in-time measurement.' : 'Sum of each namespace\'s latest reported daily peak; the free-plan allowance is not assumed.';
    byId.r2_storage.note = 'Current reported bytes are a reference against 10 GB of Standard storage. Billing uses average GB-month storage; this snapshot does not measure monthly consumption or charges.';
    for (const id of ['r2_class_a', 'r2_class_b']) byId[id].note += ' Operation estimate excludes 401/403 authentication failures; other failed requests may be billable. This is not an invoice.';

    const finish = (id, used, history = []) => {
      const item = byId[id];
      item.used = numeric(used) ? used : null;
      item.status = item.used === null ? 'unavailable' : 'ok';
      item.history = history;
      item.peak = history.filter(point => numeric(point.value)).reduce((peak, point) => !peak || point.value > peak.value ? { ...point } : peak, null);
      if (item.used === null) warn(`${id}_unavailable`, `${item.product} ${item.label.toLowerCase()} usage is unavailable.`);
    };
    const daily = (id, rows, field, group = 'sum', dateKey = 'date') => {
      if (!Array.isArray(rows)) { finish(id, null, days.map(date => ({ date, value: null }))); return; }
      const values = Object.fromEntries(days.map(date => [date, 0]));
      if (rows.some(item => !dateOf(item?.dimensions?.[dateKey]))) { finish(id, null); return; }
      for (const row of rows) {
        const date = dateOf(row.dimensions[dateKey]);
        if (!Object.hasOwn(values, date)) continue;
        const value = row[group]?.[field];
        values[date] = values[date] === null || !numeric(value) ? null : values[date] + value;
      }
      finish(id, values[days.at(-1)], days.map(date => ({ date, value: values[date] })));
    };
    daily('workers_requests', data.workers, 'requests');
    daily('workers_errors', data.workers, 'errors');
    daily('do_requests', data.doRequests, 'requests');
    daily('do_duration', data.doCompute, 'duration');
    daily('do_reads', data.doCompute, 'rowsRead');
    daily('do_writes', data.doCompute, 'rowsWritten');
    daily('do_memory_errors', data.doCompute, 'exceededMemoryErrors');
    daily('ai_neurons', data.ai, 'totalNeurons');
    const logRows = Array.isArray(data.logs?.breakdown) ? data.logs.breakdown.map(row => ({ dimensions: { date: row?.bin }, sum: { bytes: row?.eventSize } })) : null;
    daily('logs_bytes', logRows, 'bytes');

    const storage = (id, rows, identity, value, timeField) => {
      if (!Array.isArray(rows) || !rows.length) { finish(id, null); return; }
      const latest = new Map();
      const dailyValues = new Map();
      let invalid = false;
      for (const row of rows) {
        const key = identity(row);
        const timestamp = row?.dimensions?.[timeField];
        const amount = value(row);
        if (!key || !validTime(timestamp) || !numeric(amount)) { invalid = true; break; }
        const at = Date.parse(timestamp);
        if (!latest.has(key) || latest.get(key).at < at) latest.set(key, { at, amount, storageClass: row.dimensions.storageClass });
        const dayKey = `${dateOf(timestamp)}:${key}`;
        if (!dailyValues.has(dayKey) || dailyValues.get(dayKey).at < at) dailyValues.set(dayKey, { at, amount });
      }
      if (invalid || [...latest.values()].some(item => current - item.at > DAY || item.at > current)) { finish(id, null); return; }
      const history = days.map(date => {
        const entries = [...dailyValues.entries()].filter(([key]) => key.startsWith(`${date}:`));
        return { date, value: entries.length ? entries.reduce((sum, [, item]) => sum + item.amount, 0) : null };
      });
      finish(id, [...latest.values()].reduce((sum, item) => sum + item.amount, 0), history);
      byId[id].sourceAsOf = iso(Math.min(...[...latest.values()].map(item => item.at)));
      byId[id].note += ' Analytics may be delayed; the source time is the oldest constituent latest sample.';
      return [...latest.values()];
    };
    storage('do_storage', data.doStorage, row => row?.dimensions?.namespaceId, row => row?.max?.storedBytes, 'date');
    const storageSamples = storage('r2_storage', data.r2Storage, row => row?.dimensions?.bucketName && row?.dimensions?.storageClass ? `${row.dimensions.bucketName}:${row.dimensions.storageClass}` : null,
      row => numeric(row?.max?.payloadSize) && numeric(row?.max?.metadataSize) ? row.max.payloadSize + row.max.metadataSize : null, 'datetime');
    if (storageSamples?.some(sample => sample.storageClass !== 'Standard' && sample.amount > 0)) {
      byId.r2_storage.allowance = null;
      byId.r2_storage.note += ' Non-Standard storage is present; the Standard free allowance is not applied to this total.';
    }
    let classA = 0;
    let classB = 0;
    let operationsValid = Array.isArray(data.r2Operations);
    let standardOnly = true;
    for (const row of data.r2Operations || []) {
      const { actionType: action, responseStatusCode: status, storageClass } = row?.dimensions || {};
      if (!numeric(row?.sum?.requests) || !Number.isInteger(status) || status < 100 || status > 599) { operationsValid = false; break; }
      if (status === 401 || status === 403 || FREE_OPERATIONS.has(action)) continue;
      if (storageClass !== 'Standard') standardOnly = false;
      if (CLASS_A.has(action)) classA += row.sum.requests;
      else if (CLASS_B.has(action)) classB += row.sum.requests;
      else { operationsValid = false; warn('r2_unknown_operation', 'An R2 operation could not be classified; operation totals are unavailable.'); }
    }
    finish('r2_class_a', operationsValid ? classA : null);
    finish('r2_class_b', operationsValid ? classB : null);
    if (!standardOnly) for (const id of ['r2_class_a', 'r2_class_b']) {
      byId[id].allowance = null;
      byId[id].note += ' Non-Standard operations are present, so the Standard allowance is not applied.';
    }
    report.status = report.warnings.length ? 'partial' : 'ok';
    return report;
  }

  return async function getUsage() {
    const time = new Date(now());
    const account = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    const token = String(env.CLOUDFLARE_USAGE_API_TOKEN || '').trim();
    const key = `${account}:${token}:${time.toISOString().slice(0, 10)}`;
    if (!/^[a-f0-9]{32}$/i.test(account) || !token || /[\r\n]/.test(token)) {
      cache = undefined;
      cacheKey = undefined;
      generation += 1;
      const result = blankReport(time);
      result.warnings.push({ code: 'usage_unconfigured', message: 'Cloudflare usage credentials have not been configured on the server.' });
      return result;
    }
    if (cacheKey === key && cache && time.getTime() < cache.expires) return cache.data;
    if (inFlight?.key === key) return inFlight.promise;
    const startedGeneration = ++generation;
    const promise = collect(time, account, token).then(data => {
      if (startedGeneration === generation) {
        cacheKey = key;
        cache = { data, expires: Math.min(time.getTime() + CACHE_MS, Date.parse(data.nextDailyReset)) };
      }
      return data;
    }).finally(() => { if (inFlight?.promise === promise) inFlight = undefined; });
    inFlight = { key, promise };
    return promise;
  };
}

export const getCloudflareUsage = createCloudflareUsageService();
