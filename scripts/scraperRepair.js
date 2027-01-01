/** Trusted controller. Never execute this file from the AI-modified checkout. */
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRepairManifest, verifyRepairManifest, boundedRepairConfig, validRepairSource, evaluateRepair, sameRepairJobs, assertRecordedJobEvidence } from './lib/scraperRepairEvidence.js'
import { buildRepairQueue, classifyRepairResult } from './lib/scraperRepairQueue.js'
import { validateRepairDiff } from './lib/scraperRepairPatch.js'
import { createIsolatedRepairDiff } from './lib/scraperRepairExport.js'
import { githubRequest, repairRunContext, shouldScheduleRepairs, prBlocksRepair, publishRepairPullRequest } from './lib/scraperRepairGithub.js'
import { runRepairSandbox } from './lib/scraperRepairSandbox.js'
import { proposeRepair, readRepairModelContext } from './lib/scraperRepairModel.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const json = async (file, limit = 32 * 1024 * 1024) => {
  const info = await fs.lstat(file)
  if (!info.isFile() || info.size > limit) throw new Error('Missing, nonregular or oversized repair input')
  return JSON.parse(await fs.readFile(file, 'utf8'))
}
const writeJson = async (file, value) => { await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`) }
const git = (directory, args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', '-C', directory, ...args], {
  encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, windowsHide: true,
})
const output = async (key, value) => {
  if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, `${key}=${value}\n`)
}
const summary = async value => {
  console.log(value)
  if (process.env.GITHUB_STEP_SUMMARY) await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, `${value}\n`)
}
const request = (repository, route, options = {}) => githubRequest({ repository, token: process.env.GH_TOKEN, route, ...options })

function argumentsFor(argv) {
  const [command, ...rest] = argv
  const options = {}
  for (let index = 0; index < rest.length; index += 2) {
    if (!/^--[a-z-]+$/.test(rest[index]) || !rest[index + 1] || Object.hasOwn(options, rest[index].slice(2))) throw new Error('Invalid repair controller arguments')
    options[rest[index].slice(2)] = rest[index + 1]
  }
  return { command, options }
}

async function assertCredentialFree(directory) {
  // CI supplies clean checkouts; refuse accidentally using this command with local secrets.
  for (const name of ['.env', '.env.cloud', '.env.local', '.npmrc', '.secrets', '.aws', '.dev.vars']) {
    if (await fs.lstat(path.join(directory, name)).then(() => true, () => false)) throw new Error(`Repair checkout contains a credential file: ${name}`)
  }
}

async function readFiles(directory) {
  return Object.fromEntries(await Promise.all(['run-state.json', 'pipeline-scraper-summary.json'].map(async name => [name, await fs.readFile(path.join(directory, name))])))
}

async function manifestCommand(options) {
  const directory = path.resolve(options.directory || '.cache/scraper-actions')
  const manifest = createRepairManifest({ repository: process.env.GITHUB_REPOSITORY,
    runId: process.env.GITHUB_RUN_ID, runAttempt: process.env.GITHUB_RUN_ATTEMPT,
    sourceSha: git(process.cwd(), ['rev-parse', 'HEAD']).trim(), workflowSha: process.env.GITHUB_SHA,
    files: await readFiles(directory) })
  await writeJson(path.join(directory, 'repair-manifest.json'), manifest)
}

async function responseBytes(response, maximum) {
  if (!response.ok) throw new Error(`Artifact download failed: HTTP ${response.status}`)
  if (Number(response.headers.get('content-length') || 0) > maximum) throw new Error('Artifact exceeds download limit')
  const chunks = []
  let total = 0
  for await (const chunk of response.body) {
    total += chunk.length
    if (total > maximum) { await response.body.cancel().catch(() => {}); throw new Error('Artifact exceeds download limit') }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function downloadDiagnostics(context, artifactId, destination) {
  const url = `https://api.github.com/repos/${context.repository}/actions/artifacts/${artifactId}/zip`
  const response = await fetch(url, { redirect: 'manual', headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(60000) })
  let archiveResponse = response
  if (response.status === 302) {
    const location = new URL(response.headers.get('location'))
    if (location.protocol !== 'https:' || location.username || location.password
      || !['.blob.core.windows.net', '.githubusercontent.com'].some(suffix => location.hostname.endsWith(suffix))) throw new Error('Unexpected artifact download host')
    archiveResponse = await fetch(location, { redirect: 'error', signal: AbortSignal.timeout(60000) })
  }
  await fs.mkdir(destination, { recursive: true })
  const archive = path.join(destination, 'diagnostics.zip')
  await fs.writeFile(archive, await responseBytes(archiveResponse, 32 * 1024 * 1024))
  const diagnostics = path.join(destination, 'diagnostics')
  execFileSync(process.platform === 'win32' ? 'python' : 'python3', [path.join(root, 'scripts/scraper-repair/read_artifact.py'), archive, diagnostics], { timeout: 30000, windowsHide: true, stdio: 'inherit' })
  return diagnostics
}

