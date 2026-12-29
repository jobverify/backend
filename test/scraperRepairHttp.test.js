import assert from 'node:assert/strict';
import test from 'node:test';
import { createRepairFetch } from '../scripts/lib/scraperRepairHttp.js';

const url = 'https://careers.example.com/jobs';

function reply(body, options = {}) {
  const response = new Response(body, options);
  Object.defineProperties(response, {
    url: { value: options.url || url },
    redirected: { value: options.redirected || false },
  });
  return response;
}

test('record/replay preserves exact binary bytes, response status and public metadata', async () => {
  const record = createRepairFetch({ mode: 'record', fetchImpl: async () => reply(
    new Uint8Array([0, 255, 128, 65]), {
      status: 429, statusText: 'Slow down', url: `${url}?page=2`, redirected: true,
      headers: { 'content-type': 'application/octet-stream', 'retry-after': '3',
        'content-encoding': 'gzip', 'set-cookie': 'private=value', 'x-private': 'secret' },
    },
  ) });
  const first = await record.fetch(url, { headers: { accept: 'application/json', 'user-agent': 'repair-test' } });
  assert.deepEqual([...new Uint8Array(await first.arrayBuffer())], [0, 255, 128, 65]);
  assert.equal(first.status, 429);
  assert.equal(first.statusText, 'Slow down');
  assert.equal(first.url, `${url}?page=2`);
  assert.equal(first.redirected, true);
  record.assertComplete();
  const archive = JSON.parse(JSON.stringify(record.packets));
  assert.deepEqual(archive[0].request, { method: 'GET', url, body: null, contentType: null });
  assert.deepEqual(archive[0].response.headers,
    { 'content-type': 'application/octet-stream', 'retry-after': '3' });
  assert.equal(JSON.stringify(archive).includes('private'), false);
  assert.equal(Object.isFrozen(record.packets[0]), true);
  const replay = createRepairFetch({ mode: 'replay', packets: archive, fetchImpl() {
    throw new Error('Replay must not call a live fetch');
  } });
  archive[0].response.bodyBase64 = 'Y2hhbmdlZA==';
  const second = await replay.fetch(url);
  assert.deepEqual([...new Uint8Array(await second.arrayBuffer())], [0, 255, 128, 65]);
  assert.equal(second.status, 429);
  assert.equal(second.statusText, 'Slow down');
  assert.equal(second.url, `${url}?page=2`);
  assert.equal(second.redirected, true);
  replay.assertComplete();
});

test('recording forwards Request settings and matches exact JSON and form request bodies', async () => {
  const received = [];
  const record = createRepairFetch({ mode: 'record', fetchImpl: async (request) => {
    received.push({ method: request.method, body: await request.text(), redirect: request.redirect,
      accept: request.headers.get('accept') });
    return reply('ok');
  } });
  const body = '{"query":"engineer","page":2}';
  await record.fetch(new Request(url, { method: 'POST', body,
    headers: { 'content-type': 'application/json', accept: 'application/json' } }));
  await record.fetch(`${url}?locale=en`, { method: 'POST', body: new URLSearchParams('query=data+engineer&page=3'),
    redirect: 'manual' });
  assert.deepEqual(received, [
    { method: 'POST', body, redirect: 'follow', accept: 'application/json' },
    { method: 'POST', body: 'query=data+engineer&page=3', redirect: 'manual', accept: null },
  ]);
  const replay = createRepairFetch({ mode: 'replay', packets: record.packets });
  assert.equal(await (await replay.fetch(url, { method: 'POST', body,
    headers: { 'content-type': 'application/json' } })).text(), 'ok');
  await replay.fetch(`${url}?locale=en`, { method: 'POST', body: new URLSearchParams('query=data+engineer&page=3') });
  replay.assertComplete();
});

test('concurrent recording reserves invocation order while replay permits unrelated reordering', async () => {
  let releaseFirst;
  const firstReady = new Promise((resolve) => { releaseFirst = resolve; });
  const record = createRepairFetch({ mode: 'record', fetchImpl: async (request) => {
    if (request.url.endsWith('/first')) await firstReady;
    return reply(request.url.endsWith('/first') ? 'first' : 'second');
  } });
  const first = record.fetch(`${url}/first`);
  const second = record.fetch(`${url}/second`);
  await second;
  assert.throws(() => record.assertComplete(), /incomplete|pending/i);
  releaseFirst();
  await first;
  assert.deepEqual(record.packets.map((packet) => packet.request.url), [`${url}/first`, `${url}/second`]);
  record.assertComplete();
  const replay = createRepairFetch({ mode: 'replay', packets: record.packets });
  assert.equal(await (await replay.fetch(`${url}/second`)).text(), 'second');
  assert.equal(await (await replay.fetch(`${url}/first`)).text(), 'first');
  replay.assertComplete();
});

