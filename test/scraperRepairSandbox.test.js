import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { dockerArguments, readRepairResult } from '../scripts/lib/scraperRepairSandbox.js';

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scraper-repair-sandbox-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const options = { repoRoot: path.join(directory, 'candidate'), harnessRoot: path.join(directory, 'trusted'),
    evidenceDirectory: path.join(directory, 'evidence'), outputDirectory: path.join(directory, 'output'),
    brokerDirectory: path.join(directory, 'broker'),
    source: 'example.workday', mode: 'replay' };
  for (const name of ['repoRoot', 'harnessRoot', 'evidenceDirectory', 'outputDirectory', 'brokerDirectory']) fs.mkdirSync(options[name]);
  fs.writeFileSync(path.join(options.evidenceDirectory, 'http.json'), '[]');
  return options;
}

function writeResult(directory, overrides = {}) {
  fs.mkdirSync(path.join(directory, 'jobs'), { recursive: true });
  fs.writeFileSync(path.join(directory, 'transport.json'), JSON.stringify({ complete: true, error: null, requests: 1 }));
  fs.writeFileSync(path.join(directory, 'run-state.json'), JSON.stringify({ completed: {
    'example.workday': { result: { success: true, jobs: 1, ...overrides } },
  } }));
  fs.writeFileSync(path.join(directory, 'jobs', 'example.workday.json'), JSON.stringify([{ jobId: '123', title: 'Engineer' }]));
}

test('Docker replay arguments isolate networking, mounts, privileges and runtime resources', (t) => {
  const options = fixture(t);
  const args = dockerArguments(options);
  const option = (name) => args[args.indexOf(name) + 1];
  assert.equal(args[0], 'run');
  assert.equal(args.includes('--rm'), true);
  assert.equal(option('--network'), 'none');
  assert.equal(args.includes('--read-only'), true);
  assert.equal(option('--cap-drop'), 'ALL');
  assert.equal(option('--security-opt'), 'no-new-privileges');
  assert.equal(option('--pids-limit'), '128');
  assert.equal(option('--memory'), '1536m');
  assert.equal(option('--cpus'), '1');
  assert.equal(option('--user'), '65534:65534');
  assert.equal(option('--workdir'), '/backend');
  const mounts = args.flatMap((arg, index) => arg === '--mount' ? [args[index + 1]] : []);
  assert.deepEqual(mounts, [
    `type=bind,source=${options.repoRoot},target=/backend,readonly`,
    `type=bind,source=${options.repoRoot},target=/app,readonly`,
    `type=bind,source=${path.join(options.harnessRoot, 'scripts')},target=/harness/scripts,readonly`,
    `type=bind,source=${path.join(options.repoRoot, 'node_modules')},target=/harness/node_modules,readonly`,
    `type=bind,source=${options.evidenceDirectory},target=/evidence,readonly`,
    `type=bind,source=${options.outputDirectory},target=/output`,
    `type=bind,source=${options.brokerDirectory},target=/broker,readonly`,
  ]);
  const temporary = args.flatMap((arg, index) => arg === '--tmpfs' ? [args[index + 1]] : []);
  assert.deepEqual(temporary, ['/tmp:rw,noexec,nosuid,size=128m', '/app/.git:ro,noexec,nosuid,size=1m',
    '/backend/.git:ro,noexec,nosuid,size=1m']);
  const environment = args.flatMap((arg, index) => arg === '--env' ? [args[index + 1]] : []);
  assert.ok(environment.includes('MONGO_URI='));
  assert.ok(environment.includes('SCRAPER_ONLY=example.workday'));
  assert.ok(environment.includes('SCRAPER_DRY_RUN_OUTPUT_DIRECTORY=/output/jobs'));
  assert.ok(environment.includes('SCRAPER_RAW_CAPTURE_DIRECTORY=/output/raw'));
  assert.ok(environment.includes('NODE_OPTIONS=--max-old-space-size=1024'));
  assert.equal(environment.some((entry) => /TOKEN|PASSWORD|SECRET|API_KEY/.test(entry)), false);
  assert.deepEqual(args.slice(-5), ['node:24.14.0-bookworm-slim', 'node', '/harness/scripts/scraper-repair/entry.js', 'replay', 'example.workday']);
  const record = dockerArguments({ ...options, mode: 'record', brokerDirectory: undefined });
  assert.equal(record[record.indexOf('--network') + 1], 'bridge');
  assert.equal(record[record.indexOf('--tmpfs') + 1], '/tmp:rw,noexec,nosuid,size=128m');
});