async function planCommand(options) {
  const directory = path.resolve(options.output || '.cache/scraper-repair-plan')
  const event = await json(process.env.GITHUB_EVENT_PATH, 1024 * 1024)
  const context = repairRunContext(event)
  if (process.env.GITHUB_REPOSITORY !== context.repository) throw new Error('Repository identity mismatch')
  const config = boundedRepairConfig({ maxGroups: process.env.REPAIR_MAX_GROUPS,
    maxSourcesPerGroup: process.env.REPAIR_MAX_SOURCES_PER_GROUP, maxDailyRuns: process.env.REPAIR_MAX_DAILY_RUNS,
    cooldownHours: process.env.REPAIR_COOLDOWN_HOURS })
  await output('has_work', 'false')
  const now = new Date().toISOString()
  const since = new Date(Date.parse(now) - 24 * 60 * 60 * 1000).toISOString()
  const runs = await request(context.repository, `actions/workflows/scraper-auto-repair.yml/runs?per_page=100&created=${encodeURIComponent(`>=${since}`)}`)
  if (!shouldScheduleRepairs({ runs, currentRunId: process.env.GITHUB_RUN_ID, maxDailyRuns: config.maxDailyRuns, now })) {
    await summary('Scraper repair skipped: daily batch budget reached or run history could not be verified.')
    return
  }
  const currentRun = await request(context.repository, `actions/runs/${context.sourceRunId}`)
  const verified = repairRunContext({ repository: event.repository, workflow_run: currentRun })
  if (JSON.stringify(context) !== JSON.stringify(verified)) throw new Error('Source run changed before artifact collection')
  const artifacts = await request(context.repository, `actions/runs/${context.sourceRunId}/artifacts?per_page=100`)
  if (!Array.isArray(artifacts.artifacts) || artifacts.total_count > 100) throw new Error('Invalid artifact listing')
  const matching = artifacts.artifacts.filter(item => item.name === `scraper-run-${context.sourceRunId}-${context.sourceRunAttempt}` && item.expired === false)
  if (matching.length !== 1 || !Number.isSafeInteger(matching[0].id) || matching[0].size_in_bytes > 32 * 1024 * 1024) throw new Error('Missing or oversized source-run artifact')
  const diagnostics = await downloadDiagnostics(context, matching[0].id, directory)
  const manifest = await json(path.join(diagnostics, 'repair-manifest.json'), 16384)
  const sourceSha = verifyRepairManifest({ manifest, repository: context.repository, runId: context.sourceRunId,
    runAttempt: context.sourceRunAttempt, sourceSha: manifest.sourceSha, workflowSha: context.workflowSha, files: await readFiles(diagnostics) })
  const latest = await request(context.repository, `commits/${encodeURIComponent(context.defaultBranch)}`)
  if (latest.sha !== sourceSha || git(root, ['rev-parse', 'HEAD']).trim() !== sourceSha) {
    await summary('Scraper repair skipped: the scraper revision is stale. A fresh scraper run is required.')
    return
  }
  const checkpoint = await json(path.join(diagnostics, 'run-state.json'))
  const runSummary = await json(path.join(diagnostics, 'pipeline-scraper-summary.json'))
  const queue = buildRepairQueue({ checkpoint, summary: runSummary, ...config, now })
  const pulls = await recentRepairPulls(context.repository, config.cooldownHours, now)
  const selected = []
  const held = []
  const allGroups = [...queue.groups, ...queue.deferred]
  for (const group of allGroups) {
    const eligible = await Promise.all(group.sources.map(async source => validRepairSource(source)
      && await fs.lstat(path.join(root, 'scraper', source, 'script.js')).then(info => info.isFile() && !info.isSymbolicLink(), () => false)))
    if (eligible.some(value => !value) || prBlocksRepair({ pulls, groupId: group.id, cooldownHours: config.cooldownHours, now })) held.push(group.id)
    else if (selected.length < config.maxGroups) selected.push(group)
  }
  queue.groups = selected
  queue.deferred = allGroups.filter(group => !selected.some(chosen => chosen.id === group.id))
  queue.deferredGroups = queue.deferred.length
  const plan = { version: 1, context, config, sourceSha, createdAt: now, groups: selected,
    sourceRunUrl: `https://github.com/${context.repository}/actions/runs/${context.sourceRunId}`, held }
  await writeJson(path.join(directory, 'plan.json'), plan)
  await writeJson(path.join(directory, 'queue.json'), queue)
  await summary(`Scraper repair triage: ${queue.counts.repair} code defects, ${queue.counts.retry} temporary failures, ${queue.counts.investigate} investigation holds. Selected ${selected.length} groups; ${held.length} duplicate/unsupported groups held. No production retries or writes were performed.`)
  await output('source_sha', sourceSha)
  await output('matrix', JSON.stringify({ include: selected.map(group => ({ id: group.id })) }))
  await output('has_work', String(selected.length > 0))
}

