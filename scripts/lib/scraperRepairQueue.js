import { createHash } from 'node:crypto'

const MAX_TEXT_LENGTH = 2000
const RETRY_KINDS = new Set([
  'blocked_or_access_denied', 'network_or_timeout', 'upstream_unavailable',
  'upstream_response_pending', 'public_access_denied',
])
const REPAIR_KINDS = new Set(['parser_or_contract_error', 'surface_drift_or_fail_closed'])
const UNVERIFIED_ZERO = new Set([
  'coverage-gap', 'blocked-zero', 'unverified-zero', 'discovery-only',
  'unverified', 'unverified-empty',
])
const OUTCOMES = ['succeeded', 'skipped', 'softFailed', 'hardFailed']
const SOURCE_ID = /^[a-z0-9][a-z0-9._-]{0,127}$/
const compareText = (left, right) => left < right ? -1 : left > right ? 1 : 0
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const isCount = value => Number.isSafeInteger(value) && value >= 0

// Diagnostics originate outside this process. Keep their size and display
// controls bounded before putting them in queue artifacts or repair prompts.
const boundedText = value => typeof value === 'string'
  ? value.slice(0, MAX_TEXT_LENGTH).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, ' ').trim()
  : ''

const errorText = error => {
  if (typeof error === 'string') return boundedText(error)
  if (!isRecord(error)) return ''
  const message = boundedText(error.message)
  const name = boundedText(error.name)
  return boundedText(name && message ? `${name}: ${message}` : message || name)
}

const kindFor = result => boundedText(result?.failureKind).toLowerCase()
const hasJavaScriptException = result => /(?:^|\s)(?:ReferenceError|SyntaxError|TypeError):\s*\S/.test(errorText(result?.error))

const validTimestamp = value => (typeof value === 'string' || value instanceof Date)
  && Number.isFinite(new Date(value).getTime())

const validHttpUrl = value => {
  if (typeof value !== 'string' || value.length > MAX_TEXT_LENGTH) return false
  try { return ['https:', 'http:'].includes(new URL(value).protocol) } catch { return false }
}

const completeInventory = evidence => {
  if (!isRecord(evidence) || evidence.firstParty !== true || evidence.listingComplete !== true
    || evidence.lifecycleCleanupAllowed === false
    || !['complete-inventory', 'verified-empty'].includes(evidence.status)
    || !validHttpUrl(evidence.surface) || !isCount(evidence.pagesFetched) || evidence.pagesFetched < 1
    || !validTimestamp(evidence.verifiedAt)) return false
  if (evidence.reportedTotal != null && !isCount(evidence.reportedTotal)) return false
  if (evidence.indiaFacetCount != null && !isCount(evidence.indiaFacetCount)) return false
  return evidence.status !== 'verified-empty'
    || ((evidence.reportedTotal == null || evidence.reportedTotal === 0)
      && (evidence.indiaFacetCount == null || evidence.indiaFacetCount === 0))
}

const completeExtraction = result => {
  const eligibilityOnlyHold = result.staleCheckReasonCode === 'no-eligible-jobs'
    && (result.eligibleJobs ?? result.eligibleJobsFound) === 0 && result.detailHealth?.complete === true
  if (result.success !== true || result.partial === true || result.skipped === true
    || result.softFailure === true || result.upstreamOutage === true || result.processingComplete === false
    || kindFor(result) || errorText(result.error) || result.filteredEmptyDescription > 0
    || (result.staleCheckSkipped === true && !eligibilityOnlyHold)
    || UNVERIFIED_ZERO.has(result.zeroJobEvidence) || result.detailHealth?.complete !== true
    || result.detailHealth.incompleteJobs > 0 || result.detailHealth.missingDescriptions > 0
    || !completeInventory(result.inventoryEvidence)) return false
  if (result.completedAt != null) {
    if (!validTimestamp(result.completedAt)) return false
    const age = +new Date(result.completedAt) - +new Date(result.inventoryEvidence.verifiedAt)
    if (age < 0 || age > 48 * 60 * 60 * 1000) return false
  }
  return true
}

