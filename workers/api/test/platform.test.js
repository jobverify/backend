import assert from 'node:assert/strict';
import test from 'node:test';
import * as workerHttp from '../src/config.js';
import { runMaintenance } from '../src/maintenance.js';

const { forwardClientRequest, validateWorkerConfiguration } = workerHttp;

const environment = () => ({
  NODE_ENV: 'production', TRUST_PROXY: '1',
  TURNSTILE_SECRET_KEY: 'local-test', TURNSTILE_ALLOWED_HOSTNAMES: 'www.jobverify.in', TURNSTILE_EXPECTED_ACTION: 'login',
  PIPELINE_LOCAL_ENABLED: 'false', JOB_VERIFICATION_ENABLED: 'false', AUTO_APPLY_ENABLED: 'false',
  MONGO_URI: 'mongodb+srv://test:test@example.test/jobverify', JWT_SECRET: 'x'.repeat(32),
  CORS_ORIGIN: 'https://www.jobverify.in', FRONTEND_ORIGIN: 'https://www.jobverify.in',
  PUBLIC_API_ORIGIN: 'https://api.jobverify.in', EMAIL_RELAY_URL: 'https://relay.example.test', EMAIL_RELAY_SECRET: 'y'.repeat(32),
});
const store = () => {
  const values = new Map();
  return { get: async key => values.get(key), put: async (key, value) => values.set(key, value) };
};

test('Worker rejects missing secrets and Node execution features', () => {
  assert.doesNotThrow(() => validateWorkerConfiguration(environment()));
  for (const key of ['PIPELINE_LOCAL_ENABLED', 'JOB_VERIFICATION_ENABLED', 'AUTO_APPLY_ENABLED']) {
    assert.throws(() => validateWorkerConfiguration({ ...environment(), [key]: 'true' }), new RegExp(key));
  }
  assert.throws(() => validateWorkerConfiguration({ ...environment(), JWT_SECRET: '' }), /JWT_SECRET/);
  assert.throws(() => validateWorkerConfiguration({ ...environment(), EMAIL_RELAY_URL: 'http://relay.example.test' }), /HTTPS/);
});

const executionEnvironment = () => ({ ...environment(), NODE_EXECUTION_ORIGIN: 'https://runner.example.test',
  NODE_EXECUTION_SECRET: 'runner-only-credential-at-least-32-characters', NODE_EXECUTION_FEATURES: 'verification,auto-apply,pipeline' });

test('delegated execution requires a complete HTTPS configuration and distinct credential', () => {
  assert.doesNotThrow(() => validateWorkerConfiguration(executionEnvironment()));
  for (const patch of [
    { NODE_EXECUTION_SECRET: '' }, { NODE_EXECUTION_SECRET: 'short' }, { NODE_EXECUTION_ORIGIN: '' },
    { NODE_EXECUTION_ORIGIN: 'http://runner.example.test' }, { NODE_EXECUTION_ORIGIN: 'https://user:password@runner.example.test' },
    { NODE_EXECUTION_ORIGIN: 'https://runner.example.test/private' }, { NODE_EXECUTION_ORIGIN: 'https://api.jobverify.in' },
    { NODE_EXECUTION_SECRET: environment().JWT_SECRET }, { NODE_EXECUTION_FEATURES: 'verification,anything' },
  ]) assert.throws(() => validateWorkerConfiguration({ ...executionEnvironment(), ...patch }), /NODE_EXECUTION/);
});

test('execution forwarding is allowlisted and preserves skipped request bodies', async () => {
  let calls = 0;
  for (const path of ['/api/auth/login', '/api/admin/users', '/api/job-verifications-evil', '/api/user/auto-apply-extra', '/api/admin/pipeline-extra']) {
    const request = new Request(`https://api.jobverify.in${path}`, { method: 'POST', body: '{"private":"value"}' });
    const response = await workerHttp.forwardExecutionRequest?.(request, executionEnvironment(), { fetch: () => { calls++; } });
    assert.equal(response, null);
    assert.equal(request.bodyUsed, false);
  }
  const disabled = await workerHttp.forwardExecutionRequest?.(new Request('https://api.jobverify.in/api/job-verifications'), environment(), { fetch: () => { calls++; } });
  assert.equal(disabled, null);
  assert.equal(calls, 0);
});