async function loadTask(options, phase) {
  const plan = await json(path.join(path.resolve(options.plan), 'plan.json'))
  if (plan.version !== 1 || !/^[a-f0-9]{16}$/.test(options.group || '')) throw new Error('Invalid repair task')
  const group = plan.groups.find(item => item.id === options.group)
  if (!group || !group.sources.length || group.sources.length > 3 || !group.sources.every(validRepairSource)) throw new Error('Invalid selected sources')
  const repoRoot = path.resolve(options.repo)
  if (phase === 'export') {
    if (git(root, ['rev-parse', 'HEAD']).trim() !== plan.sourceSha) throw new Error('Trusted exporter revision mismatch')
  } else if (git(repoRoot, ['rev-parse', 'HEAD']).trim() !== plan.sourceSha) throw new Error('Repair checkout revision mismatch')
  await assertCredentialFree(repoRoot)
  if (phase === 'prepare' && git(repoRoot, ['status', '--porcelain']).trim()) throw new Error('Repair baseline must be a clean checkout')
  return { plan, group, repoRoot }
}

async function prepareCommand(options) {
  const { plan, group, repoRoot } = await loadTask(options, 'prepare')
  const directory = path.resolve(options.output)
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'scraper-repair-baseline-'))
  const baselines = []
  for (const source of group.sources) {
    const evidenceDirectory = path.join(directory, source)
    const record = path.join(work, source, 'record')
    await fs.mkdir(evidenceDirectory, { recursive: true })
    const recorded = await runRepairSandbox({ repoRoot, harnessRoot: root, evidenceDirectory, outputDirectory: record, source, mode: 'record' })
    const baseline = { result: recorded.result, jobs: recorded.jobs }
    if (classifyRepairResult(baseline.result) !== 'repair') throw new Error(`${source}: current baseline no longer reproduces a repairable defect`)
    await fs.copyFile(path.join(record, 'http.json'), path.join(evidenceDirectory, 'http.json'))
    const replay = path.join(work, source, 'replay')
    const reproduced = await runRepairSandbox({ repoRoot, harnessRoot: root, evidenceDirectory, outputDirectory: replay, source, mode: 'replay' })
    if (reproduced.result.failureKind !== baseline.result.failureKind
      || classifyRepairResult(reproduced.result) !== 'repair'
      || !sameRepairJobs(reproduced.jobs, baseline.jobs)) throw new Error(`${source}: baseline is not reproducible offline`)
    baselines.push({ source, ...baseline })
  }
  await writeJson(path.join(directory, 'task.json'), { version: 1, plan, group, baselines })
  await summary(`Prepared frozen HTTP evidence and verified offline reproduction for ${group.sources.join(', ')}.`)
}