test('Docker arguments reject source, image and mount option injection', (t) => {
  const options = fixture(t);
  for (const source of ['../example', '-e', 'example\nMONGO_URI=secret', 'example/source', '..', '']) {
    assert.throws(() => dockerArguments({ ...options, source }));
  }
  for (const image of ['--privileged', 'node:latest', 'node:24.14.0-bookworm-slim --network host']) {
    assert.throws(() => dockerArguments({ ...options, image }));
  }
  assert.throws(() => dockerArguments({ ...options, mode: 'live' }));
  assert.throws(() => dockerArguments({ ...options, repoRoot: 'relative/path' }));
  assert.throws(() => dockerArguments({ ...options, repoRoot: `${options.repoRoot},target=/secrets` }));
  assert.throws(() => dockerArguments({ ...options, outputDirectory: path.join(options.repoRoot, 'output') }));
});

test('Docker test mode runs the fixed scraper test command without networking', (t) => {
  const options = fixture(t);
  const mongoDirectory = path.join(path.dirname(options.repoRoot), 'mongo-binaries');
  fs.mkdirSync(mongoDirectory);
  const args = dockerArguments({ ...options, mode: 'test', brokerDirectory: undefined, mongoDirectory });
  assert.equal(args[args.indexOf('--network') + 1], 'none');
  assert.equal(args[args.indexOf('--pids-limit') + 1], '256');
  assert.equal(args[args.indexOf('--tmpfs') + 1], '/tmp:rw,noexec,nosuid,size=512m');
  assert.ok(args.includes(`type=bind,source=${mongoDirectory},target=/mongo-binaries,readonly`));
  assert.ok(args.includes('MONGOMS_DOWNLOAD_DIR=/mongo-binaries'));
  assert.ok(args.includes('MONGOMS_VERSION=8.2.6'));
  assert.ok(args.includes('MONGOMS_RUNTIME_DOWNLOAD=false'));
  assert.deepEqual(args.slice(-6), ['jobverify-scraper-repair-tests:node24-mongo8.2.6', 'node', '--test', '--test-concurrency=1',
    'scraper/**/*.test.js', 'scraper-support/**/*.test.js']);
  assert.throws(() => dockerArguments({ ...options, mode: 'test' }), /mongo/i);
  assert.throws(() => dockerArguments({ ...options, mongoDirectory }), /mongo/i);
  assert.throws(() => dockerArguments({ ...options, brokerDirectory: undefined }), /broker/i);
});

test('readRepairResult returns the requested checkpoint result and captured jobs', (t) => {
  const { outputDirectory } = fixture(t);
  writeResult(outputDirectory);
  assert.deepEqual(readRepairResult(outputDirectory, 'example.workday'), {
    result: { success: true, jobs: 1 }, jobs: [{ jobId: '123', title: 'Engineer' }],
  });
  fs.unlinkSync(path.join(outputDirectory, 'jobs', 'example.workday.json'));
  assert.deepEqual(readRepairResult(outputDirectory, 'example.workday').jobs, []);
});

test('caught transport failures and missing completed sources cannot appear successful', (t) => {
  const { outputDirectory } = fixture(t);
  writeResult(outputDirectory);
  fs.writeFileSync(path.join(outputDirectory, 'transport.json'), JSON.stringify({ complete: false,
    error: 'Replay mismatch', requests: 1 }));
  assert.throws(() => readRepairResult(outputDirectory, 'example.workday'), /transport|complete/i);
  writeResult(outputDirectory);
  assert.throws(() => readRepairResult(outputDirectory, 'another-source'), /completed|result/i);
  assert.throws(() => readRepairResult(outputDirectory, '../example'), /source/i);
});

test('result files must be bounded regular JSON files with job arrays', (t) => {
  const { outputDirectory } = fixture(t);
  writeResult(outputDirectory);
  const jobs = path.join(outputDirectory, 'jobs', 'example.workday.json');
  fs.writeFileSync(jobs, '{}');
  assert.throws(() => readRepairResult(outputDirectory, 'example.workday'), /array|jobs/i);
  const descriptor = fs.openSync(jobs, 'w');
  fs.ftruncateSync(descriptor, 16 * 1024 * 1024 + 1);
  fs.closeSync(descriptor);
  assert.throws(() => readRepairResult(outputDirectory, 'example.workday'), /limit|large/i);
  fs.unlinkSync(jobs);
  fs.mkdirSync(jobs);
  assert.throws(() => readRepairResult(outputDirectory, 'example.workday'), /regular|file/i);
});

