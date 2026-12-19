import test from 'node:test';
import assert from 'node:assert/strict';
import { socialAccountConfig } from '../src/social/providers.js';

const env = {
  SOCIAL_INSTAGRAM_CLIENT_ID: 'instagram-app', SOCIAL_INSTAGRAM_CLIENT_SECRET: 'private-instagram-secret',
  SOCIAL_INSTAGRAM_ACCOUNT_ID: '12345', SOCIAL_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
};

test('missing Instagram settings identify the exact setup fields without exposing secrets', () => {
  assert.throws(() => socialAccountConfig('instagram', { SOCIAL_TOKEN_ENCRYPTION_KEY: env.SOCIAL_TOKEN_ENCRYPTION_KEY }), error => {
    assert.equal(error.statusCode, 503);
    assert.deepEqual(error.setup?.missing, ['SOCIAL_INSTAGRAM_CLIENT_ID', 'SOCIAL_INSTAGRAM_CLIENT_SECRET', 'SOCIAL_INSTAGRAM_ACCOUNT_ID']);
    assert.equal(error.setup.callbackUrl, 'https://api.jobverify.in/api/admin/social-accounts/instagram/callback');
    assert.doesNotMatch(JSON.stringify(error.setup), /private-instagram-secret/);
    return true;
  });
});

test('invalid Instagram settings are distinguished from missing configuration', () => {
  assert.throws(() => socialAccountConfig('instagram', { ...env, SOCIAL_INSTAGRAM_ACCOUNT_ID: 'https://instagram.com/jobverify.in', SOCIAL_TOKEN_ENCRYPTION_KEY: 'invalid-key', PUBLIC_API_ORIGIN: 'http://localhost:3000' }), error => {
    assert.deepEqual(error.setup?.missing, []);
    assert.deepEqual(error.setup.invalid, ['SOCIAL_INSTAGRAM_ACCOUNT_ID', 'SOCIAL_TOKEN_ENCRYPTION_KEY', 'PUBLIC_API_ORIGIN']);
    assert.equal(error.setup.callbackUrl, null);
    return true;
  });
});

test('Instagram connection configuration remains independent of LinkedIn setup', () => {
  const configured = socialAccountConfig('instagram', env);
  assert.equal(configured.destination, '12345');
  assert.equal(configured.redirectURI, 'https://api.jobverify.in/api/admin/social-accounts/instagram/callback');
  assert.throws(() => socialAccountConfig('linkedin', env), error => {
    assert.deepEqual(error.setup?.missing, ['SOCIAL_LINKEDIN_CLIENT_ID', 'SOCIAL_LINKEDIN_CLIENT_SECRET', 'SOCIAL_LINKEDIN_ORGANIZATION_ID']);
    return true;
  });
});