test('duplicate requests replay in invocation order even if live completion order differs', async () => {
  let release;
  let count = 0;
  const pending = new Promise((resolve) => { release = resolve; });
  const record = createRepairFetch({ mode: 'record', fetchImpl: async () => {
    const current = ++count;
    if (current === 1) await pending;
    return reply(String(current));
  } });
  const first = record.fetch(url);
  await record.fetch(url);
  release();
  await first;
  const replay = createRepairFetch({ mode: 'replay', packets: record.packets });
  assert.equal(await (await replay.fetch(url)).text(), '1');
  assert.equal(await (await replay.fetch(url)).text(), '2');
  replay.assertComplete();
});

test('caught replay mismatches and unconsumed packets fail completion without live fallback', async () => {
  const record = createRepairFetch({ mode: 'record', fetchImpl: async () => reply('ok') });
  await record.fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"page":1}' });
  const missing = createRepairFetch({ mode: 'replay', packets: record.packets });
  assert.throws(() => missing.assertComplete(), /unconsumed|unused/i);
  const replay = createRepairFetch({ mode: 'replay', packets: record.packets });
  await assert.rejects(replay.fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: '{"page":2}' }), /match|recorded/i);
  await replay.fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"page":1}' });
  assert.throws(() => replay.assertComplete(), /match|failed/i);
});

test('fetch errors replay safely without retaining arbitrary upstream error text', async () => {
  const record = createRepairFetch({ mode: 'record', fetchImpl: async () => {
    throw new TypeError('Authorization: Bearer super-private-password');
  } });
  await assert.rejects(record.fetch(url), { name: 'TypeError' });
  record.assertComplete();
  assert.equal(JSON.stringify(record.packets).includes('super-private-password'), false);
  const replay = createRepairFetch({ mode: 'replay', packets: record.packets });
  await assert.rejects(replay.fetch(url), { name: 'TypeError', message: record.packets[0].error.message });
  replay.assertComplete();
});

test('HEAD and no-content responses retain a null body', async () => {
  const record = createRepairFetch({ mode: 'record', fetchImpl: async () => reply(null, { status: 204 }) });
  assert.equal((await record.fetch(url, { method: 'HEAD' })).body, null);
  const replay = createRepairFetch({ mode: 'replay', packets: record.packets });
  assert.equal((await replay.fetch(url, { method: 'HEAD' })).body, null);
  replay.assertComplete();
});

test('oversized streamed responses are cancelled and a caught overflow fails completion', async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array([1, 2, 3])); },
    cancel() { cancelled = true; },
  });
  const record = createRepairFetch({ mode: 'record', maxResponseBytes: 4,
    fetchImpl: async () => reply(stream) });
  await assert.rejects(record.fetch(url), /response.*limit|response.*large/i);
  assert.equal(cancelled, true);
  assert.throws(() => record.assertComplete(), /limit|failed/i);
});

test('request count and aggregate body limits cannot be hidden by caught rejections', async () => {
  const capped = createRepairFetch({ mode: 'record', maxRequests: 1, fetchImpl: async () => reply('ok') });
  await capped.fetch(url);
  await assert.rejects(capped.fetch(`${url}?page=2`), /request.*limit/i);
  assert.throws(() => capped.assertComplete(), /limit|failed/i);
  const total = createRepairFetch({ mode: 'record', maxTotalBytes: 3, fetchImpl: async () => reply('ab') });
  await total.fetch(url);
  await assert.rejects(total.fetch(`${url}?page=2`), /total.*limit|aggregate.*limit/i);
  assert.throws(() => total.assertComplete(), /limit|failed/i);
});

