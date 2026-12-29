import test from 'node:test';
import assert from 'node:assert/strict';
import { createWahaProvider } from '../src/services/wahaProvider.js';

const env = { WAHA_BASE_URL: 'https://waha.example.test', WAHA_API_KEY: 'server-only-test-key-32-characters', WAHA_SESSION: 'jobverify' };
const channelId = '120363400000001@newsletter';

test('WAHA validates configuration before issuing authenticated requests', () => {
  assert.equal(createWahaProvider({}), null);
  for (const patch of [{ WAHA_BASE_URL: 'http://waha.example.test' }, { WAHA_BASE_URL: 'https://user:password@waha.example.test' },
    { WAHA_BASE_URL: 'https://waha.example.test/private?token=x' }, { WAHA_API_KEY: '' }, { WAHA_SESSION: '../other' }]) {
    assert.throws(() => createWahaProvider({ ...env, ...patch }), /Configure WAHA/);
  }
});

test('WAHA discovers only Channels the linked account can publish to, without returning session credentials', async () => {
  const calls = [];
  const provider = createWahaProvider(env, { fetcher: async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).includes('/sessions/')) return Response.json({ status: 'WORKING', me: { id: 'private-phone' }, config: { secret: 'private' } });
    return Response.json([{ id: channelId, name: 'Jobverify', role: 'OWNER' },
      { id: '120363400000002@newsletter', name: 'Other', role: 'SUBSCRIBER' }]);
  } });
  assert.deepEqual(await provider.getConnection(), { status: 'WORKING', channels: [{ id: channelId, name: 'Jobverify', role: 'OWNER' }] });
  assert.ok(calls.some(c => c.url === 'https://waha.example.test/api/sessions/jobverify'));
  for (const { options } of calls) {
    assert.equal(options.headers['X-Api-Key'], env.WAHA_API_KEY);
    assert.equal(options.redirect, 'error');
  }
});

test('WAHA checks Channel ownership and sends the documented text payload with a durable message ID', async () => {
  const calls = [];
  const provider = createWahaProvider(env, { fetcher: async (url, options) => {
    calls.push({ url: String(url), options });
    return Response.json(options.method === 'POST' ? { id: 'true_channel_ABC123', fromMe: true, ack: 1 }
      : { id: channelId, name: 'Jobverify', role: 'ADMIN' });
  } });
  await provider.assertChannel(channelId);
  assert.deepEqual(await provider.sendText({ channelId, text: 'A verified job' }), { providerMessageId: 'true_channel_ABC123' });
  assert.equal(calls.at(-1).url, 'https://waha.example.test/api/sendText');
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), { session: 'jobverify', chatId: channelId, text: 'A verified job', linkPreview: false });
});

test('WAHA refuses direct messages, non-admin Channels and oversized posts', async () => {
  let calls = 0;
  const provider = createWahaProvider(env, { fetcher: async () => { calls++; return Response.json({ id: channelId, role: 'SUBSCRIBER' }); } });
  await assert.rejects(provider.sendText({ channelId: '123@c.us', text: 'Hi' }), /Channel/);
  await assert.rejects(provider.sendText({ channelId, text: 'x'.repeat(3501) }), /3,500/);
  assert.equal(calls, 0);
  await assert.rejects(provider.assertChannel(channelId), /admin/);
});

test('WAHA distinguishes explicit rejections from unknown send outcomes and never leaks response bodies', async () => {
  for (const status of [400, 401, 403, 404, 422, 429, 500, 503]) {
    const provider = createWahaProvider(env, { fetcher: async () => new Response('private-key-secret', { status, headers: { 'Retry-After': '120' } }) });
    await assert.rejects(provider.sendText({ channelId, text: 'Job' }), e => {
      assert.equal(e.definitive, [400, 401, 403, 404, 422, 429].includes(status));
      assert.equal(e.httpStatus, status);
      assert.equal(e.retryAfterSeconds, 120);
      assert.doesNotMatch(e.message, /private-key-secret/);
      return true;
    });
  }
  for (const response of [{}, { id: '' }, { id: 'ABC', ack: -1 }]) {
    const provider = createWahaProvider(env, { fetcher: async () => Response.json(response) });
    await assert.rejects(provider.sendText({ channelId, text: 'Job' }), e => e.definitive === false);
  }
  const provider = createWahaProvider(env, { fetcher: async () => { throw new Error(env.WAHA_API_KEY); } });
  await assert.rejects(provider.sendText({ channelId, text: 'Job' }), e => e.definitive === false && !e.message.includes(env.WAHA_API_KEY));
});