test('execution forwarding preserves user checks and replaces forged relay and proxy headers', async () => {
  const request = new Request('https://api.jobverify.in/api/user/auto-apply/batches?cursor=next', {
    method: 'POST', body: '{"confirmed":true}', headers: {
      authorization: 'Bearer member-fixture', cookie: 'session=member; csrf=fixture', 'x-csrf-token': 'fixture',
      origin: 'https://www.jobverify.in', 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7',
      'x-jobverify-execution-secret': 'forged', 'x-forwarded-for': '1.1.1.1', 'x-forwarded-host': 'attacker.test', 'x-admin': 'true',
    },
  });
  let calls = 0;
  const response = await workerHttp.forwardExecutionRequest?.(request, executionEnvironment(), { fetch: async (url, options) => {
    calls++;
    assert.equal(url, 'https://runner.example.test/api/user/auto-apply/batches?cursor=next');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.get('authorization'), 'Bearer member-fixture');
    assert.equal(options.headers.get('cookie'), 'session=member; csrf=fixture');
    assert.equal(options.headers.get('x-csrf-token'), 'fixture');
    assert.equal(options.headers.get('origin'), 'https://www.jobverify.in');
    assert.equal(options.headers.get('x-jobverify-execution-secret'), executionEnvironment().NODE_EXECUTION_SECRET);
    assert.equal(options.headers.get('x-forwarded-for'), '203.0.113.7');
    assert.equal(options.headers.get('x-forwarded-proto'), 'https');
    assert.equal(options.headers.get('x-forwarded-host'), null);
    assert.equal(options.headers.get('x-admin'), null);
    assert.equal(await new Response(options.body).text(), '{"confirmed":true}');
    return new Response('{"success":true}', { status: 201, headers: { 'content-type': 'application/json', 'x-jobverify-execution-secret': 'must-not-escape' } });
  } });
  assert.equal(response?.status, 201);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-jobverify-execution-secret'), null);
  assert.deepEqual(await response.json(), { success: true });
  assert.equal(calls, 1);
});

test('execution forwarding never follows redirects or retries an uncertain mutation', async () => {
  for (const status of [302, 500]) {
    let calls = 0;
    const response = await workerHttp.forwardExecutionRequest?.(new Request('https://api.jobverify.in/api/job-verifications', { method: 'POST', body: '{}' }), executionEnvironment(), {
      fetch: async () => { calls++; return new Response('upstream response', { status, headers: { location: 'https://untrusted.example.test' } }); },
    });
    assert.equal(response?.status, status === 302 ? 503 : 500);
    assert.equal(calls, 1);
    if (status === 302) assert.equal(response.headers.get('location'), null);
  }
});

test('execution archive responses stream before the producer finishes', async () => {
  let finish;
  const body = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array([1, 2])); finish = () => { controller.enqueue(new Uint8Array([3, 4])); controller.close(); }; } });
  const response = await workerHttp.forwardExecutionRequest?.(new Request('https://api.jobverify.in/api/admin/pipeline/runs/fixture/download'), executionEnvironment(), {
    fetch: async () => new Response(body, { headers: { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename="pipeline.zip"' } }),
  });
  assert.equal(response?.headers.get('content-disposition'), 'attachment; filename="pipeline.zip"');
  const reader = response.body.getReader();
  assert.deepEqual((await reader.read()).value, new Uint8Array([1, 2]));
  finish();
  assert.deepEqual((await reader.read()).value, new Uint8Array([3, 4]));
  assert.equal((await reader.read()).done, true);
});

test('execution connection deadlines return a scrubbed CORS-safe outage response', async () => {
  const response = await workerHttp.forwardExecutionRequest?.(new Request('https://api.jobverify.in/api/job-verifications', { headers: { origin: 'https://www.jobverify.in' } }), executionEnvironment(), {
    headerTimeoutMs: 5,
    fetch: (_url, options) => new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new Error('private upstream detail')), { once: true })),
  });
  assert.equal(response?.status, 503);
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://www.jobverify.in');
  assert.doesNotMatch(await response.text(), /private|credential|runner\.example/);
});

test('delegating pipelines moves recovery ownership to the Node runner', async () => {
  const { loadMaintenanceTasks } = await import('../src/maintenance.js');
  const tasks = await loadMaintenanceTasks(executionEnvironment());
  assert.equal(tasks.some(task => task.name === 'pipeline-recovery'), false);
  assert.equal(tasks.some(task => task.name === 'user-alerts'), true);
  assert.equal(tasks.some(task => task.name === 'whatsapp-channel'), false);
});

test('maintenance dispatches the WhatsApp workflow while Actions owns delivery', async () => {
  const { loadMaintenanceTasks } = await import('../src/maintenance.js');
  const tasks = await loadMaintenanceTasks({
    ...executionEnvironment(),
    WHATSAPP_CHANNEL_ACTIONS_ENABLED: 'true',
    WHATSAPP_CHANNEL_PUBLISH_ENABLED: 'true', WHATSAPP_CHANNEL_ID: '120363400000001@newsletter',
    GOWA_BASE_URL: 'https://gowa.example.test', GOWA_BASIC_AUTH: 'fixture:a-long-test-password', GOWA_DEVICE_ID: 'fixture-device',
  });
  assert.equal(tasks.some(task => task.name === 'alert-outbox'), true);
  assert.equal(tasks.some(task => task.name === 'whatsapp-schedule'), true);
  assert.equal(tasks.some(task => task.name === 'whatsapp-channel'), false);
});

