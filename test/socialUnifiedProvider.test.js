import test from 'node:test';
import assert from 'node:assert/strict';
import { createSocialProvider, socialAccountConfig } from '../src/social/providers.js';
import { encryptSocialToken } from '../src/social/security.js';

const env = {
  SOCIAL_INSTAGRAM_CLIENT_ID: '123', SOCIAL_INSTAGRAM_CLIENT_SECRET: 'app-secret',
  SOCIAL_INSTAGRAM_CONFIG_ID: '456', SOCIAL_INSTAGRAM_ACCOUNT_ID: '789',
  SOCIAL_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString('base64'),
};
const json = data => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
const debug = () => ({ app_id: '123', type: 'SYSTEM_USER', is_valid: true, expires_at: 0,
  data_access_expires_at: 0, scopes: ['instagram_basic', 'instagram_content_publish'] });
function exchangeProvider({ inspection = debug(), business = '303', accounts = [{ id: '789', username: 'jobverify.in' }], token = {} } = {}) {
  const calls = [];
  const provider = createSocialProvider({ env, fetch: async (input, options) => {
    const url = new URL(input); calls.push({ url, options });
    assert.equal(url.origin, 'https://graph.facebook.com');
    assert.equal(options.redirect, 'error');
    if (url.pathname === '/v27.0/oauth/access_token') {
      assert.equal(url.searchParams.get('client_id'), '123');
      assert.equal(url.searchParams.get('client_secret'), 'app-secret');
      assert.equal(url.searchParams.get('code'), 'authorization-code');
      assert.equal(url.searchParams.get('redirect_uri'), 'https://api.jobverify.in/api/admin/social-accounts/instagram/callback');
      return json({ access_token: 'system-user-token', token_type: 'bearer', ...token });
    }
    if (url.pathname === '/v27.0/debug_token') {
      assert.equal(url.searchParams.get('input_token'), 'system-user-token');
      assert.equal(options.headers.Authorization, 'Bearer 123|app-secret');
      return json({ data: inspection });
    }
    assert.equal(options.headers.Authorization, 'Bearer system-user-token');
    if (url.pathname === '/v27.0/me') {
      assert.equal(url.searchParams.get('fields'), 'client_business_id');
      return json({ id: '202', client_business_id: business });
    }
    if (url.pathname === '/v27.0/me/assigned_instagram_accounts') {
      assert.equal(url.searchParams.get('fields'), 'id,username');
      return json({ data: accounts });
    }
    assert.fail(`Unexpected provider endpoint: ${url.pathname}`);
  } });
  return { provider, calls };
}

test('Unified Login opens the business dialog with the selected configuration and OAuth state', () => {
  const url = new URL(createSocialProvider({ env }).authorizationUrl('instagram', 'private-state'));
  assert.equal(url.origin + url.pathname, 'https://www.facebook.com/dialog/oauth');
  assert.equal(url.searchParams.get('client_id'), '123');
  assert.equal(url.searchParams.get('config_id'), '456');
  assert.equal(url.searchParams.get('state'), 'private-state');
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('prompt'), 'login');
  assert.equal(url.searchParams.get('redirect_uri'), 'https://api.jobverify.in/api/admin/social-accounts/instagram/callback');
  assert.equal(url.searchParams.has('scope'), false);
  assert.equal(url.searchParams.has('enable_fb_login'), false);
});

test('invalid Unified Login identifiers fail setup instead of silently selecting another flow', () => {
  for (const name of ['SOCIAL_INSTAGRAM_CONFIG_ID', 'SOCIAL_INSTAGRAM_CLIENT_ID']) {
    assert.throws(() => socialAccountConfig('instagram', { ...env, [name]: 'invalid' }), error =>
      error.statusCode === 503 && error.setup.invalid.includes(name));
  }
});

test('verified system-user tokens retain the business, configuration, destination and explicit non-expiring lifetime', async () => {
  const { provider, calls } = exchangeProvider({ accounts: [{ id: '999', username: 'another-account' }, { id: '789', username: 'jobverify.in' }] });
  const token = await provider.exchange('instagram', 'authorization-code');
  assert.equal(token.accessToken, 'system-user-token');
  assert.equal(token.destination, '789'); assert.equal(token.label, 'jobverify.in');
  assert.equal(token.authMode, 'unified'); assert.equal(token.configId, '456'); assert.equal(token.clientBusinessId, '303');
  assert.equal(token.neverExpires, true); assert.equal(token.expiresIn, null);
  assert.deepEqual(token.scopes, ['instagram_basic', 'instagram_content_publish']);
  assert.equal(calls.length, 4);
});