async function generateCommand(options) {
  const { plan, group, repoRoot } = await loadTask(options, 'prepare')
  const model = process.env.REPAIR_MODEL
  if (!model) throw new Error('REPAIR_MODEL must name the downloaded Ollama model')
  const evidenceDirectory = path.resolve(options.evidence)
  const task = await json(path.join(evidenceDirectory, 'task.json'))
  if (task.version !== 1 || task.plan.sourceSha !== plan.sourceSha || task.group.id !== group.id
    || JSON.stringify(task.group.sources) !== JSON.stringify(group.sources)) throw new Error('Evidence task mismatch')

  const instructions = await fs.readFile(path.join(root, 'scripts/scraper-repair/prompt.md'), 'utf8')
  const files = []
  for (const source of group.sources) {
    const baseline = task.baselines.find(item => item.source === source)
    if (!baseline || classifyRepairResult(baseline.result) !== 'repair') throw new Error('Missing repairable frozen baseline')
    const records = await json(path.join(evidenceDirectory, source, 'http.json'))
    const trackedFiles = git(repoRoot, ['ls-files', '-z', '--', `scraper/${source}/`]).split('\0').filter(Boolean)
    const context = await readRepairModelContext(repoRoot, source, trackedFiles)
    const proposal = await proposeRepair({ model, instructions, source, result: baseline.result, records, ...context })
    if (!proposal) {
      await output('has_patch', 'false')
      await summary(`The local model produced no usable repair for ${source}.`)
      return
    }
    files.push(...proposal.files.map(([file, content]) => ({ file, content })), {
      file: `scraper/${source}/repair-${group.id}-${plan.sourceSha.slice(0, 8)}.test.js`, content: proposal.test, isNew: true,
    })
  }

  // Candidates are edited only after every source has a usable proposal. No output is executed here.
  for (const { file, content, isNew } of files) {
    const absolute = path.join(repoRoot, file)
    if (isNew && await fs.realpath(path.dirname(absolute)) !== path.dirname(absolute)) throw new Error('Unsafe regression test path')
    await fs.writeFile(absolute, content, { flag: isNew ? 'wx' : 'w' })
  }
  await output('has_patch', 'true')
}

async function patchFiles(repoRoot, diff, sources) {
  const validation = validateRepairDiff({ diff, sources })
  const files = []
  for (const file of validation.files) {
    const absolute = path.join(repoRoot, ...file.split('/'))
    const canonical = await fs.realpath(absolute)
    if (!canonical.startsWith(`${await fs.realpath(repoRoot)}${path.sep}`)) throw new Error('Patch path escapes repository')
    const info = await fs.lstat(absolute)
    if (!info.isFile() || info.isSymbolicLink() || info.size > 1024 * 1024) throw new Error('Unsupported candidate file')
    const bytes = await fs.readFile(absolute)
    const content = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    if (content.includes('\0')) throw new Error('Candidate file contains NUL')
    files.push({ path: file, content })
  }
  return { validation, files }
}

async function exportCommand(options) {
  const { plan, group, repoRoot } = await loadTask(options, 'export')
  const diff = await createIsolatedRepairDiff({ baselineRoot: root, candidateRoot: repoRoot, sources: group.sources })
  await patchFiles(repoRoot, diff, group.sources)
  await fs.mkdir(path.resolve(options.output), { recursive: true })
  await fs.writeFile(path.join(options.output, 'repair.patch'), diff)
  await writeJson(path.join(options.output, 'identity.json'), { sourceSha: plan.sourceSha, groupId: group.id })
}