/** Classify observed behavior without fetching source data or reading a clock. */
export const classifyRepairResult = result => {
  if (!isRecord(result)) return 'investigate'
  const failureKind = kindFor(result)
  if (RETRY_KINDS.has(failureKind)) return 'retry'
  if (REPAIR_KINDS.has(failureKind)) return 'repair'
  // An uncertain scope needs original source evidence before an automatic code
  // change. A JavaScript-looking snippet cannot override an explicit hold.
  if (/coverage|inventory|location|employer|scope|identity|configuration/.test(failureKind)) return 'investigate'
  if (hasJavaScriptException(result)) return 'repair'
  return completeExtraction(result) ? 'healthy' : 'investigate'
}

const sourceOutcome = result => {
  if (result.skipped === true) return 'skipped'
  if (['coverage-gap', 'blocked-zero', 'unverified-zero'].includes(result.zeroJobEvidence)) return 'softFailed'
  if (result.success === true) return 'succeeded'
  return result.softFailure === true ? 'softFailed' : 'hardFailed'
}

const validateInputs = (checkpoint, summary) => {
  if (!isRecord(checkpoint) || !isRecord(checkpoint.completed)) throw new TypeError('Repair queue requires checkpoint.completed records.')
  if (checkpoint.version != null && checkpoint.version !== 1) throw new TypeError('Unsupported repair queue checkpoint version.')
  if ((checkpoint.status !== undefined && checkpoint.status !== 'complete')
    || (checkpoint.remainingCount !== undefined && checkpoint.remainingCount !== 0)
    || (checkpoint.inProgress !== undefined && (!isRecord(checkpoint.inProgress) || Object.keys(checkpoint.inProgress).length))
    || (checkpoint.persistencePending !== undefined && checkpoint.persistencePending !== false && checkpoint.persistencePending !== 0)
    || checkpoint.interruptedBy != null) throw new TypeError('Repair queue requires a complete checkpoint with no pending source scope.')
  if (!isRecord(summary) || !isRecord(summary.taskOutcomes)
    || OUTCOMES.some(outcome => !isCount(summary.taskOutcomes[outcome]))
    || !isCount(summary.partialSuccessfulTasks)
    || summary.partialSuccessfulTasks > summary.taskOutcomes.succeeded) {
    throw new TypeError('Repair queue requires valid summary taskOutcomes and partialSuccessfulTasks.')
  }
  if ((summary.interrupted !== undefined && summary.interrupted !== false)
    || (summary.pendingEstimate !== undefined && summary.pendingEstimate !== 0)
    || (summary.persistencePending !== undefined && summary.persistencePending !== false && summary.persistencePending !== 0)) {
    throw new TypeError('Repair queue summary contains interrupted or pending work.')
  }
  const observedOutcomes = { succeeded: 0, skipped: 0, softFailed: 0, hardFailed: 0 }
  const rows = Object.entries(checkpoint.completed).sort(([left], [right]) => compareText(left, right)).map(([source, entry]) => {
    if (!SOURCE_ID.test(source) || source.includes('..')) throw new TypeError('Repair queue contains an unsafe source ID.')
    if (!isRecord(entry) || !isRecord(entry.result)) throw new TypeError(`Repair queue source ${source} has an invalid checkpoint result.`)
    observedOutcomes[sourceOutcome(entry.result)]++
    return { source, result: entry.result }
  })
  if (OUTCOMES.some(outcome => observedOutcomes[outcome] !== summary.taskOutcomes[outcome])) {
    throw new TypeError('Repair queue checkpoint and summary task outcomes do not match.')
  }
  if ((checkpoint.totalSources !== undefined && checkpoint.totalSources !== rows.length)
    || (checkpoint.completedCount !== undefined && checkpoint.completedCount !== rows.length)
    || (summary.scanned !== undefined && summary.scanned !== rows.length)) throw new TypeError('Repair queue source counts do not cover the complete checkpoint.')
  if (checkpoint.catalogSources !== undefined) {
    const catalog = checkpoint.catalogSources
    const completedSources = new Set(rows.map(row => row.source))
    if (!Array.isArray(catalog) || catalog.length !== rows.length || new Set(catalog).size !== catalog.length
      || catalog.some(source => typeof source !== 'string' || !completedSources.has(source))) throw new TypeError('Repair queue checkpoint catalog has missing or inconsistent sources.')
  }
  return rows
}

const clampLimit = (value, fallback, minimum) => {
  const numeric = Number(value)
  return Number.isNaN(numeric) ? fallback : Math.max(minimum, Math.min(5, Math.floor(numeric)))
}