test('credential-bearing and unsupported requests never reach the fetch implementation', async () => {
  const cases = [
    ['https://user:password@careers.example.com/jobs'],
    [`${url}?token=secret`], [`${url}?apiKey=secret`], [`${url}?X-Amz-Signature=secret`],
    [`${url}?x-apikey=secret`],
    [url, { headers: { Authorization: 'Bearer secret' } }],
    [url, { headers: { Cookie: 'session=secret' } }],
    [url, { headers: { 'X-Api-Key': 'secret' } }],
    [url, { headers: { 'content-type': 'application/json; token=secret' } }],
    [url, { credentials: 'include' }],
    [url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"filter":{"accessToken":"secret"}}' }],
    [url, { method: 'POST', body: new URLSearchParams('password=secret') }],
    [url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"query":"' + 'x'.repeat(65536) + '"}' }],
    [url, { method: 'POST', body: 'unstructured body' }],
    ['file:///etc/passwd'], ['http://localhost/jobs'], ['http://127.0.0.1/jobs'],
    ['http://2130706433/jobs'], ['http://10.2.3.4/jobs'], ['http://169.254.169.254/latest/meta-data'],
    ['http://[::1]/jobs'], ['http://[::ffff:127.0.0.1]/jobs'], ['http://[fd00:ec2::254]/jobs'],
    ['http://metadata.google.internal/computeMetadata/v1/'],
  ];
  for (const [input, init] of cases) {
    let invoked = false;
    const record = createRepairFetch({ mode: 'record', fetchImpl: async () => {
      invoked = true;
      return reply('should not be fetched');
    } });
    await assert.rejects(record.fetch(input, init));
    assert.equal(invoked, false, `unexpected live fetch for ${input}`);
    assert.equal(JSON.stringify(record.packets).includes('secret'), false);
    assert.throws(() => record.assertComplete(), /failed|reject|incomplete/i);
  }
});

test('unsafe final response URLs and redirect locations reject recording', async () => {
  for (const options of [
    { url: `${url}?token=secret` },
    { status: 302, headers: { location: 'http://169.254.169.254/metadata' } },
    { status: 302, headers: { location: `${url}?signature=secret` } },
  ]) {
    const record = createRepairFetch({ mode: 'record', fetchImpl: async () => reply('body', options) });
    await assert.rejects(record.fetch(url));
    assert.equal(JSON.stringify(record.packets).includes('secret'), false);
    assert.throws(() => record.assertComplete(), /failed|reject/i);
  }
});

test('malformed, oversized and credential-bearing replay archives are rejected up front', async () => {
  const record = createRepairFetch({ mode: 'record', fetchImpl: async () => reply('ok') });
  await record.fetch(url);
  for (const mutate of [
    (packet) => { packet.request.url += '?token=secret'; },
    (packet) => { packet.response.bodyBase64 = '*invalid*'; },
    (packet) => { packet.response.status = 999; },
    (packet) => { packet.response.statusText = '\u2603'; },
    (packet) => { packet.response.headers['set-cookie'] = 'session=secret'; },
  ]) {
    const packets = JSON.parse(JSON.stringify(record.packets));
    mutate(packets[0]);
    assert.throws(() => createRepairFetch({ mode: 'replay', packets }));
  }
  assert.throws(() => createRepairFetch({ mode: 'replay', packets: record.packets, maxResponseBytes: 1 }), /limit|large/i);
  assert.throws(() => createRepairFetch({ mode: 'replay', packets: [...record.packets, ...record.packets], maxRequests: 1 }), /limit/i);
});

test('custom request methods preserve their original case through replay', async () => {
  const record = createRepairFetch({ mode: 'record', fetchImpl: async (request) => reply(request.method) });
  assert.equal(await (await record.fetch(url, { method: 'search2' })).text(), 'search2');
  const replay = createRepairFetch({ mode: 'replay', packets: record.packets });
  assert.equal(await (await replay.fetch(url, { method: 'search2' })).text(), 'search2');
  replay.assertComplete();
});

test('a swallowed replay request stream error still fails completion after all packets were consumed', async () => {
  const record = createRepairFetch({ mode: 'record', fetchImpl: async () => reply('ok') });
  await record.fetch(url);
  const replay = createRepairFetch({ mode: 'replay', packets: record.packets });
  await replay.fetch(url);
  const body = new ReadableStream({ start(controller) { controller.error(new Error('request stream failed')); } });
  await assert.rejects(replay.fetch(url, { method: 'POST', body, duplex: 'half',
    headers: { 'content-type': 'application/json' } }));
  assert.throws(() => replay.assertComplete(), /failed|incomplete/i);
});
