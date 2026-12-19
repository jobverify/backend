import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs/promises';
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

// Uses workerd, not Node's HTTP server. A fake, unreachable Mongo URI proves
// startup/preflight work without Atlas and DB failures do not leak credentials.
const modulePath = process.env.JOBVERIFY_WRANGLER_MODULE;
const { unstable_dev, unstable_readConfig } = await import(modulePath ? pathToFileURL(modulePath).href : 'wrangler');

test('Cloudflare runtime delegates JSON and streaming archives to the Node transport', { timeout: 90_000 }, async t => {
  const secret = 'execution-runtime-fixture-secret-at-least-32-characters';
  let releaseArchive;
  const upstream = createServer(async (request, response) => {
    assert.equal(request.headers['x-jobverify-execution-secret'], secret);
    assert.equal(request.headers.authorization, 'Bearer member-fixture');
    if (request.url === '/api/admin/pipeline/runs/fixture/download') {
      response.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="fixture.zip"' });
      response.write(Buffer.alloc(65_536, 120));
      releaseArchive = () => response.end(Buffer.alloc(65_536, 121));
      return;
    }
    let body = '';
    for await (const chunk of request) body += chunk;
    response.writeHead(201, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ method: request.method, path: request.url, body, cookie: request.headers.cookie, csrf: request.headers['x-csrf-token'] }));
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  t.after(() => { upstream.closeAllConnections(); return new Promise(resolve => upstream.close(resolve)); });
  const directory = new URL('../.wrangler/execution-runtime-test/', import.meta.url);
  await fs.mkdir(directory, { recursive: true });
  const script = fileURLToPath(new URL('worker.js', directory));
  const config = fileURLToPath(new URL('wrangler.json', directory));
  await build({ entryPoints: [fileURLToPath(new URL('./fixtures/executionRelay.worker.js', import.meta.url))], outfile: script,
    bundle: true, format: 'esm', platform: 'browser', target: 'es2022' });
  await fs.writeFile(config, JSON.stringify({ name: 'jobverify-execution-runtime-test', main: 'worker.js', compatibility_date: '2026-11-10',
    vars: { NODE_EXECUTION_ORIGIN: 'https://runner.example.test', NODE_EXECUTION_SECRET: secret,
      NODE_EXECUTION_FEATURES: 'verification,auto-apply,pipeline', TEST_UPSTREAM: `http://127.0.0.1:${upstream.address().port}` } }));
  const worker = await unstable_dev(script, { config, local: true, ip: '127.0.0.1', port: 18927, bundle: false,
    persist: false, logLevel: 'error', envFiles: [],
    experimental: { disableExperimentalWarning: true, disableDevRegistry: true, watch: false } });
  t.after(() => worker.stop());
  const headers = { authorization: 'Bearer member-fixture', cookie: 'session=member; csrf=fixture', 'x-csrf-token': 'fixture', 'content-type': 'application/json' };
  const response = await worker.fetch('/api/user/auto-apply/batches?cursor=next', { method: 'POST', headers, body: '{"confirmed":true}' });
  assert.equal(response.status, 201);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { method: 'POST', path: '/api/user/auto-apply/batches?cursor=next', body: '{"confirmed":true}', cookie: headers.cookie, csrf: 'fixture' });
  assert.equal((await worker.fetch('/api/admin/users')).status, 404);
  const archive = await worker.fetch('/api/admin/pipeline/runs/fixture/download', { headers });
  assert.equal(archive.headers.get('content-disposition'), 'attachment; filename="fixture.zip"');
  const reader = archive.body.getReader();
  let received = (await reader.read()).value.byteLength;
  assert.ok(received > 0 && received <= 65_536, 'archive headers and initial bytes arrive before upstream completion');
  releaseArchive();
  for (;;) { const chunk = await reader.read(); if (chunk.done) break; received += chunk.value.byteLength; }
  assert.equal(received, 131_072);
});

test('Cloudflare runtime boots the real API and handles unavailable MongoDB safely', { timeout: 90_000 }, async t => {
  const directory = new URL('../.wrangler/startup-runtime-test/', import.meta.url);
  await fs.mkdir(directory, { recursive: true });
  const script = fileURLToPath(new URL('worker.js', directory));
  await build({ entryPoints: [fileURLToPath(new URL('./fixtures/apiStartup.worker.js', import.meta.url))], outfile: script,
    bundle: true, format: 'esm', platform: 'node', target: 'es2022', external: ['node:*', 'cloudflare:*'] });
  const production = unstable_readConfig({ config: fileURLToPath(new URL('../wrangler.jsonc', import.meta.url)) });
  const config = fileURLToPath(new URL('wrangler.json', directory));
  await fs.writeFile(config, JSON.stringify({ name: 'jobverify-startup-runtime-test', main: 'worker.js',
    compatibility_date: production.compatibility_date, compatibility_flags: production.compatibility_flags,
    vars: production.vars, durable_objects: production.durable_objects, migrations: production.migrations,
    dev: { host: 'localhost' } }));
  const worker = await unstable_dev(script, {
    config,
    local: true, ip: '127.0.0.1', port: 18913, bundle: false,
    persist: false, logLevel: 'error', envFiles: [], services: [],
    experimental: { disableExperimentalWarning: true, disableDevRegistry: true, watch: false },
    vars: {
      CLOUDFLARE_MAINTENANCE_ENABLED: 'false', TELEGRAM_ENABLED: 'false', SCRAPER_SCHEDULER_ENABLED: 'false',
      MONGO_URI: 'mongodb://runtime-test-user:runtime-test-password@127.0.0.1:1/test?tls=true',
      JWT_SECRET: 'runtime-test-only-secret-at-least-32-characters',
      EMAIL_RELAY_URL: 'https://relay.example.test', EMAIL_RELAY_SECRET: 'runtime-test-relay-secret-at-least-32-characters',
      TURNSTILE_SECRET_KEY: 'local-test', TURNSTILE_ALLOWED_HOSTNAMES: 'www.jobverify.in', TURNSTILE_EXPECTED_ACTION: 'login',
    },
  });
  t.after(() => worker.stop());
  const fetchApi = (path, options) => worker.fetch(`http://127.0.0.1:18913${path}`, { redirect: 'manual', ...options });

  // dev.host keeps local requests on loopback rather than substituting the
  // production custom domain before the Worker enforces HTTPS.
  const health = await fetchApi('/health');
  assert.equal(health.status, 200, `Unexpected local redirect: ${health.headers.get('location')}`);
  assert.equal((await health.json()).status, 'ok');

  const preflight = await fetchApi('/api/site-settings', {
    method: 'OPTIONS', headers: { Origin: 'https://www.jobverify.in', 'Access-Control-Request-Method': 'GET' },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://www.jobverify.in');
  assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true');

  const untrusted = await fetchApi('/api/site-settings', {
    method: 'OPTIONS', headers: { Origin: 'https://attacker.example', 'Access-Control-Request-Method': 'GET' },
  });
  assert.equal(untrusted.headers.get('access-control-allow-origin'), null);

  const unavailable = await fetchApi('/api/site-settings', {
    headers: { Origin: 'https://www.jobverify.in' },
  });
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.headers.get('cache-control'), 'no-store');
  assert.equal(unavailable.headers.get('access-control-allow-origin'), 'https://www.jobverify.in');
  assert.equal(unavailable.headers.get('access-control-allow-credentials'), 'true');
  assert.equal(unavailable.headers.get('retry-after'), '30');
  assert.equal(unavailable.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await unavailable.json()).message, 'The API is temporarily unavailable.');
});

