import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import SocialAccount from '../src/models/SocialAccount.js';
import SocialDelivery from '../src/models/SocialDelivery.js';
import SocialPost from '../src/models/SocialPost.js';
import SocialSettings from '../src/models/SocialSettings.js';
import AdminAudit from '../src/models/AdminAudit.js';
import { beginSocialConnection, completeSocialConnection, disconnectSocialAccount, listSocialAccounts } from '../src/social/accounts.js';
import { decryptSocialToken } from '../src/social/security.js';

test('OAuth connection challenges are account/admin bound, expiring, one-use, and encrypted', { timeout: 60_000 }, async t => {
  const mongo = await MongoMemoryReplSet.create({ binary: { version: '8.2.6', downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/', import.meta.url)) }, replSet: { count: 1 } });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await mongoose.connect(mongo.getUri()); await Promise.all([SocialAccount, SocialDelivery, SocialPost, SocialSettings, AdminAudit].map(model => model.init()));
  const admin = new mongoose.Types.ObjectId(); const other = new mongoose.Types.ObjectId();
  const env = { SOCIAL_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'), SOCIAL_LINKEDIN_CLIENT_ID: 'app', SOCIAL_LINKEDIN_CLIENT_SECRET: 'secret', SOCIAL_LINKEDIN_ORGANIZATION_ID: '1' };
  let exchanges = 0; const now = new Date('2026-11-20T00:00:00Z');
  const provider = { authorizationUrl: (_platform, state) => `https://www.linkedin.com/oauth/v2/authorization?state=${state}`,
    exchange: async () => { exchanges++; return { destination: 'urn:li:organization:1', label: 'Jobverify', scopes: ['w_organization_social', 'r_organization_social'], accessToken: 'secret-access', expiresIn: 5184000 }; } };
  const options = { env, now, provider };
  const initial = await listSocialAccounts({ env });
  assert.deepEqual(initial.find(account => account.platform === 'instagram').setup?.missing,
    ['SOCIAL_INSTAGRAM_CLIENT_ID', 'SOCIAL_INSTAGRAM_CLIENT_SECRET', 'SOCIAL_INSTAGRAM_ACCOUNT_ID']);
  assert.equal(initial.find(account => account.platform === 'linkedin').setup?.callbackUrl,
    'https://api.jobverify.in/api/admin/social-accounts/linkedin/callback');
  const begin = async () => new URL((await beginSocialConnection('linkedin', admin, options)).url).searchParams.get('state');
  const state = await begin();
  await assert.rejects(completeSocialConnection('linkedin', other, 'code', state, options));
  await assert.rejects(completeSocialConnection('instagram', admin, 'code', state, options));
  await assert.rejects(completeSocialConnection('linkedin', admin, 'code', 'wrong-state', options));
  await completeSocialConnection('linkedin', admin, 'code', state, options);
  await assert.rejects(completeSocialConnection('linkedin', admin, 'code', state, options)); assert.equal(exchanges, 1);
  const stored = await SocialAccount.findById('linkedin').select('+accessToken +pendingOAuth').lean();
  assert.equal(decryptSocialToken(stored.accessToken, env.SOCIAL_TOKEN_ENCRYPTION_KEY), 'secret-access');
  assert.equal(stored.pendingOAuth, undefined); assert.equal(stored.revision, 1);
  assert.doesNotMatch(JSON.stringify(await listSocialAccounts({ env })), /secret-access|accessToken|pendingOAuth|client-secret/);
  const expired = await begin(); await assert.rejects(completeSocialConnection('linkedin', admin, 'code', expired, { ...options, now: new Date('2026-11-20T00:11:00Z') }));
  await disconnectSocialAccount('linkedin', admin); assert.equal((await SocialAccount.findById('linkedin')).status, 'disconnected');
  assert.equal((await SocialAccount.findById('linkedin').select('+accessToken')).accessToken, undefined);

  const instagramEnv = { ...env, SOCIAL_INSTAGRAM_CLIENT_ID: '123', SOCIAL_INSTAGRAM_CLIENT_SECRET: 'app-secret',
    SOCIAL_INSTAGRAM_ACCOUNT_ID: '789', SOCIAL_INSTAGRAM_CONFIG_ID: '456' };
  let instagramExchanges = 0;
  const instagramProvider = { authorizationUrl: (_platform, value) => `https://www.facebook.com/dialog/oauth?state=${value}`,
    exchange: async () => { instagramExchanges++; return { destination: '789', label: 'jobverify.in', scopes: ['instagram_basic', 'instagram_content_publish'],
      accessToken: 'private-system-user-token', authMode: 'unified', configId: '456', clientBusinessId: '303', neverExpires: true, expiresIn: null }; } };
  const instagramOptions = { env: instagramEnv, now, provider: instagramProvider };
  const beginInstagram = async () => new URL((await beginSocialConnection('instagram', admin, instagramOptions)).url).searchParams.get('state');

  await t.test('changing the app, configuration or login mode invalidates an outstanding challenge before token exchange', async () => {
    for (const changed of [{ SOCIAL_INSTAGRAM_CONFIG_ID: '999' }, { SOCIAL_INSTAGRAM_CLIENT_ID: '999' }, { SOCIAL_INSTAGRAM_CONFIG_ID: '' }]) {
      const pending = await beginInstagram();
      await assert.rejects(completeSocialConnection('instagram', admin, 'code', pending, { ...instagramOptions, env: { ...instagramEnv, ...changed } }), error => error.statusCode === 409);
    }
    assert.equal(instagramExchanges, 0);
  });

  await t.test('a verified non-expiring system-user token is encrypted and retains its login context without a fabricated expiry', async () => {
    const pending = await beginInstagram();
    const result = await completeSocialConnection('instagram', admin, 'code', pending, instagramOptions);
    const connected = await SocialAccount.findById('instagram').select('+accessToken').lean();
    assert.equal(result.status, 'ready'); assert.equal(result.neverExpires, true); assert.equal(result.expiresAt, null);
    assert.equal(connected.authMode, 'unified'); assert.equal(connected.configId, '456'); assert.equal(connected.clientBusinessId, '303');
    assert.equal(connected.neverExpires, true); assert.equal(connected.expiresAt, null);
    assert.equal(decryptSocialToken(connected.accessToken, env.SOCIAL_TOKEN_ENCRYPTION_KEY), 'private-system-user-token');
    assert.doesNotMatch(JSON.stringify(await listSocialAccounts({ env: instagramEnv })), /private-system-user-token|app-secret|clientBusinessId/);
    await assert.rejects(completeSocialConnection('instagram', admin, 'code', pending, instagramOptions));
    await disconnectSocialAccount('instagram', admin);
    const disconnected = await SocialAccount.findById('instagram').select('+accessToken').lean();
    assert.equal(disconnected.status, 'disconnected'); assert.equal(disconnected.accessToken, undefined);
    assert.notEqual(disconnected.neverExpires, true); assert.equal(disconnected.clientBusinessId, undefined);
  });

  await t.test('an ordinary OAuth token cannot bypass expiry checks with the non-expiring flag', async () => {
    const pending = await begin();
    const noExpiryProvider = { ...provider, exchange: async () => ({ destination: 'urn:li:organization:1', scopes: ['w_organization_social', 'r_organization_social'], accessToken: 'token', neverExpires: true, expiresIn: null }) };
    await assert.rejects(completeSocialConnection('linkedin', admin, 'code', pending, { ...options, provider: noExpiryProvider }));
  });
});
