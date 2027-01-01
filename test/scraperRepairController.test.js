import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import JSZip from 'jszip';
import { main } from '../scripts/scraperRepair.js';
import { createRepairManifest } from '../scripts/lib/scraperRepairEvidence.js';
import { buildRepairQueue } from '../scripts/lib/scraperRepairQueue.js';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repositoryRoot, encoding: 'utf8', windowsHide: true }).trim();
const repository = 'example/backend';
const environmentKeys = ['GITHUB_EVENT_PATH', 'GITHUB_REPOSITORY', 'GITHUB_RUN_ID', 'GITHUB_RUN_ATTEMPT',
  'GITHUB_OUTPUT', 'GITHUB_STEP_SUMMARY', 'GH_TOKEN', 'REPAIR_MAX_GROUPS', 'REPAIR_MAX_SOURCES_PER_GROUP',
  'REPAIR_MAX_DAILY_RUNS', 'REPAIR_COOLDOWN_HOURS'];

async function controllerFixture(t, { corrupt = false, stale = false,
  sources = ['fordmotorpvtltd'], cooldown = false } = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scraper-repair-controller-'));
  const original = Object.fromEntries(environmentKeys.map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const key of environmentKeys) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const createdAt = new Date(Date.now() - 1000).toISOString();
  const run = { id: 123, run_attempt: 2, head_sha: sha, head_branch: 'main',
    head_repository: { full_name: repository }, path: '.github/workflows/scraper.yml',
    name: 'Scraper #52', display_title: 'Scraper #52',
    event: 'workflow_dispatch', status: 'completed', conclusion: 'success' };
  const event = { repository: { full_name: repository, default_branch: 'main' }, workflow_run: run };
  const checkpoint = { version: 1, status: 'complete', totalSources: sources.length, completedCount: sources.length,
    remainingCount: 0, inProgress: {}, completed: Object.fromEntries(sources.map((source) => [source, {
      completedAt: createdAt, result: { success: false, softFailure: true,
        failureKind: 'parser_or_contract_error', error: 'TypeError: native listing rows are not iterable' },
    }])) };
  const summary = { scanned: sources.length, taskOutcomes: { succeeded: 0, skipped: 0,
    softFailed: sources.length, hardFailed: 0 }, partialSuccessfulTasks: 0 };
  const files = { 'run-state.json': Buffer.from(JSON.stringify(checkpoint)),
    'pipeline-scraper-summary.json': Buffer.from(JSON.stringify(summary)) };
  const manifest = createRepairManifest({ repository, runId: '123', runAttempt: '2',
    sourceSha: sha, workflowSha: sha, files });
  const bundle = new JSZip();
  for (const [name, bytes] of Object.entries(files)) {
    bundle.file(name, corrupt && name === 'run-state.json' ? Buffer.concat([bytes, Buffer.from('\n')]) : bytes);
  }
  bundle.file('repair-manifest.json', JSON.stringify(manifest));
  const archive = await bundle.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const outputDirectory = path.join(directory, 'plan');
  const outputFile = path.join(directory, 'github-output.txt');
  const eventPath = path.join(directory, 'event.json');
  fs.writeFileSync(eventPath, JSON.stringify(event));
  Object.assign(process.env, { GITHUB_EVENT_PATH: eventPath, GITHUB_REPOSITORY: repository,
    GITHUB_RUN_ID: '999', GITHUB_RUN_ATTEMPT: '1', GITHUB_OUTPUT: outputFile,
    GITHUB_STEP_SUMMARY: path.join(directory, 'summary.md'), GH_TOKEN: 'dummy-controller-test-token',
    REPAIR_MAX_GROUPS: cooldown ? '1' : '2', REPAIR_MAX_SOURCES_PER_GROUP: '2',
    REPAIR_MAX_DAILY_RUNS: '2', REPAIR_COOLDOWN_HOURS: '72' });
  const queue = buildRepairQueue({ checkpoint, summary, maxGroups: cooldown ? 1 : 2,
    maxSourcesPerGroup: 2, now: createdAt });
  const blockedGroup = cooldown ? queue.groups[0] : null;
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    const url = new URL(String(input));
    const method = init.method || 'GET';
    requests.push({ url, method });
    assert.equal(url.origin, 'https://api.github.com', 'unexpected external request');
    assert.equal(method, 'GET', 'plan must never mutate GitHub');
    const prefix = `/repos/${repository}/`;
    assert.ok(url.pathname.startsWith(prefix));
    const route = url.pathname.slice(prefix.length);
    if (route === 'actions/workflows/scraper-auto-repair.yml/runs') {
      return Response.json({ total_count: 1, workflow_runs: [{ id: 999, created_at: createdAt }] });
    }
    if (route === 'actions/runs/123') return Response.json(run);
    if (route === 'actions/runs/123/artifacts') return Response.json({ total_count: 1,
      artifacts: [{ id: 45, name: 'scraper-run-123-2', expired: false, size_in_bytes: archive.length }] });
    if (route === 'actions/artifacts/45/zip') return new Response(archive, { status: 200,
      headers: { 'content-type': 'application/zip', 'content-length': String(archive.length) } });
    if (route === 'commits/main') return Response.json({ sha: stale ? '0'.repeat(40) : sha });
    if (route === 'pulls') return Response.json(cooldown && url.searchParams.get('state') === 'open'
      ? [{ state: 'open', updated_at: createdAt, body: `<!-- scraper-repair:${blockedGroup.id} -->` }] : []);
    throw new Error(`Unexpected controller API route: ${route}`);
  });
  const outputs = () => Object.fromEntries(fs.readFileSync(outputFile, 'utf8').trim().split(/\r?\n/)
    .map((line) => { const index = line.indexOf('='); return [line.slice(0, index), line.slice(index + 1)]; }));
  const readPlan = () => JSON.parse(fs.readFileSync(path.join(outputDirectory, 'plan.json'), 'utf8'));
  return { directory, outputDirectory, requests, outputs, readPlan, blockedGroup,
    run: () => main(['plan', '--output', outputDirectory]) };
}