const entry = fileURLToPath(new URL('../scripts/scraper-repair/entry.js', import.meta.url));

function runMockEntry(mode, runnerSource, packets = []) {
  const script = `
    import realFs from 'node:fs';
    import { registerHooks } from 'node:module';
    import { pathToFileURL } from 'node:url';
    const archive = Buffer.from(${JSON.stringify(JSON.stringify(packets))});
    const writes = {};
    const modes = {};
    globalThis.fixtureBrokerRequests = [];
    globalThis.entryFixtureFs = { ...realFs,
      mkdirSync() {},
      writeFileSync(file, contents, options) { writes[file] = JSON.parse(contents); modes[file] = options?.mode; },
      lstatSync(file) { if (String(file).endsWith('/http.json')) return { isFile: () => true, isSymbolicLink: () => false, size: archive.length }; return realFs.lstatSync(file); },
      openSync() { return 999; },
      fstatSync() { return { isFile: () => true, size: archive.length }; },
      readSync(fd, target, offset, length, position) { return archive.copy(target, offset, position, position + length); },
      closeSync() {},
    };
    registerHooks({
      resolve(specifier, context, next) {
        if (specifier === 'node:fs') return { url: 'data:text/javascript,export default globalThis.entryFixtureFs', shortCircuit: true };
        if (specifier.endsWith('/scraperRepairBroker.js')) return { url: 'data:text/javascript,' + encodeURIComponent(
          'export function createBrokerFetch({socketPath}) { globalThis.fixtureBrokerSocket = socketPath; return {packets:[],assertComplete(){},fetch:async(input)=>{globalThis.fixtureBrokerRequests.push(String(input));throw new Error("fixture broker mismatch")}} }'
        ), shortCircuit: true };
        if (specifier.endsWith('/backend/scraper-support/runner.js')) return { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(runnerSource)}), shortCircuit: true };
        return next(specifier, context);
      },
    });
    globalThis.fetch = async () => new Response('public fixture');
    process.argv = [process.execPath, ${JSON.stringify(entry)}, ${JSON.stringify(mode)}, 'example.workday'];
    await import(pathToFileURL(${JSON.stringify(entry)}).href);
    process.on('exit', () => console.log('ENTRY_WRITES=' + JSON.stringify({ writes, modes,
      brokerSocket:globalThis.fixtureBrokerSocket,brokerRequests:globalThis.fixtureBrokerRequests })));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', timeout: 10000,
    env: { ...process.env, NODE_OPTIONS: '' } });
  const output = result.stdout.split(/\r?\n/).find((line) => line.startsWith('ENTRY_WRITES='));
  const recorded = output ? JSON.parse(output.slice('ENTRY_WRITES='.length)) : {};
  return { ...result, writes: recorded.writes || null, modes: recorded.modes || {},
    brokerSocket: recorded.brokerSocket, brokerRequests: recorded.brokerRequests };
}

function runMockSandbox(options, status = 0) {
  const module = fileURLToPath(new URL('../scripts/lib/scraperRepairSandbox.js', import.meta.url));
  const script = `
    import fs from 'node:fs';
    import path from 'node:path';
    import { EventEmitter } from 'node:events';
    import { PassThrough } from 'node:stream';
    import { registerHooks } from 'node:module';
    import { pathToFileURL } from 'node:url';
    const options = ${JSON.stringify(options)};
    let started = false;
    let environmentKeys = [];
    let shell;
    globalThis.fixtureSpawn = (command, args, settings) => {
      started = true;
      environmentKeys = Object.keys(settings.env);
      shell = settings.shell;
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.kill = () => {};
      queueMicrotask(() => {
        fs.mkdirSync(path.join(options.outputDirectory, 'jobs'), { recursive: true });
        fs.writeFileSync(path.join(options.outputDirectory, 'transport.json'), JSON.stringify({ complete: true, error: null, requests: 1 }));
        fs.writeFileSync(path.join(options.outputDirectory, 'run-state.json'), JSON.stringify({ completed: {
          [options.source]: { result: { success: true, jobs: 1 } }
        } }));
        fs.writeFileSync(path.join(options.outputDirectory, 'jobs', options.source + '.json'), JSON.stringify([{ jobId: '123' }]));
        child.stdout.emit('data', Buffer.from('bounded public log'));
        child.emit('close', ${status}, null);
      });
      return child;
    };
    registerHooks({ resolve(specifier, context, next) {
      if (specifier === 'node:child_process') return { url: 'data:text/javascript,export const spawn=globalThis.fixtureSpawn', shortCircuit: true };
      return next(specifier, context);
    } });
    process.env.PRIVATE_TEST_TOKEN = 'must-not-propagate';
    process.env.MONGO_URI = 'mongodb://must-not-propagate';
    const { runRepairSandbox } = await import(pathToFileURL(${JSON.stringify(module)}).href);
    try {
      const result = await runRepairSandbox(options);
      console.log(JSON.stringify({ started, environmentKeys, shell, result }));
    } catch (error) { console.log(JSON.stringify({ started, environmentKeys, shell, error: error.message })); }
  `;
  const execution = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', timeout: 10000 });
  assert.equal(execution.status, 0, execution.stderr);
  return JSON.parse(execution.stdout.trim());
}

test('sandbox creates fresh writable output and strips application secrets before spawning Docker', (t) => {
  const options = fixture(t);
  fs.rmdirSync(options.outputDirectory);
  const execution = runMockSandbox({ ...options, mode: 'record', brokerDirectory: undefined });
  assert.equal(execution.error, undefined);
  assert.equal(execution.started, true);
  assert.equal(execution.shell, false);
  assert.equal(execution.environmentKeys.includes('PRIVATE_TEST_TOKEN'), false);
  assert.equal(execution.environmentKeys.includes('MONGO_URI'), false);
  assert.deepEqual(execution.result.jobs, [{ jobId: '123' }]);
  assert.equal(execution.result.stdout, 'bounded public log');
  if (process.platform !== 'win32') assert.equal(fs.statSync(options.outputDirectory).mode & 0o777, 0o777);
});

test('sandbox rejects nonzero Docker status and refuses stale output before launch', (t) => {
  const options = fixture(t);
  const failure = runMockSandbox(options, 7);
  assert.match(failure.error, /exit 7/);
  const stale = runMockSandbox(options);
  assert.equal(stale.started, false);
  assert.match(stale.error, /empty|fresh/i);
});

test('host replay proof rejects forged successful candidate transport with unused packets', (t) => {
  const options = fixture(t);
  fs.writeFileSync(path.join(options.evidenceDirectory, 'http.json'), JSON.stringify([{
    request: { method: 'GET', url: 'https://careers.example.com/jobs', body: null, contentType: null },
    response: { status: 200, statusText: 'OK', headers: { 'content-type': 'text/plain' },
      bodyBase64: 'b2s=', bodyNull: false, url: 'https://careers.example.com/jobs', redirected: false },
  }]));
  const failure = runMockSandbox(options);
  assert.equal(failure.started, true);
  assert.match(failure.error, /unconsumed|unused|replay/i);
});

test('trusted entry installs the recorder before running the selected dry-run source', () => {
  const execution = runMockEntry('record', `
    if (!process.argv.includes('--dry-run') || !process.argv[1].endsWith('/backend/scraper-support/runner.js')) throw new Error('incorrect runner argv');
    await (await fetch('https://careers.example.com/jobs')).text();
  `);
  assert.equal(execution.status, 0, execution.stderr);
  assert.equal(execution.writes['/output/transport.json'].complete, true);
  assert.equal(execution.writes['/output/transport.json'].requests, 1);
  assert.equal(execution.writes['/output/http.json'][0].response.bodyBase64, 'cHVibGljIGZpeHR1cmU=');
  assert.equal(execution.modes['/output/transport.json'] & 0o444, 0o444);
  assert.equal(execution.modes['/output/http.json'] & 0o444, 0o444);
});

test('replay entry delegates requests to the fixed external broker socket', () => {
  const execution = runMockEntry('replay', `
    try { await fetch('https://careers.example.com/unrecorded'); } catch {}
  `);
  assert.equal(execution.status, 0, execution.stderr);
  assert.equal(execution.brokerSocket, '/broker/replay.sock');
  assert.deepEqual(execution.brokerRequests, ['https://careers.example.com/unrecorded']);
  assert.equal(execution.writes['/output/http.json'], undefined);
});
