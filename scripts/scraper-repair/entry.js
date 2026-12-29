import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createRepairFetch } from '../lib/scraperRepairHttp.js';
import { createBrokerFetch } from '../lib/scraperRepairBroker.js';

const [mode, source] = process.argv.slice(2);
const OUTPUT = '/output';
const runner = '/backend/scraper-support/runner.js';
let transport;
let entryFailed = false;

// Synchronous exit handling also catches a runner that invokes process.exit().
process.on('exit', () => {
  let complete = false;
  let error = entryFailed ? 'Sandbox runner could not complete.' : null;
  try {
    if (!transport) throw new Error('HTTP transport was not initialized.');
    transport.assertComplete();
    complete = !entryFailed;
  } catch {
    error = 'HTTP transport did not complete.';
  }
  try {
    fs.mkdirSync(OUTPUT, { recursive: true });
    if (mode === 'record' && transport) fs.writeFileSync(`${OUTPUT}/http.json`, JSON.stringify(transport.packets), { mode: 0o644 });
    fs.writeFileSync(`${OUTPUT}/transport.json`, JSON.stringify({ complete, error, requests: transport?.packets.length || 0 }), { mode: 0o644 });
  } catch {
    complete = false;
  }
  if (!complete) process.exitCode = 1;
});

try {
  if (!['record', 'replay'].includes(mode) || !/^[a-z0-9][a-z0-9._-]{0,127}$/.test(source || '')) {
    throw new Error('Invalid sandbox invocation.');
  }
  // Public evidence must be readable by the host controller's different UID.
  process.umask(0o022);
  transport = mode === 'replay' ? createBrokerFetch({ socketPath: '/broker/replay.sock' }) : createRepairFetch({ mode });
  globalThis.fetch = transport.fetch;
  process.argv = [process.execPath, runner, '--dry-run'];
  await import(pathToFileURL(runner).href);
} catch {
  entryFailed = true;
  process.exitCode = 1;
}
