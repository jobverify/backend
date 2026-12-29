import test from 'node:test';
import assert from 'node:assert/strict';
import { createGowaProvider } from '../src/services/gowaProvider.js';

const env = { GOWA_BASE_URL: 'http://127.0.0.1:3000', GOWA_BASIC_AUTH: 'jobverify:a-long-private-test-password', GOWA_DEVICE_ID: 'jobverify-channel' };
const channelId = '120363400000001@newsletter';
const success = results => Response.json({ code: 'SUCCESS', message: 'Success', results });
const newsletter = { id: channelId, state: { type: 'active' }, thread_metadata: { name: { text: 'Jobverify' } }, viewer_metadata: { mute: 'off', role: 'owner' } };

test('GOWA accepts authenticated loopback or HTTPS only and never silently accepts partial config', () => {
  assert.equal(createGowaProvider({}), null);
  assert.ok(createGowaProvider({ ...env, NODE_ENV: 'production' }));
  assert.ok(createGowaProvider({ ...env, GOWA_BASE_URL: 'https://gowa.example.test' }));
  for (const patch of [{ GOWA_BASE_URL: 'http://remote.example.test' }, { GOWA_BASE_URL: 'https://user:secret@gowa.example.test' },
    { GOWA_BASE_URL: 'https://gowa.example.test/path?secret=x' }, { GOWA_BASIC_AUTH: 'short' }, { GOWA_BASIC_AUTH: 'a:password,other:private' },
    { GOWA_DEVICE_ID: '../other' }, { GOWA_DEVICE_ID: '' }]) {
    assert.throws(() => createGowaProvider({ ...env, ...patch }), /Configure GOWA/);
  }
});

test('GOWA checks the pinned version and v10 device status without disclosing account identities', async () => {
  const calls = [];
  const p = createGowaProvider(env, { fetcher: async (url, options) => {
    calls.push({ url: String(url), options });
    return success(String(url).endsWith('/app/info') ? { version: 'v10.8.0', base_path: '', newsletter_management: true }
      : { device_id: env.GOWA_DEVICE_ID, is_connected: true, is_logged_in: true, jid: 'private-phone@s.whatsapp.net', is_business: false });
  } });
  assert.deepEqual(await p.getConnection(), { status: 'WORKING', channels: [] });
  assert.deepEqual(calls.map(x => x.url), ['http://127.0.0.1:3000/app/info', 'http://127.0.0.1:3000/devices/jobverify-channel/status']);
  for (const { options } of calls) {
    assert.equal(options.headers.Authorization, `Basic ${Buffer.from(env.GOWA_BASIC_AUTH).toString('base64')}`);
    assert.equal(options.headers['X-Device-Id'], env.GOWA_DEVICE_ID);
    assert.equal(options.redirect, 'error');
  }
  const old = createGowaProvider(env, { fetcher: async () => success({ version: 'v9.12.4' }) });
  await assert.rejects(old.getConnection(), /version/);
  const offline = createGowaProvider(env, { fetcher: async url => success(String(url).endsWith('/app/info')
    ? { version: '10.8.0' } : { device_id: env.GOWA_DEVICE_ID, is_connected: true, is_logged_in: false, jid: '', is_business: false }) });
  assert.equal((await offline.getConnection()).status, 'NOT_READY');
});

test('GOWA verifies exact Channel ownership and sends the documented immediate text request', async () => {
  const calls = [];
  const p = createGowaProvider(env, { fetcher: async (url, options) => {
    calls.push({ url: new URL(url), options });
    return success(options.method === 'POST' ? { message_id: '3EB0ABC123', status: 'Message sent' } : newsletter);
  } });
  await p.assertChannel(channelId);
  assert.equal(calls[0].url.pathname, '/newsletter/info');
  assert.equal(calls[0].url.searchParams.get('newsletter_id'), channelId);
  assert.deepEqual(await p.sendText({ channelId, text: 'Verified job', idempotencyKey: 'jobverify:2026-12-20:part-0' }), { providerMessageId: '3EB0ABC123' });
  assert.equal(calls[1].url.pathname, '/send/message');
  assert.deepEqual(JSON.parse(calls[1].options.body), { phone: channelId, message: 'Verified job' });
  assert.equal(calls[1].options.headers['Idempotency-Key'], 'jobverify:2026-12-20:part-0');
});

test('GOWA refuses DMs, missing/non-admin metadata, inactive Channels and unsafe sends before posting', async () => {
  let sends = 0;
  for (const row of [{ ...newsletter, id: '120363400000002@newsletter' }, { ...newsletter, viewer_metadata: null },
    { ...newsletter, viewer_metadata: { role: 'subscriber' } }, { ...newsletter, state: { type: 'suspended' } }]) {
    const p = createGowaProvider(env, { fetcher: async () => success(row) });
    await assert.rejects(p.assertChannel(channelId), /admin/);
  }
  const p = createGowaProvider(env, { fetcher: async () => { sends++; return success({}); } });
  for (const patch of [{ channelId: '123@s.whatsapp.net' }, { text: 'x'.repeat(3501) }, { text: ' ' },
    { idempotencyKey: undefined }, { idempotencyKey: 'a\nb' }, { idempotencyKey: 'x'.repeat(256) }]) {
    await assert.rejects(p.sendText({ channelId, text: 'Job', idempotencyKey: 'stable-key', ...patch }));
  }
  assert.equal(sends, 0);
});

test('GOWA redacts errors and holds malformed or ambiguous send responses', async () => {
  for (const status of [400, 401, 403, 404, 409, 422, 429, 500, 503]) {
    const p = createGowaProvider(env, { fetcher: async () => new Response('private-upstream-secret', { status, headers: { 'Retry-After': '120' } }) });
    await assert.rejects(p.sendText({ channelId, text: 'Job', idempotencyKey: 'stable' }), e => {
      assert.equal(e.httpStatus, status);
      assert.equal(e.definitive, [400, 401, 403, 404, 409, 422, 429].includes(status));
      assert.equal(e.retryAfterSeconds, 120);
      assert.doesNotMatch(e.message, /private-upstream-secret/);
      return true;
    });
  }
  for (const body of [{ code: 'SUCCESS', results: {} }, { code: 'SUCCESS', results: { message_id: '' } },
    { code: 'ERROR', results: { message_id: 'id' } }, { code: 'SUCCESS', results: { schedule_id: 'deferred' } }]) {
    const p = createGowaProvider(env, { fetcher: async () => Response.json(body) });
    await assert.rejects(p.sendText({ channelId, text: 'Job', idempotencyKey: 'stable' }), e => e.definitive === false);
  }
  const p = createGowaProvider(env, { fetcher: async () => { throw new Error(env.GOWA_BASIC_AUTH); } });
  await assert.rejects(p.sendText({ channelId, text: 'Job', idempotencyKey: 'stable' }), e => e.definitive === false && !e.message.includes(env.GOWA_BASIC_AUTH));
});