test('Cloudflare streams a ZIP through private file fetching and Express', { timeout: 90_000 }, async t => {
  const started = Date.now();
  const payloadBytes = 4 * 1024 ** 2;
  // Use an actual HTTP response body, matching GitHub's native byte streams.
  // A synthetic JavaScript stream exercises a different pumping path.
  const upstream = createServer((request, response) => {
    assert.equal(request.headers.authorization, undefined);
    response.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': payloadBytes });
    const chunk = Buffer.alloc(65_536, 120);
    const source = Readable.from((function* () { for (let i = 0; i < payloadBytes / chunk.length; i++) yield chunk; })(), { objectMode: false });
    void pipeline(source, response).catch(() => response.destroy());
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  t.after(() => { upstream.closeAllConnections(); return new Promise(resolve => upstream.close(resolve)); });
  const fixture = new URL('./fixtures/pipelineDownload.worker.js', import.meta.url);
  const directory = new URL('../.wrangler/download-runtime-test/', import.meta.url);
  await fs.mkdir(directory, { recursive: true });
  const script = fileURLToPath(new URL('worker.js', directory));
  const config = fileURLToPath(new URL('wrangler.json', directory));
  await build({
    entryPoints: [fileURLToPath(fixture)], outfile: script, bundle: true, format: 'esm', platform: 'node', target: 'es2022',
    conditions: ['workerd', 'node'], mainFields: ['module', 'main'], external: ['node:*', 'cloudflare:*'],
    banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire('/worker.js');" },
  });
  await fs.writeFile(config, JSON.stringify({
    name: 'jobverify-download-runtime-test', main: 'worker.js', compatibility_date: '2026-11-10',
    compatibility_flags: ['nodejs_compat'],
    vars: { DOWNLOAD_TEST_ORIGIN: `http://127.0.0.1:${upstream.address().port}` },
    durable_objects: { bindings: [{ name: 'DOWNLOAD', class_name: 'DownloadRuntimeTest' }] },
    migrations: [{ tag: 'v1', new_sqlite_classes: ['DownloadRuntimeTest'] }],
  }));
  const worker = await unstable_dev(script, {
    config, local: true, ip: '127.0.0.1', port: 18914, bundle: false, persist: false, logLevel: 'error', envFiles: [],
    experimental: { disableExperimentalWarning: true, disableDevRegistry: true, watch: false },
  });
  t.after(() => worker.stop());
  console.info('Download runtime ready after', Date.now() - started, 'ms');
  assert.equal((await worker.fetch('/__jobverify_pipeline_file')).status, 404);
  const response = await worker.fetch('/download', { signal: AbortSignal.timeout(60_000) });
  console.info('Download runtime response', response.status, 'after', Date.now() - started, 'ms');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/zip/);
  let received = 0;
  let tail = Buffer.alloc(0);
  for await (const chunk of response.body) {
    if (!received) assert.equal(Buffer.from(chunk).readUInt32LE(), 0x04034b50);
    received += chunk.byteLength;
    tail = Buffer.concat([tail, chunk]).subarray(-8192);
  }
  console.info('Download runtime received', received, 'bytes after', Date.now() - started, 'ms');
  if (received < payloadBytes) {
    const begin = tail.indexOf(Buffer.from('{\n  "pipelineId":'));
    const end = tail.indexOf(Buffer.from([0x50, 0x4b, 0x07, 0x08]), begin);
    console.info('Download manifest', tail.subarray(begin, end).toString());
  }
  assert.ok(received > payloadBytes, 'the whole payload must reach the client');
  assert.ok(received < payloadBytes + 8192);
  assert.match(tail.toString(), /"files":\s*\[\s*"rewrite\/logs.zip"\s*\]/);
  assert.match(tail.toString(), /"unavailable":\s*\[\]/);
  assert.equal(tail.readUInt32LE(tail.length - 22), 0x06054b50, 'the archive must have a complete ZIP directory');
});
