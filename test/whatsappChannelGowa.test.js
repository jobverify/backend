import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runGowaCommand } from '../scripts/whatsapp-channel-gowa.js';

const env = { GOWA_DB_URI: 'postgres://session:private-db-password@db.example.test/gowa?sslmode=verify-full',
  GOWA_BASIC_AUTH: 'jobverify:a-private-password-32-characters', GOWA_DEVICE_ID: 'jobverify-channel' };

test('GOWA container receives persistent Postgres state and disabled side effects without secrets in arguments', async () => {
  const calls = [];
  await runGowaCommand('start', { env, execute: async (args, variables) => { calls.push({ args, variables }); return true; } });
  assert.equal(calls.length, 1);
  const { args, variables } = calls[0];
  assert.deepEqual(args.slice(0, 6), ['run', '--detach', '--name', 'jobverify-whatsapp-channel', '--publish', '127.0.0.1:3000:3000']);
  assert.equal(args.at(-2), 'ghcr.io/aldinokemal/go-whatsapp-web-multidevice:v10.8.0');
  assert.equal(args.at(-1), 'rest');
  assert.doesNotMatch(args.join(' '), /private-db-password|a-private-password|postgres:\/\//);
  assert.equal(variables.DB_URI, env.GOWA_DB_URI);
  assert.equal(variables.DB_KEYS_URI, env.GOWA_DB_URI);
  assert.equal(variables.CHAT_STORAGE_URI, env.GOWA_DB_URI);
  assert.equal(variables.APP_BASIC_AUTH, env.GOWA_BASIC_AUTH);
  for (const key of ['APP_DEBUG', 'APP_UI_ENABLED', 'APP_UI_AUTO_UPDATE', 'MCP_ENABLED', 'MCP_OAUTH_ENABLED', 'CHATWOOT_ENABLED',
    'WHATSAPP_AUTO_MARK_READ', 'WHATSAPP_AUTO_DOWNLOAD_MEDIA', 'WHATSAPP_VOIP_ENABLED']) assert.equal(variables[key], 'false');
  assert.equal(variables.WHATSAPP_AUTO_REPLY, ''); assert.equal(variables.WHATSAPP_WEBHOOK, '');
  assert.ok(args.includes('--log-driver')); assert.ok(args.includes('none'));
  assert.ok(args.includes('--init'));
});

test('GOWA refuses missing/ephemeral storage, weak auth and unverified remote Postgres before starting Docker', async () => {
  let executions = 0;
  for (const patch of [{ GOWA_DB_URI: '' }, { GOWA_DB_URI: 'file:storages/whatsapp.db' },
    { GOWA_DB_URI: 'postgres://u:p@db.example.test/gowa?sslmode=disable' },
    { GOWA_DB_URI: 'postgres://u:p@db.example.test/gowa' }, { GOWA_BASIC_AUTH: '' }, { GOWA_DEVICE_ID: '../wrong' }]) {
    await assert.rejects(runGowaCommand('start', { env: { ...env, ...patch }, execute: async () => { executions++; return true; } }), /Configure|PostgreSQL/);
  }
  assert.equal(executions, 0);
});

test('readiness waits for the paired device without logging in, reconnecting or sending', async () => {
  let polls = 0, sleeps = 0, executions = 0;
  const provider = { getConnection: async () => ({ status: ++polls === 3 ? 'WORKING' : 'NOT_READY' }) };
  await runGowaCommand('check', { env, provider, execute: async () => { executions++; }, sleep: async () => { sleeps++; } });
  assert.equal(polls, 3); assert.equal(sleeps, 2); assert.equal(executions, 0);
});

test('readiness timeout, credential rejection and Docker errors are bounded and redacted', async () => {
  let clock = 0, polls = 0;
  await assert.rejects(runGowaCommand('check', { env, clock: () => clock, sleep: async ms => { clock += ms; },
    provider: { getConnection: async () => { polls++; throw new Error(env.GOWA_DB_URI); } } }), e => {
    assert.match(e.message, /ready|pair/i); assert.doesNotMatch(e.message, /private-db-password|postgres:/); return true;
  });
  assert.ok(polls > 0 && polls <= 45); assert.ok(clock <= 90_000);
  polls = 0;
  await assert.rejects(runGowaCommand('check', { env, sleep: async () => { throw new Error('must not retry'); }, provider: {
    getConnection: async () => { polls++; throw Object.assign(new Error(env.GOWA_BASIC_AUTH), { httpStatus: 401 }); },
  } }), /authentication|device/i);
  assert.equal(polls, 1);
  await assert.rejects(runGowaCommand('start', { env, execute: async () => { throw new Error(env.GOWA_DB_URI); } }), e => {
    assert.match(e.message, /Docker|GOWA/); assert.doesNotMatch(e.message, /private-db-password/); return true;
  });
});

test('cleanup stops then removes only the reserved container, without logging out or needing credentials', async () => {
  const calls = [];
  await runGowaCommand('stop', { env: {}, execute: async args => { calls.push(args); return true; } });
  assert.deepEqual(calls, [['stop', '--time', '30', 'jobverify-whatsapp-channel'], ['rm', 'jobverify-whatsapp-channel']]);
  await assert.rejects(runGowaCommand('logout', { env: {} }), /start|stop|check/);
});

test('the Actions CLI rejects unsafe invocation before connecting and does not print credentials', () => {
  const result = spawnSync(process.execPath, ['scripts/whatsapp-channel-actions.js', '--force'], {
    cwd: fileURLToPath(new URL('../', import.meta.url)), encoding: 'utf8', timeout: 15_000,
    env: { ...process.env, WHATSAPP_CHANNEL_ID: '120363400000001@newsletter', WHATSAPP_CHANNEL_PUBLISH_ENABLED: 'false',
      MONGO_URI: 'mongodb://private-user:private-mongo-password@127.0.0.1:1/jobs', ...env },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /preview or publish/);
  assert.doesNotMatch(result.stdout + result.stderr, /private-mongo-password|private-db-password|a-private-password/);
});
