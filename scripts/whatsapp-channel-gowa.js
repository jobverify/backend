import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { APIError } from '../src/middleware/errorHandler.js';
import { createGowaProvider, GOWA_VERSION } from '../src/services/gowaProvider.js';

const container = 'jobverify-whatsapp-channel';
const image = `ghcr.io/aldinokemal/go-whatsapp-web-multidevice:v${GOWA_VERSION}`;

async function docker(args, env) {
  return new Promise(resolve => {
    const child = spawn('docker', args, { env: { ...process.env, ...env }, stdio: 'ignore', windowsHide: true });
    const timer = setTimeout(() => child.kill(), 120_000);
    child.once('error', () => { clearTimeout(timer); resolve(false); });
    child.once('close', code => { clearTimeout(timer); resolve(code === 0); });
  });
}

function containerEnvironment(env) {
  try {
    const uri = new URL(env.GOWA_DB_URI);
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(uri.hostname);
    if (!['postgres:', 'postgresql:'].includes(uri.protocol) || !uri.username || !uri.password || uri.pathname.length < 2
      || /[\r\n]/.test(env.GOWA_DB_URI) || (!local && uri.searchParams.get('sslmode') !== 'verify-full')) throw new Error();
  } catch { throw new APIError(503, 'Configure GOWA_DB_URI with a persistent PostgreSQL database and verified TLS for remote hosts.'); }
  createGowaProvider({ ...env, GOWA_BASE_URL: 'http://127.0.0.1:3000' });
  return { DB_URI: env.GOWA_DB_URI, DB_KEYS_URI: env.GOWA_DB_URI, CHAT_STORAGE_URI: env.GOWA_DB_URI,
    APP_BASIC_AUTH: env.GOWA_BASIC_AUTH, APP_HOST: '0.0.0.0', APP_PORT: '3000', APP_DEBUG: 'false', APP_STATICS_REQUIRE_AUTH: 'true',
    APP_UI_ENABLED: 'false', APP_UI_AUTO_UPDATE: 'false', MCP_ENABLED: 'false', MCP_OAUTH_ENABLED: 'false', CHATWOOT_ENABLED: 'false',
    WHATSAPP_AUTO_MARK_READ: 'false', WHATSAPP_AUTO_DOWNLOAD_MEDIA: 'false', WHATSAPP_VOIP_ENABLED: 'false',
    WHATSAPP_AUTO_REPLY: '', WHATSAPP_WEBHOOK: '' };
}

export async function runGowaCommand(command, { env = process.env, execute = docker, provider,
  clock = Date.now, sleep = delay } = {}) {
  if (!['start', 'stop', 'check'].includes(command)) throw new APIError(400, 'Use GOWA start, stop or check.');
  const invoke = async (args, variables = {}) => {
    let ok = false;
    try { ok = await execute(args, variables); } catch { /* Never expose Docker output or credentials. */ }
    if (!ok) throw new APIError(503, 'Docker could not complete the GOWA container operation. Check Docker and the pinned image.');
  };
  if (command === 'stop') {
    await invoke(['stop', '--time', '30', container]);
    await invoke(['rm', container]);
    return;
  }
  if (command === 'start') {
    const variables = containerEnvironment(env);
    await invoke(['run', '--detach', '--name', container, '--publish', '127.0.0.1:3000:3000', '--init', '--log-driver', 'none',
      ...Object.keys(variables).flatMap(key => ['--env', key]), image, 'rest'], variables);
    return;
  }
  provider ||= createGowaProvider({ ...env, GOWA_BASE_URL: 'http://127.0.0.1:3000' });
  if (!provider) throw new APIError(503, 'Configure GOWA and pair a device first.');
  const deadline = clock() + 90_000;
  for (let poll = 0; poll < 45 && clock() < deadline; poll++) {
    try { if ((await provider.getConnection()).status === 'WORKING') return; }
    catch (error) {
      if ([401, 403, 404].includes(error.httpStatus)) throw new APIError(503, 'Check GOWA authentication and the paired device ID.');
    }
    if (clock() < deadline) await sleep(Math.min(2000, deadline - clock()));
  }
  throw new APIError(503, 'GOWA did not become ready. Check PostgreSQL access and pair/reconnect the device locally before retrying.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    const command = process.argv[2];
    if (process.argv.length !== 3) throw new APIError(400, 'Use GOWA start, stop or check.');
    await runGowaCommand(command);
    console.log(`GOWA ${command} completed.`);
  } catch (error) {
    console.error(error instanceof APIError ? error.message : 'GOWA operation failed. Check configuration and Docker.');
    process.exitCode = 1;
  }
}
