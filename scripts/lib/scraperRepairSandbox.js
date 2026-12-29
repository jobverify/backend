import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const IMAGE = 'node:24.14.0-bookworm-slim';
const TEST_IMAGE = 'jobverify-scraper-repair-tests:node24-mongo8.2.6';
const FILE_LIMIT = 16 * 1024 * 1024;
const LOG_LIMIT = 8 * 1024 * 1024;
const OS_ENVIRONMENT = new Set(['path', 'systemroot', 'windir', 'temp', 'tmp', 'tmpdir', 'comspec', 'pathext']);

function validSource(source) {
  if (typeof source !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,127}$/.test(source)) {
    throw new Error('Invalid scraper source.');
  }
  return source;
}

function absoluteDirectory(value) {
  if (typeof value !== 'string' || !path.isAbsolute(value) || /[,\x00-\x1f\x7f]/.test(value)) {
    throw new Error('Mount paths must be absolute paths without commas or control characters.');
  }
  return path.resolve(value);
}

function contains(directory, target) {
  const relative = path.relative(directory, target);
  return !relative || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

/** Fixed commands and explicit environment values are the entire container API. */
export function dockerArguments({ repoRoot, harnessRoot, evidenceDirectory, outputDirectory,
  brokerDirectory, mongoDirectory, source, mode, image } = {}) {
  validSource(source);
  if (!['record', 'replay', 'test'].includes(mode)) throw new Error('Invalid sandbox mode.');
  const fixedImage = mode === 'test' ? TEST_IMAGE : IMAGE;
  if (image !== undefined && image !== fixedImage) throw new Error('The scraper repair sandbox image is fixed.');
  const repository = absoluteDirectory(repoRoot);
  const harness = absoluteDirectory(harnessRoot);
  const evidence = absoluteDirectory(evidenceDirectory);
  const output = absoluteDirectory(outputDirectory);
  if ((mode === 'test' && mongoDirectory === undefined) || (mode !== 'test' && mongoDirectory !== undefined)) {
    throw new Error('Mongo binary directory is required only for sandbox test mode.');
  }
  const mongo = mode === 'test' ? absoluteDirectory(mongoDirectory) : null;
  if ((mode === 'replay' && brokerDirectory === undefined) || (mode !== 'replay' && brokerDirectory !== undefined)) {
    throw new Error('Broker directory is required only for sandbox replay mode.');
  }
  const broker = mode === 'replay' ? absoluteDirectory(brokerDirectory) : null;
  for (const input of [repository, harness, evidence, ...(mongo ? [mongo] : []), ...(broker ? [broker] : [])]) {
    if (contains(input, output) || contains(output, input)) throw new Error('Writable output must be separate from all sandbox inputs.');
  }
  const environment = {
    MONGO_URI: '', TELEGRAM_ENABLED: 'false', POST_SCRAPE_CLASSIFICATION_MODE: 'off',
    JOB_DESCRIPTION_REWRITE_MODE: 'off', DESCRIPTION_REWRITE_MODE: 'off',
    SCRAPER_DISABLE_DRY_RUN_PUBLIC_EXPERIENCE: '1', SCRAPER_ONLY: source,
    SCRAPER_CHECKPOINT_FILE: '/output/run-state.json', SCRAPER_DRY_RUN_OUTPUT_DIRECTORY: '/output/jobs',
    SCRAPER_RAW_CAPTURE_DIRECTORY: '/output/raw', SCRAPER_CONCURRENCY: '1',
    SCRAPER_SOURCE_LIFECYCLE_TIMEOUT_MS: '180000', NODE_OPTIONS: '--max-old-space-size=1024',
  };
  if (mode === 'test') Object.assign(environment, { MONGOMS_DOWNLOAD_DIR: '/mongo-binaries',
    MONGOMS_VERSION: '8.2.6', MONGOMS_RUNTIME_DOWNLOAD: 'false' });
  const args = ['run', '--rm', '--network', mode === 'record' ? 'bridge' : 'none',
    '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
    '--pids-limit', mode === 'test' ? '256' : '128', '--memory', '1536m', '--cpus', '1', '--user', '65534:65534',
    '--workdir', '/backend', '--tmpfs', mode === 'test'
      ? '/tmp:rw,noexec,nosuid,size=512m' : '/tmp:rw,noexec,nosuid,size=128m',
    '--tmpfs', '/app/.git:ro,noexec,nosuid,size=1m',
    '--tmpfs', '/backend/.git:ro,noexec,nosuid,size=1m',
    '--mount', `type=bind,source=${repository},target=/backend,readonly`,
    '--mount', `type=bind,source=${repository},target=/app,readonly`,
    '--mount', `type=bind,source=${path.join(harness, 'scripts')},target=/harness/scripts,readonly`,
    '--mount', `type=bind,source=${path.join(repository, 'node_modules')},target=/harness/node_modules,readonly`,
    '--mount', `type=bind,source=${evidence},target=/evidence,readonly`,
    '--mount', `type=bind,source=${output},target=/output`];
  if (broker) args.push('--mount', `type=bind,source=${broker},target=/broker,readonly`);
  if (mongo) args.push('--mount', `type=bind,source=${mongo},target=/mongo-binaries,readonly`);
  for (const [name, value] of Object.entries(environment)) args.push('--env', `${name}=${value}`);
  if (mode === 'test') {
    return [...args, fixedImage, 'node', '--test', '--test-concurrency=1',
      'scraper/**/*.test.js', 'scraper-support/**/*.test.js'];
  }
  return [...args, fixedImage, 'node', '/harness/scripts/scraper-repair/entry.js', mode, source];
}

function boundedJson(directory, relative, optional = false, limit = FILE_LIMIT) {
  const file = path.resolve(directory, relative);
  let information;
  try { information = fs.lstatSync(file); }
  catch (error) {
    if (optional && error.code === 'ENOENT') return undefined;
    throw new Error(`Required sandbox result file is missing: ${relative}`, { cause: error });
  }
  if (!information.isFile() || information.isSymbolicLink()) throw new Error('Sandbox results must be regular files.');
  if (!contains(directory, fs.realpathSync(file))) throw new Error('Sandbox result file escapes its output directory.');
  const descriptor = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    information = fs.fstatSync(descriptor);
    if (!information.isFile()) throw new Error('Sandbox results must be regular files.');
    if (information.size > limit) throw new Error('Sandbox result file byte limit exceeded.');
    const data = Buffer.alloc(information.size + 1);
    let length = 0;
    while (length < data.length) {
      const count = fs.readSync(descriptor, data, length, data.length - length, length);
      if (!count) break;
      length += count;
    }
    if (length > information.size) throw new Error('Sandbox result file changed while being read.');
    try { return JSON.parse(data.toString('utf8', 0, length)); }
    catch { throw new Error(`Invalid sandbox JSON result: ${relative}`); }
  } finally {
    fs.closeSync(descriptor);
  }
}

