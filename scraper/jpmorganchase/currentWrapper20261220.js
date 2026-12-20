import { createChaseIndiaScraper } from '../chaseindia/script.js'
import { beginCurrentDeadline, captureEntryOptions } from '../chaseindia/currentRead20261220.js'
import { mapJobsWithInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence, readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { JPMORGAN_CHASE_CATALOG } from './catalog.js'

const SOURCE = JPMORGAN_CHASE_CATALOG.source
const keys = ['sourceTimeoutMs', 'requestTimeoutMs', 'requestIntervalMs', 'fetchText', 'fetchPage', 'fetchImpl', 'fetchJson',
  'fetchBrowserText', 'fetchBrowserJson', 'fetchProtocolTolerantText', 'probeUrl', 'now', 'maxPages', 'maxJobs', 'detailConcurrency']

// Merge only the supported option names, lazily. A caller abort or expired
// source budget must win before a fallback getter is evaluated.
export function captureWrapperOptions(factoryOptions, runOptions) {
  const started = performance.now(), entry = beginCurrentDeadline(), direct = runOptions === undefined || runOptions === factoryOptions
  let caller, sourceMs = 600000
  const check = () => {
    caller?.throwIfAborted()
    if (performance.now() - started >= sourceMs) throw new DOMException('JPMorgan Chase source deadline exceeded', 'TimeoutError')
  }
  const merged = Object.create(null)
  Object.defineProperty(merged, 'signal', { get() {
    const override = direct ? factoryOptions.signal : runOptions.signal
    override?.throwIfAborted()
    caller = override === undefined && !direct ? factoryOptions.signal : override
    check(); return caller
  } })
  for (const key of keys) Object.defineProperty(merged, key, { get() {
    check()
    let value = direct ? factoryOptions[key] : runOptions[key]
    check()
    if (value === undefined && !direct) { value = factoryOptions[key]; check() }
    if (key === 'sourceTimeoutMs') { sourceMs = value ?? 600000; check() }
    return value
  } })
  return { entry, captured: captureEntryOptions(merged, entry) }
}

const retagAudit = audit => ({ ...audit, source: SOURCE, delegatedSource: 'chaseindia' })

export async function runCurrentWrapper(captured, entry, decorate) {
  let observedTime = false, scrapedAt
  const now = () => {
    captured.signal?.throwIfAborted()
    if (!observedTime) {
      scrapedAt = typeof captured.now === 'function' ? captured.now() : new Date().toISOString()
      captured.signal?.throwIfAborted(); observedTime = true
    }
    return scrapedAt
  }
  try {
    const jobs = await createChaseIndiaScraper({ ...captured, now }).run(entry)
    captured.signal?.throwIfAborted()
    const mapped = mapJobsWithInventoryEvidence(jobs, job => decorate(job, job.scrapedAt))
    const observation = readSourceObservationEvidence(jobs, 'chaseindia')
    if (observation) attachSourceObservationEvidence(mapped, { ...observation, source: SOURCE })
    if (jobs.nativeCollectionEvidence) Object.defineProperty(mapped, 'nativeCollectionEvidence', { value: retagAudit(jobs.nativeCollectionEvidence), configurable: true })
    captured.signal?.throwIfAborted()
    return mapped
  } catch (error) {
    captured.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      error.source = SOURCE
      const descriptor = Object.getOwnPropertyDescriptor(error, 'nativeCollectionEvidence')
      if (descriptor?.value && descriptor.configurable) Object.defineProperty(error, 'nativeCollectionEvidence', { value: retagAudit(descriptor.value), configurable: true })
    }
    throw error
  }
}
