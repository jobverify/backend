import { createHash } from 'node:crypto'
import { classifyRepairResult } from './scraperRepairQueue.js'
import { getSourceDescription, hasSourceDescription } from '../../src/utils/jobSourceContent.js'
import { decodeHTML } from 'entities'

const diagnosticFiles = ['pipeline-scraper-summary.json', 'run-state.json']
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const shaPattern = /^[a-f0-9]{40}$/
export const validRepairSource = source => typeof source === 'string'
  && /^[a-z0-9][a-z0-9._-]{0,127}$/.test(source) && !source.includes('..') && !source.endsWith('.')

function validateIdentity(identity) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(identity.repository || '')
    || !/^[1-9]\d*$/.test(String(identity.runId || ''))
    || !/^[1-9]\d*$/.test(String(identity.runAttempt || ''))) throw new Error('Invalid run identity')
  if (!shaPattern.test(identity.sourceSha || '') || !shaPattern.test(identity.workflowSha || '')) throw new Error('Invalid source revision')
}

export function createRepairManifest({ repository, runId, runAttempt, sourceSha, workflowSha, files }) {
  const identity = { repository, runId: String(runId), runAttempt: String(runAttempt), sourceSha, workflowSha }
  validateIdentity(identity)
  const receipts = {}
  for (const name of diagnosticFiles) {
    const bytes = files?.[name]
    if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 16 * 1024 * 1024) throw new Error(`Missing or oversized diagnostic: ${name}`)
    receipts[name] = { bytes: bytes.length, sha256: digest(bytes) }
  }
  return { version: 1, ...identity, files: receipts }
}

export function verifyRepairManifest({ manifest, files, ...identity }) {
  validateIdentity(identity)
  if (manifest?.version !== 1 || !manifest.files
    || Object.keys(manifest.files).sort().join(',') !== diagnosticFiles.join(',')) throw new Error('Invalid manifest files')
  for (const field of ['repository', 'runId', 'runAttempt', 'sourceSha', 'workflowSha']) {
    if (String(manifest[field]) !== String(identity[field])) throw new Error(`Artifact identity or revision mismatch: ${field}`)
  }
  const expected = createRepairManifest({ ...identity, files })
  for (const name of diagnosticFiles) {
    if (expected.files[name].sha256 !== manifest.files[name]?.sha256
      || expected.files[name].bytes !== manifest.files[name]?.bytes) throw new Error(`Diagnostic digest mismatch: ${name}`)
  }
  return manifest.sourceSha
}

export function boundedRepairConfig(values = {}) {
  const config = {}
  for (const [key, fallback, min, max] of [
    ['maxGroups', 2, 1, 5], ['maxSourcesPerGroup', 2, 1, 3], ['maxDailyRuns', 2, 1, 4], ['cooldownHours', 72, 24, 168],
  ]) {
    const value = values[key] === undefined || values[key] === '' ? fallback : values[key]
    if (!/^\d+$/.test(String(value)) || Number(value) < min || Number(value) > max) throw new Error(`Invalid ${key}: expected ${min}..${max}`)
    config[key] = Number(value)
  }
  return config
}

const text = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const description = job => text(getSourceDescription(job))
const identityKey = job => text(job.jobId || job.requisitionId || job.applyUrl || job.link)
const stableJob = job => ({
  identity: identityKey(job), source: job.source, title: text(job.title), company: text(job.company),
  country: text(job.country), location: text(job.location), description: description(job),
  applyUrl: text(job.applyUrl || job.link),
  employerDate: job.postingDate || (job.postedAtProvenance !== 'observation' ? job.postedAt : null) || null,
  sourceListingComplete: job.sourceListingComplete, sourceDetailComplete: job.sourceDetailComplete,
  sourceScopeComplete: job.sourceScopeComplete, lifecycleCleanupAllowed: job.lifecycleCleanupAllowed,
})
export const sameRepairJobs = (left, right) => {
  if (!Array.isArray(left) || !Array.isArray(right)) return false
  const canonical = jobs => jobs.map(stableJob).sort((a, b) => a.identity.localeCompare(b.identity))
  return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right))
}

const evidenceText = value => decodeHTML(String(value)).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()