test('internal forwarding replaces spoofed proxy chains and preserves request body/cookies', async () => {
  const request = new Request('https://api.jobverify.in/api/auth/login', {
    method: 'POST', body: '{"email":"test@example.test"}',
    headers: { 'CF-Connecting-IP': '203.0.113.7', 'X-Forwarded-For': '1.1.1.1, 2.2.2.2',
      'X-Forwarded-Proto': 'http', 'Forwarded': 'for=1.1.1.1', 'X-Forwarded-Host': 'attacker.test', Cookie: 'csrf=test' },
  });
  const forwarded = forwardClientRequest(request);
  assert.equal(forwarded.headers.get('x-forwarded-for'), '203.0.113.7');
  assert.equal(forwarded.headers.get('x-forwarded-proto'), 'https');
  assert.equal(forwarded.headers.get('forwarded'), null);
  assert.equal(forwarded.headers.get('x-forwarded-host'), null);
  assert.equal(forwarded.headers.get('cookie'), 'csrf=test');
  assert.equal(await forwarded.text(), '{"email":"test@example.test"}');
});

test('public HTTP redirects preserve the URL and POST body without trusting forwarding headers', () => {
  for (const hostname of ['api.jobverify.in', 'backend.jobverify.workers.dev']) {
    const request = new Request(`http://${hostname}/api/auth/reset-password?token=local-test`, {
      method: 'POST', body: '{"password":"local-test-only"}',
      headers: { 'X-Forwarded-Host': 'attacker.example', 'X-Forwarded-Proto': 'https' },
    });
    const response = workerHttp.redirectInsecureRequest?.(request);
    assert.equal(response?.status, 308);
    assert.equal(response.headers.get('location'), `https://${hostname}/api/auth/reset-password?token=local-test`);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(request.bodyUsed, false);
  }
});

test('HTTPS requests and loopback development do not redirect', () => {
  for (const url of ['https://api.jobverify.in/health', 'http://localhost:18913/health',
    'http://127.0.0.1:18913/health', 'http://[::1]:18913/health']) {
    assert.equal(workerHttp.redirectInsecureRequest?.(new Request(url)), null);
  }
});

test('outage responses retain safe credentialed CORS and security headers for the frontend', async () => {
  const request = new Request('https://api.jobverify.in/api/site-settings', {
    headers: { Origin: 'https://www.jobverify.in', Cookie: 'session=local-test-secret' },
  });
  const response = workerHttp.createUnavailableResponse?.(request, environment());
  assert.equal(response?.status, 503);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('retry-after'), '30');
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://www.jobverify.in');
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  assert.equal(response.headers.get('access-control-expose-headers'), 'Retry-After');
  assert.equal(response.headers.get('vary'), 'Origin');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.match(response.headers.get('content-security-policy'), /default-src 'none'/);
  assert.match(response.headers.get('strict-transport-security'), /max-age=/);
  assert.deepEqual(await response.json(), { success: false, message: 'The API is temporarily unavailable.' });
});

test('outage responses never grant CORS to untrusted or absent origins', () => {
  for (const origin of ['https://attacker.example', 'https://www.jobverify.in.attacker.example', undefined]) {
    const request = new Request('https://api.jobverify.in/ready', { headers: origin ? { Origin: origin } : {} });
    const response = workerHttp.createUnavailableResponse?.(request, environment());
    assert.equal(response?.status, 503);
    assert.equal(response.headers.get('access-control-allow-origin'), null);
    assert.equal(response.headers.get('access-control-allow-credentials'), null);
  }
});

test('maintenance deduplicates minute ticks and runs hourly tasks only once per hour', async () => {
  const storage = store();
  const calls = [];
  const tasks = [{ name: 'minute', run: async () => calls.push('minute') },
    { name: 'hourly', everyMinutes: 60, run: async () => calls.push('hourly') }];
  await runMaintenance({ tasks, storage, scheduledTime: 60_000 });
  await runMaintenance({ tasks, storage, scheduledTime: 60_000 });
  await runMaintenance({ tasks, storage, scheduledTime: 120_000 });
  assert.deepEqual(calls, ['minute', 'hourly', 'minute']);
  await runMaintenance({ tasks, storage, scheduledTime: 3600_000 });
  assert.deepEqual(calls, ['minute', 'hourly', 'minute', 'minute', 'hourly']);
});

test('failed maintenance retains its retry slot and does not block other tasks', async t => {
  t.mock.method(console, 'error', () => {});
  const storage = store(); let fail = true; let healthy = 0;
  const tasks = [{ name: 'retry', run: async () => { if (fail) throw new Error('private provider details'); } },
    { name: 'healthy', run: async () => { healthy++; } }];
  await assert.rejects(runMaintenance({ tasks, storage, scheduledTime: 60_000 }), /^Error: Maintenance tasks failed: retry$/);
  assert.equal(await storage.get('maintenance:retry'), undefined);
  fail = false;
  await runMaintenance({ tasks, storage, scheduledTime: 60_000 });
  assert.equal(healthy, 1);
  assert.equal(await storage.get('maintenance:retry'), 1);
});

test('maintenance stops starting tasks after its time budget', async () => {
  let time = 0; let second = false;
  await assert.rejects(runMaintenance({ storage: store(), scheduledTime: 60_000, now: () => time, budgetMs: 10,
    tasks: [{ name: 'first', run: async () => { time = 20; } }, { name: 'second', run: async () => { second = true; } }],
  }), /budget exhausted/);
  assert.equal(second, false);
});