test('plan verifies the artifact and creates repair work using only GitHub GET requests', async (t) => {
  const fixture = await controllerFixture(t);
  await fixture.run();
  const plan = fixture.readPlan();
  assert.equal(plan.sourceSha, sha);
  assert.equal(plan.context.sourceRunId, '123');
  assert.equal(plan.context.sourceRunAttempt, '2');
  assert.deepEqual(plan.groups.map((group) => group.sources), [['fordmotorpvtltd']]);
  const queue = JSON.parse(fs.readFileSync(path.join(fixture.outputDirectory, 'queue.json'), 'utf8'));
  assert.equal(queue.counts.repair, 1);
  assert.equal(fixture.outputs().has_work, 'true');
  assert.equal(fixture.outputs().source_sha, sha);
  assert.deepEqual(JSON.parse(fixture.outputs().matrix).include.map((row) => row.id), [plan.groups[0].id]);
  assert.ok(fixture.requests.every((request) => request.method === 'GET'));
  const history = fixture.requests.find(({ url }) => url.pathname.endsWith('/workflows/scraper-auto-repair.yml/runs')).url;
  assert.equal(history.searchParams.get('per_page'), '100');
  const created = history.searchParams.get('created');
  assert.match(created, /^>=\d{4}-\d\d-\d\dT/);
  assert.ok(Math.abs(Date.now() - Date.parse(created.slice(2)) - 24 * 60 * 60 * 1000) < 60000);
});

test('plan rejects diagnostic corruption against the unchanged manifest before planning or mutation', async (t) => {
  const fixture = await controllerFixture(t, { corrupt: true });
  await assert.rejects(fixture.run(), /digest/i);
  assert.equal(fs.existsSync(path.join(fixture.outputDirectory, 'plan.json')), false);
  assert.equal(fixture.outputs().has_work, 'false');
  assert.ok(fixture.requests.every((request) => request.method === 'GET'));
  assert.equal(fixture.requests.some(({ url }) => url.pathname.includes('/commits/')), false);
});

test('plan skips a source revision that is stale against the current default branch', async (t) => {
  const fixture = await controllerFixture(t, { stale: true });
  await fixture.run();
  assert.equal(fs.existsSync(path.join(fixture.outputDirectory, 'plan.json')), false);
  assert.equal(fixture.outputs().has_work, 'false');
  assert.equal(fixture.requests.some(({ url }) => url.pathname.endsWith('/pulls')), false);
  assert.ok(fixture.requests.every((request) => request.method === 'GET'));
});

test('a cooled down first group does not starve a later eligible deferred repair group', async (t) => {
  const fixture = await controllerFixture(t, { sources: ['accellor', 'fordmotorpvtltd'], cooldown: true });
  await fixture.run();
  const plan = fixture.readPlan();
  assert.deepEqual(plan.groups.map((group) => group.sources), [['fordmotorpvtltd']]);
  assert.ok(plan.held.includes(fixture.blockedGroup.id));
  assert.equal(fixture.outputs().has_work, 'true');
  assert.ok(fixture.requests.every((request) => request.method === 'GET'));
});