/** Cross-check returned job material against immutable recorded public bodies. */
export function assertRecordedJobEvidence(jobs, packets) {
  if (!Array.isArray(packets) || packets.length === 0 || !Array.isArray(jobs)) throw new Error('Missing recorded job evidence')
  const chunks = []
  for (const packet of packets) {
    chunks.push(String(packet.request?.url || ''))
    if (!packet.response?.bodyBase64) continue
    const body = Buffer.from(packet.response.bodyBase64, 'base64').toString('utf8')
    chunks.push(body)
    try {
      const pending = [JSON.parse(body)]
      let nodes = 0
      while (pending.length && ++nodes <= 100000) {
        const item = pending.pop()
        if (typeof item === 'string' || typeof item === 'number') chunks.push(String(item))
        else if (item && typeof item === 'object') pending.push(...Object.values(item))
      }
    } catch { /* HTML and JavaScript responses remain available as original text. */ }
  }
  const corpus = evidenceText(chunks.join('\n'))
  const words = new Set(corpus.match(/[\p{L}\p{N}]{3,}/gu) || [])
  for (const job of jobs) {
    const title = evidenceText(job.title)
    const target = job.applyUrl || job.link
    let url
    try { url = new URL(target) } catch { throw new Error('Job has no recorded application identity') }
    const pathObserved = url.protocol === 'mailto:' ? corpus.includes(url.pathname.toLowerCase())
      : corpus.includes(String(target).toLowerCase()) || (url.pathname.length > 1 && corpus.includes(url.pathname.toLowerCase()))
    const tokens = [...new Set(evidenceText(getSourceDescription(job)).match(/[\p{L}\p{N}]{3,}/gu) || [])]
    if (!title || !corpus.includes(title) || !pathObserved || tokens.length < 5
      || tokens.filter(word => words.has(word)).length / tokens.length < 0.95) throw new Error('Returned job is unsupported by recorded source material')
  }
}
const parserFailure = result => ['parser_or_contract_error', 'surface_drift_or_fail_closed'].includes(result?.failureKind)
  || /\b(?:ReferenceError|SyntaxError|TypeError)\b/.test(String(result?.error || ''))
const httpUrl = value => { try { return ['http:', 'https:', 'mailto:'].includes(new URL(value).protocol) } catch { return false } }

/** Independent policy: a larger count alone cannot establish inventory completeness. */
export function evaluateRepair({ source, baseline, candidate, baselineJobs = [], candidateJobs = [] }) {
  if (!validRepairSource(source) || !baseline || !candidate || !Array.isArray(baselineJobs) || !Array.isArray(candidateJobs)) throw new Error('Invalid repair evidence')
  if (!parserFailure(baseline) || parserFailure(candidate)
    || candidate.skipped === true || candidate.upstreamOutage === true || candidate.processingComplete === false
    || (candidate.failureKind && candidate.failureKind !== 'coverage_gap')
    || (candidate.error && candidate.failureKind !== 'coverage_gap')
    || (candidate.success !== true && candidate.failureKind !== 'coverage_gap')) throw new Error('Original defect was not resolved')
  if (candidateJobs.length === 0) throw new Error('An empty success is insufficient repair evidence')
  if (candidate.inventoryEvidence?.status === 'verified-empty') throw new Error('Nonempty jobs contradict verified-empty inventory')
  const byId = new Map()
  for (const job of candidateJobs) {
    const key = identityKey(job)
    if (!key || job.source !== source || !text(job.title) || !text(job.company)
      || !['india', 'in'].includes(text(job.country).toLowerCase()) || !text(job.location)
      || !httpUrl(job.applyUrl || job.link) || !hasSourceDescription(job) || description(job).length < 40) throw new Error('Incomplete or invalid candidate job')
    if (byId.has(key)) throw new Error('Candidate contains duplicate job identities')
    byId.set(key, job)
  }
  for (const original of baselineJobs) {
    const current = byId.get(identityKey(original))
    if (!current || !sameRepairJobs([current], [original])) throw new Error('A known job was removed or changed')
  }
  if (baseline.inventoryEvidence?.listingComplete === true && candidate.inventoryEvidence?.listingComplete !== true) throw new Error('Inventory coverage regressed')
  if (baseline.detailHealth?.complete === true && candidate.detailHealth?.complete !== true) throw new Error('Detail coverage regressed')
  const coverageComplete = classifyRepairResult(candidate) === 'healthy'
  if (!coverageComplete && candidate.inventoryEvidence?.lifecycleCleanupAllowed !== false) throw new Error('Incomplete inventory must explicitly forbid cleanup')
  return { status: coverageComplete ? 'improved-complete' : 'improved-partial', coverageComplete,
    beforeJobs: baselineJobs.length, afterJobs: candidateJobs.length,
    remainingFailureKind: candidate.failureKind || null }
}
