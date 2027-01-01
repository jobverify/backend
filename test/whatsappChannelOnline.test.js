import test from 'node:test';
import assert from 'node:assert/strict';
import { runOnlinePairing } from '../scripts/whatsapp-channel-online.js';

const env = { CODESPACES: 'true', GOWA_DB_URI: 'postgresql://gowa:password@db.example/gowa?sslmode=verify-full',
  GOWA_BASIC_AUTH: 'jobverify:a-long-random-password' };

test('online pairing refuses to start outside Codespaces', async () => {
  let started = false;
  await assert.rejects(runOnlinePairing('start', { env: { ...env, CODESPACES: '' }, execute: async () => { started = true; } }), /Codespaces/);
  assert.equal(started, false);
});

test('missing secrets and non-verifying database URLs are rejected before Docker', async () => {
  for (const overrides of [{ GOWA_DB_URI: '' }, { GOWA_BASIC_AUTH: '' },
    { GOWA_DB_URI: 'postgresql://gowa:password@db.example/gowa?sslmode=require' },
    { GOWA_DB_URI: 'postgresql://gowa:password@ep-test-pooler.example/gowa?sslmode=verify-full' },
    { GOWA_DB_URI: 'postgresql://gowa:password@aws-0-region.pooler.supabase.com/gowa?sslmode=verify-full' },
    { GOWA_DB_URI: 'postgresql://gowa:password@db.example/gowa?sslmode=verify-full&sslmode=disable' },
    { GOWA_BASIC_AUTH: 'jobverify:short' }]) {
    let started = false;
    await assert.rejects(runOnlinePairing('start', { env: { ...env, ...overrides }, execute: async () => { started = true; } }));
    assert.equal(started, false);
  }
});

test('Docker receives secrets only in its environment and no backend installation or sends run', async () => {
  const calls = [];
  const codespaceEnv = { ...env, CODESPACE_NAME: 'jobverify-pairing',
    GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: 'app.github.dev' };
  const result = await runOnlinePairing('start', { env: codespaceEnv, checkReady: async () => true,
    execute: async (args, variables) => { calls.push({ args, variables }); return true; } });
  assert.equal(result.started, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].args.includes(env.GOWA_DB_URI), false);
  assert.equal(calls[1].args.includes(env.GOWA_BASIC_AUTH), false);
  assert.equal(calls[1].variables.GOWA_DB_URI, env.GOWA_DB_URI);
  assert.equal(calls[1].variables.APP_TRUSTED_ORIGINS, 'https://jobverify-pairing-3000.app.github.dev');
  assert.deepEqual(calls[1].args.slice(-2), ['up', '-d']);
  assert.doesNotMatch(JSON.stringify(result), /password|postgresql:|a-long-random/);
});

test('Docker failures cannot expose provider bodies or credentials', async () => {
  await assert.rejects(runOnlinePairing('start', { env, attempts: 2, sleep: async () => {},
    execute: async () => { throw new Error(env.GOWA_DB_URI + env.GOWA_BASIC_AUTH); } }), error => {
    assert.match(error.message, /Docker/);
    assert.doesNotMatch(error.message, /password|postgresql:|a-long-random/);
    return true;
  });
});

test('slow Docker startup is retried before starting and waiting for GOWA', async () => {
  let daemonChecks = 0;
  let serviceChecks = 0;
  const result = await runOnlinePairing('start', { env, sleep: async () => {}, attempts: 3,
    execute: async args => args[0] !== 'info' || ++daemonChecks === 2,
    checkReady: async () => ++serviceChecks === 2 });
  assert.equal(result.started, true);
  assert.equal(daemonChecks, 2);
  assert.equal(serviceChecks, 2);
});

test('a container that starts and then exits is not reported ready and is cleaned up', async () => {
  const calls = [];
  await assert.rejects(runOnlinePairing('start', { env, sleep: async () => {}, attempts: 2,
    execute: async args => { calls.push(args); return true; }, checkReady: async () => false }), /did not become ready/);
  assert.deepEqual(calls.at(-1).slice(-1), ['down']);
});

test('a Compose timeout still attempts cleanup and reports an unsuccessful cleanup', async () => {
  const calls = [];
  await assert.rejects(runOnlinePairing('start', { env, sleep: async () => {}, attempts: 2,
    execute: async args => { calls.push(args); return args[0] === 'info'; } }), /cleanup failed/);
  assert.deepEqual(calls.at(-1).slice(-1), ['down']);
});

test('stop requires no database credentials and never logs out the linked account', async () => {
  const calls = [];
  const result = await runOnlinePairing('stop', { env: { CODESPACES: 'true' },
    execute: async args => { calls.push(args); return true; } });
  assert.equal(result.stopped, true);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].slice(-1), ['down']);
  assert.doesNotMatch(JSON.stringify(calls), /logout|volumes|prune|--rmi/);
});