test('Unified Login rejects invalid tokens, another app, missing permissions, and unknown or expired lifetimes', async () => {
  for (const changes of [
    { is_valid: false }, { app_id: '999' }, { scopes: ['instagram_basic'] },
    { expires_at: undefined }, { expires_at: Math.floor(Date.now() / 1000) - 1 },
    { data_access_expires_at: Math.floor(Date.now() / 1000) - 1 },
  ]) {
    const { provider } = exchangeProvider({ inspection: { ...debug(), ...changes } });
    await assert.rejects(provider.exchange('instagram', 'authorization-code'), error => error.auth === true);
  }
});

test('Unified Login refuses an unassigned Instagram destination or a missing business identity', async () => {
  for (const fixture of [{ accounts: [{ id: '999', username: 'another-account' }] }, { business: '' }, { business: 'invalid' }]) {
    const { provider } = exchangeProvider(fixture);
    await assert.rejects(provider.exchange('instagram', 'authorization-code'), error => error.auth === true);
  }
});

test('a system-user data-access deadline takes precedence over a non-expiring token setting', async () => {
  const { provider } = exchangeProvider({ inspection: { ...debug(), data_access_expires_at: Math.floor(Date.now() / 1000) + 3600 } });
  const token = await provider.exchange('instagram', 'authorization-code');
  assert.equal(token.neverExpires, false); assert.ok(token.expiresIn >= 3500 && token.expiresIn <= 3600);
});

test('Unified Login paginates assigned accounts without following provider-supplied URLs', async () => {
  let pages = 0;
  const provider = createSocialProvider({ env, fetch: async (input, options) => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://graph.facebook.com');
    if (url.pathname.endsWith('/oauth/access_token')) return json({ access_token: 'system-user-token' });
    if (url.pathname.endsWith('/debug_token')) return json({ data: debug() });
    assert.equal(options.headers.Authorization, 'Bearer system-user-token');
    if (url.pathname.endsWith('/me')) return json({ id: '202', client_business_id: '303' });
    pages++;
    if (pages === 1) return json({ data: [{ id: '999' }], paging: { next: 'https://untrusted.example/token', cursors: { after: 'next-page' } } });
    assert.equal(url.searchParams.get('after'), 'next-page');
    return json({ data: [{ id: '789', username: 'jobverify.in' }] });
  } });
  assert.equal((await provider.exchange('instagram', 'authorization-code')).destination, '789');
  assert.equal(pages, 2);
});

test('publishing uses the account token mode even when the configured login flow changes', async () => {
  const calls = []; const replies = [{ id: '10' }, { status_code: 'FINISHED' }, { id: '11' }, { id: '11', owner: { id: '789' }, caption: 'Approved caption', permalink: 'https://www.instagram.com/p/receipt/' }, { id: '12' }];
  const provider = createSocialProvider({ env, fetch: async (url, options) => { calls.push({ url: new URL(url), options }); return json(replies.shift()); } });
  const account = { _id: 'instagram', authMode: 'unified', neverExpires: true, accessToken: encryptSocialToken('system-user-token', env.SOCIAL_TOKEN_ENCRYPTION_KEY) };
  let row = { platform: 'instagram', destination: '789', phase: 'prepare', snapshot: { caption: 'Approved caption', facts: { company: 'Acme', title: 'Engineer' } } };
  row = { ...row, ...await provider.step(row, account, { now: new Date(), imageUrl: 'https://api.jobverify.in/approved.jpg' }) };
  row = { ...row, ...await provider.step(row, account, { now: new Date() }) };
  assert.equal(row.phase, 'publish');
  assert.equal((await provider.publish(row, account)).providerId, '11');
  assert.equal((await provider.receipt(row, account, '11')).published, true);
  assert.equal(calls.length, 4);
  assert.ok(calls.every(call => call.url.origin === 'https://graph.facebook.com' && call.options.headers.Authorization === 'Bearer system-user-token'));
  await provider.step({ ...row, phase: 'prepare' }, { ...account, authMode: undefined }, { now: new Date(), imageUrl: 'https://api.jobverify.in/approved.jpg' });
  assert.equal(calls[4].url.origin, 'https://graph.instagram.com');
});

test('system-user tokens never use the legacy Instagram refresh endpoint', async () => {
  let requests = 0;
  const provider = createSocialProvider({ env, fetch: async () => { requests++; return json({ access_token: 'wrong', expires_in: 3600 }); } });
  assert.equal(await provider.refresh({ _id: 'instagram', authMode: 'unified' }), null);
  assert.equal(requests, 0);
});