async function validateCommand(options) {
  const { plan, group, repoRoot } = await loadTask(options, 'prepare')
  const task = await json(path.join(path.resolve(options.evidence), 'task.json'))
  if (task.plan.sourceSha !== plan.sourceSha || task.group.id !== group.id) throw new Error('Evidence task mismatch')
  const diff = await fs.readFile(path.join(options.patch, 'repair.patch'), 'utf8')
  validateRepairDiff({ diff, sources: group.sources })
  git(repoRoot, ['apply', '--check', '--', path.resolve(options.patch, 'repair.patch')])
  git(repoRoot, ['apply', '--index', '--', path.resolve(options.patch, 'repair.patch')])
  const { validation, files } = await patchFiles(repoRoot, diff, group.sources)
  const reports = []
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'scraper-repair-validation-'))
  // Existing tests and test runner are from the trusted revision and immutable under the diff policy.
  await runRepairSandbox({ repoRoot, harnessRoot: root, evidenceDirectory: path.resolve(options.evidence),
    outputDirectory: path.join(work, 'tests'), source: group.sources[0], mode: 'test', mongoDirectory: path.resolve(options.mongo) })
  for (const source of group.sources) {
    const destination = path.join(work, source)
    const candidate = await runRepairSandbox({ repoRoot, harnessRoot: root, evidenceDirectory: path.resolve(options.evidence, source), outputDirectory: destination, source, mode: 'replay' })
    const baseline = task.baselines.find(item => item.source === source)
    if (!baseline) throw new Error('Missing frozen source baseline')
    assertRecordedJobEvidence(candidate.jobs, await json(path.resolve(options.evidence, source, 'http.json')))
    reports.push({ source, ...evaluateRepair({ source, baseline: baseline.result, candidate: candidate.result,
      baselineJobs: baseline.jobs, candidateJobs: candidate.jobs }) })
  }
  await writeJson(path.join(options.output, 'validated.json'), { version: 1, sourceSha: plan.sourceSha,
    group, reports, validation, files, sourceRunUrl: plan.sourceRunUrl })
  await summary(`Independently validated ${group.sources.join(', ')}: existing scraper suite and frozen HTTP dry runs passed. Coverage status is recorded separately in the PR.`)
}

async function publishCommand(options) {
  const plan = await json(path.join(options.plan, 'plan.json'))
  const result = await json(path.join(options.validated, 'validated.json'), 2 * 1024 * 1024)
  const group = plan.groups.find(item => item.id === options.group)
  if (!group || result.version !== 1 || result.sourceSha !== plan.sourceSha || result.group.id !== group.id
    || JSON.stringify(result.group.sources) !== JSON.stringify(group.sources)
    || !Array.isArray(result.reports) || result.reports.length !== group.sources.length
    || result.reports.some(item => !['improved-complete', 'improved-partial'].includes(item.status))) throw new Error('Invalid validated repair package')
  const repo = plan.context.repository
  const pulls = await recentRepairPulls(repo, plan.config.cooldownHours, new Date().toISOString())
  if (prBlocksRepair({ pulls, groupId: group.id, cooldownHours: plan.config.cooldownHours, now: new Date().toISOString() })) {
    await summary('Scraper repair publication skipped: an existing PR or cooldown covers this failure.')
    return
  }
  const pr = await publishRepairPullRequest({ request: (route, extra) => request(repo, route, extra), repository: repo,
    sourceSha: plan.sourceSha, defaultBranch: plan.context.defaultBranch, group,
    files: result.files, report: { sources: result.reports, patch: result.validation, sourceSha: plan.sourceSha }, runUrl: plan.sourceRunUrl,
    publicationId: `${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}` })
  await summary(`Opened validated scraper repair PR: ${pr.url}`)
}

async function recentRepairPulls(repository, cooldownHours, now) {
  const open = await request(repository, 'pulls?state=open&sort=updated&direction=desc&per_page=100')
  const closed = await request(repository, 'pulls?state=closed&sort=updated&direction=desc&per_page=100')
  const cutoff = Date.parse(now) - cooldownHours * 60 * 60 * 1000
  if (!Array.isArray(open) || !Array.isArray(closed) || open.length >= 100
    || (closed.length >= 100 && !(Date.parse(closed.at(-1)?.updated_at) < cutoff))) return null
  const all = [...open, ...closed]
  if (all.some(row => !Number.isFinite(Date.parse(row?.updated_at)) || (row.body != null && typeof row.body !== 'string'))) return null
  // All open PRs were inspected; older closed PRs cannot be within the cooldown.
  return all.filter(row => (row.body || '').includes('<!-- scraper-repair:')
    && (row.state === 'open' || Date.parse(row.updated_at) >= cutoff))
}

export async function main(argv = process.argv.slice(2)) {
  const { command, options } = argumentsFor(argv)
  const commands = { manifest: manifestCommand, plan: planCommand, prepare: prepareCommand, generate: generateCommand,
    export: exportCommand, validate: validateCommand, publish: publishCommand }
  if (!Object.hasOwn(commands, command)) throw new Error('Unknown scraper repair command')
  await commands[command](options)
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => { console.error(`Scraper repair stopped: ${error.message}`); process.exitCode = 1 })
}