const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const fingerprintFor = (error, failureKind, sourcePattern) => {
  let fingerprint = (error || failureKind).toLowerCase()
    .replace(/https?:\/\/[^\s"'<>]+/g, '<url>')
  if (sourcePattern) fingerprint = fingerprint.replace(sourcePattern, '$1<source>')
  return boundedText(fingerprint.replace(/0x[0-9a-f]+|\d+/g, '#').replace(/\s+/g, ' '))
}

const failureEntry = (source, result, action) => ({
  source,
  failureKind: kindFor(result) || (action === 'repair' ? 'parser_or_contract_error'
    : result.success === true ? 'partial_success' : 'unknown_failure'),
  error: errorText(result.error) || boundedText(result.inventoryEvidence?.reason)
    || (result.success === true ? 'Complete inventory and extraction could not be verified.' : 'Source failure requires investigation.'),
})

/**
 * Build bounded, deterministic repair work from a finished run's own evidence.
 * Counts include deferred repairs; every omitted source remains in a deferred
 * work chunk. An aggregate partial count never identifies a healthy source.
 */
export const buildRepairQueue = ({ checkpoint, summary, sourceCatalog = {}, maxGroups = 2, maxSourcesPerGroup = 3, now } = {}) => {
  const rows = validateInputs(checkpoint, summary)
  if (!isRecord(sourceCatalog)) throw new TypeError('Repair queue sourceCatalog must be an object.')
  if (now != null && !validTimestamp(now)) throw new TypeError('Repair queue now must be a valid timestamp.')
  const candidates = rows.map(row => ({ ...row, action: classifyRepairResult(row.result) }))
  const partialCount = candidates.filter(row => sourceOutcome(row.result) === 'succeeded' && row.action !== 'healthy').length
  if (summary.partialSuccessfulTasks > partialCount) {
    // Summary counts cannot safely locate the remaining partial successes.
    // Preserve them as investigations instead of arbitrarily blessing a row.
    for (const candidate of candidates) if (candidate.action === 'healthy') candidate.action = 'investigate'
  }
  const counts = { repair: 0, retry: 0, investigate: 0, healthy: 0, partial: 0 }
  const retry = [], investigate = [], grouped = new Map()
  const sources = rows.map(row => row.source).sort((left, right) => right.length - left.length || compareText(left, right))
  const sourcePattern = sources.length ? new RegExp(`(^|[^a-z0-9_-])(?:${sources.map(escapeRegExp).join('|')})(?=$|[^a-z0-9_-])`, 'g') : null
  for (const { source, result, action } of candidates) {
    counts[action]++
    if (sourceOutcome(result) === 'succeeded' && action !== 'healthy') counts.partial++
    if (action === 'healthy') continue
    const failure = failureEntry(source, result, action)
    if (action === 'retry') retry.push(failure)
    else if (action === 'investigate') investigate.push(failure)
    else {
      const family = boundedText(sourceCatalog[source]?.family) || source
      const fingerprint = fingerprintFor(failure.error, failure.failureKind, sourcePattern)
      const key = JSON.stringify([family, fingerprint])
      if (!grouped.has(key)) grouped.set(key, { family, fingerprint, failures: [] })
      grouped.get(key).failures.push(failure)
    }
  }
  const groupLimit = clampLimit(maxGroups, 2, 0)
  const sourceLimit = clampLimit(maxSourcesPerGroup, 3, 1)
  const groups = [], deferred = []
  let totalGroups = 0
  const ordered = [...grouped.values()].sort((left, right) => compareText(left.family, right.family) || compareText(left.fingerprint, right.fingerprint))
  for (const group of ordered) {
    for (let offset = 0; offset < group.failures.length; offset += sourceLimit) {
      totalGroups++
      const failures = group.failures.slice(offset, offset + sourceLimit)
      const batchSources = failures.map(failure => failure.source)
      const failureKinds = [...new Set(failures.map(failure => failure.failureKind))]
      const destination = groups.length < groupLimit ? groups : deferred
      destination.push({
        id: createHash('sha256').update(JSON.stringify([group.family, group.fingerprint, batchSources])).digest('hex').slice(0, 16),
        family: group.family,
        failureKind: failureKinds.length === 1 ? failureKinds[0] : 'multiple',
        fingerprint: group.fingerprint,
        sources: batchSources,
        failures,
      })
    }
  }
  return { version: 1, generatedAt: now == null ? null : new Date(now).toISOString(), counts, groups, deferred, deferredGroups: totalGroups - groups.length, retry, investigate }
}
