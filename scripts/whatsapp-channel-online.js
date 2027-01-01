import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const root = fileURLToPath(new URL('../', import.meta.url));
const compose = fileURLToPath(new URL('../deploy/gowa/compose.yaml', import.meta.url));

async function docker(args, env, timeout = 30_000) {
  return new Promise(done => {
    const child = spawn('docker', args, { cwd: root, env, stdio: 'ignore', windowsHide: true });
    const timer = setTimeout(() => { child.kill('SIGKILL'); done(false); }, timeout);
    child.once('error', () => { clearTimeout(timer); done(false); });
    child.once('close', code => { clearTimeout(timer); done(code === 0); });
  });
}

function validate(env) {
  try {
    const uri = new URL(env.GOWA_DB_URI);
    if (!['postgres:', 'postgresql:'].includes(uri.protocol) || !uri.username || !uri.password
      || !uri.hostname || uri.pathname.length < 2 || /(?:^|[.-])pooler(?:[.-]|$)/.test(uri.hostname)
      || uri.searchParams.getAll('sslmode').length !== 1 || uri.searchParams.get('sslmode') !== 'verify-full'
      || /[\r\n]/.test(env.GOWA_DB_URI)) throw new Error();
  } catch {
    throw new Error('Configure the GOWA_DB_URI Codespaces secret with a direct PostgreSQL URL and sslmode=verify-full.');
  }
  if (!/^[A-Za-z0-9_-]+:[^\s:,]{16,}$/.test(env.GOWA_BASIC_AUTH || '')) {
    throw new Error('Configure the GOWA_BASIC_AUTH Codespaces secret with username:password and a strong password of at least 16 characters.');
  }
}

async function isReady(env) {
  try {
    const response = await fetch('http://127.0.0.1:3000/app/info', {
      headers: { Authorization: `Basic ${Buffer.from(env.GOWA_BASIC_AUTH).toString('base64')}` },
      signal: AbortSignal.timeout(3000)
    });
    const body = await response.json();
    return response.ok && body.code === 'SUCCESS' && String(body.results?.version).replace(/^v/, '') === '10.8.0';
  } catch { return false; }
}

export async function runOnlinePairing(command, { env = process.env, execute = docker,
  checkReady = isReady, sleep = delay, attempts = 30 } = {}) {
  if (env.CODESPACES !== 'true') throw new Error('Run this pairing helper inside GitHub Codespaces.');
  if (!['start', 'stop'].includes(command)) throw new Error('Use online pairing start or stop.');
  if (command === 'start') validate(env);
  const forwardingDomain = env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || 'app.github.dev';
  const trustedOrigin = env.CODESPACE_NAME
    ? `https://${env.CODESPACE_NAME}-3000.${forwardingDomain}`
    : env.APP_TRUSTED_ORIGINS || '';
  // Compose also parses required variables on down; harmless placeholders allow
  // disconnecting when secrets have been rotated or are no longer available.
  const variables = { ...env,
    GOWA_DB_URI: env.GOWA_DB_URI || 'postgresql://unused:unused@127.0.0.1/unused?sslmode=verify-full',
    GOWA_BASIC_AUTH: env.GOWA_BASIC_AUTH || 'unused:unused-placeholder-password',
    APP_TRUSTED_ORIGINS: trustedOrigin };
  const args = ['compose', '--env-file', '/dev/null', '--project-name', 'jobverify-whatsapp-pairing', '-f', compose];
  const invoke = async (commandArgs, timeout) => {
    try { return await execute(commandArgs, variables, timeout); } catch { return false; }
  };
  if (command === 'stop') {
    if (!await invoke([...args, 'down'], 30_000)) throw new Error('Docker could not stop the pairing service. Check Docker readiness.');
    return { stopped: true };
  }
  let daemonReady = false;
  for (let poll = 0; poll < Math.min(attempts, 15); poll++) {
    if (await invoke(['info', '--format', '{{.ServerVersion}}'], 5000)) { daemonReady = true; break; }
    await sleep(500);
  }
  if (daemonReady && await invoke([...args, 'up', '-d'], 240_000)) {
    for (let poll = 0; poll < attempts; poll++) {
      let ready = false;
      try { ready = await checkReady(env); } catch { /* Never expose provider bodies. */ }
      if (ready) return { started: true, port: 3000 };
      await sleep(2000);
    }
  }
  // A timed-out Compose client can leave work in the daemon. Disconnect this
  // dedicated project on every failed start; keep volumes and account login.
  const cleaned = await invoke([...args, 'down'], 30_000);
  throw new Error(cleaned
    ? 'Docker or the GOWA pairing service did not become ready. The pairing container was stopped; check secrets and PostgreSQL access.'
    : 'Docker or the GOWA pairing service did not become ready, and cleanup failed. Stop this Codespace before retrying.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    if (process.argv.length !== 3) throw new Error('Use online pairing start or stop.');
    const result = await runOnlinePairing(process.argv[2]);
    console.log(result.started
      ? 'Pairing service started. Open private port 3000 from the Codespaces Ports tab. Follow deploy/gowa/ONLINE.md; publishing remains disabled.'
      : 'Pairing service stopped without logging out.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