/** Read only the selected source, after proving that its HTTP transport finished. */
export function readRepairResult(directory, source, { transportVerified = false } = {}) {
  validSource(source);
  const output = fs.realpathSync(absoluteDirectory(directory));
  if (transportVerified !== true) {
    const transport = boundedJson(output, 'transport.json');
    if (transport?.complete !== true || transport.error != null || !Number.isSafeInteger(transport.requests)
      || transport.requests < 0 || transport.requests > 120) throw new Error('Sandbox transport did not complete.');
  }
  const checkpoint = boundedJson(output, 'run-state.json');
  const completed = checkpoint?.completed;
  const result = completed && Object.hasOwn(completed, source) ? completed[source]?.result : undefined;
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('Source has no completed checkpoint result.');
  const jobs = boundedJson(output, path.join('jobs', `${source}.json`), true) ?? [];
  if (!Array.isArray(jobs)) throw new Error('Sandbox jobs must be an array.');
  return { result, jobs };
}

function dockerEnvironment() {
  return Object.fromEntries(Object.entries(process.env).filter(([name]) => OS_ENVIRONMENT.has(name.toLowerCase())));
}

function futureOutputDirectory(directory) {
  let existing = directory;
  const missing = [];
  while (true) {
    let information;
    try { information = fs.lstatSync(existing); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      missing.unshift(path.basename(existing));
      const parent = path.dirname(existing);
      if (parent === existing) throw new Error('Sandbox output has no existing parent.', { cause: error });
      existing = parent;
      continue;
    }
    if ((!missing.length && information.isSymbolicLink()) || !fs.statSync(existing).isDirectory()) {
      throw new Error('Sandbox output must be a directory and cannot be a symlink.');
    }
    return path.join(fs.realpathSync(existing), ...missing);
  }
}

/** Execute without a shell, host credentials, or an inherited application environment. */
export async function runRepairSandbox(options) {
  // The actual replay broker is created by this host process after preflight.
  const withBroker = (values, brokerDirectory = values.evidenceDirectory) => ({ ...values,
    brokerDirectory: values.mode === 'replay' ? brokerDirectory : undefined });
  dockerArguments(withBroker(options));
  const inputs = ['repoRoot', 'harnessRoot', 'evidenceDirectory', ...(options.mode === 'test' ? ['mongoDirectory'] : [])];
  for (const field of inputs) {
    if (!fs.statSync(options[field]).isDirectory()) throw new Error('Sandbox mounts must be directories.');
  }
  const canonical = Object.fromEntries(inputs
    .map((field) => [field, fs.realpathSync(options[field])]));
  canonical.outputDirectory = futureOutputDirectory(absoluteDirectory(options.outputDirectory));
  // Resolve existing ancestors and check boundaries before creating or chmodding.
  dockerArguments(withBroker({ ...options, ...canonical }));
  fs.mkdirSync(canonical.outputDirectory, { recursive: true, mode: 0o777 });
  if (fs.lstatSync(canonical.outputDirectory).isSymbolicLink()) throw new Error('Sandbox output cannot be a symlink.');
  canonical.outputDirectory = fs.realpathSync(canonical.outputDirectory);
  dockerArguments(withBroker({ ...options, ...canonical }));
  if (fs.readdirSync(canonical.outputDirectory).length) throw new Error('Sandbox output directory must be empty.');
  fs.chmodSync(canonical.outputDirectory, 0o777);
  let broker;
  if (options.mode === 'replay') {
    const packets = boundedJson(canonical.evidenceDirectory, 'http.json', false, 20 * 1024 * 1024);
    const { startRepairBroker } = await import('./scraperRepairBroker.js');
    broker = await startRepairBroker({ packets });
  }
  try {
  const args = dockerArguments(withBroker({ ...options, ...canonical }, broker?.directory));
  const name = `scraper-repair-${randomUUID()}`;
  args.splice(1, 0, '--name', name);
  const environment = dockerEnvironment();
  const timeout = options.mode === 'test' ? 1200000 : 300000;
  const logs = await new Promise((resolve, reject) => {
    let stdout = '';
    let stderr = '';
    let bytes = 0;
    let failure;
    let settled = false;
    const child = spawn('docker', args, { shell: false, windowsHide: true, env: environment,
      stdio: ['ignore', 'pipe', 'pipe'] });
    const cleanup = () => {
      const removal = spawn('docker', ['rm', '--force', name], { shell: false, windowsHide: true,
        env: environment, stdio: 'ignore', timeout: 10000 });
      removal.on('error', () => {});
      removal.unref();
    };
    const stop = (message) => {
      if (failure || settled) return;
      failure = new Error(message);
      cleanup();
      child.kill('SIGKILL');
    };
    const timer = setTimeout(() => stop('Scraper repair sandbox timed out.'), timeout);
    const capture = (kind, chunk) => {
      bytes += chunk.length;
      if (bytes > LOG_LIMIT) { stop('Scraper repair sandbox log byte limit exceeded.'); return; }
      if (kind === 'stdout') stdout += chunk.toString('utf8');
      else stderr += chunk.toString('utf8');
    };
    child.stdout.on('data', (chunk) => capture('stdout', chunk));
    child.stderr.on('data', (chunk) => capture('stderr', chunk));
    child.once('error', () => {
      settled = true;
      clearTimeout(timer);
      reject(new Error('Docker could not start the scraper repair sandbox.'));
    });
    child.once('close', (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (failure || code !== 0 || signal) {
        const error = failure || new Error(`Scraper repair sandbox failed (exit ${code ?? 'signal'}).`);
        Object.assign(error, { stdout, stderr });
        reject(error);
      } else resolve({ stdout, stderr });
    });
  });
  if (options.mode === 'test') return logs;
  if (broker) await broker.assertComplete();
  return { ...readRepairResult(canonical.outputDirectory, options.source, { transportVerified: Boolean(broker) }), ...logs };
  } finally {
    await broker?.close();
  }
}
