import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { performance } from 'node:perf_hooks'
import { recruitmentBatchProviders } from '../../scraper-support/utils/recruitmentBatch20261103.js'
import { createVerifiedRecruitmentScraper, RECRUITMENT_OBSERVATIONS } from '../../scraper-support/utils/verifiedRecruitment.js'
import { FACTSET_CAREERS, FACTSET_NATIVE_EMPLOYER, FACTSET_WORKDAY, readFactSetPublisherDeclaration } from './currentPublisher.js'

export const SOURCE = "factsetresearchsystems"
export const COMPANY = "FactSet Research Systems"
export const CAREERS_URL = "https://www.factset.com/careers"
export const DISPOSITION = 'runtime-verified-recruitment'
const scraper = createVerifiedRecruitmentScraper({
  ...recruitmentBatchProviders().find(provider => provider.source === SOURCE),
  officialHomepageUrl: FACTSET_CAREERS,
  publisherNames: ['FactSet'],
  nativeEmployerNames: [FACTSET_NATIVE_EMPLOYER],
  nativeWorkdayLegalEmployerNames: [FACTSET_NATIVE_EMPLOYER],
  requireCorporateIdentityMatch: true,
  requireNativeEmployerName: true,
  reconcileWorkdayNativeContext: true,
  nativeWorkdayOrigin: FACTSET_WORKDAY.origin,
  nativeWorkdayTenant: FACTSET_WORKDAY.tenant,
  nativeWorkdaySiteId: FACTSET_WORKDAY.site,
  readCurrentPublisherDeclaration: readFactSetPublisherDeclaration,
})
export const run = async (options = {}) => {
  // Capture the monotonic lifetime before invoking even the initial caller
  // clock. A blocked event loop must not turn an elapsed budget into a read.
  const entered = performance.now(), callerSignal = options.signal
  callerSignal?.throwIfAborted()
  const sourceTimeoutMs = options.sourceTimeoutMs ?? 90000
  if (!Number.isSafeInteger(sourceTimeoutMs) || sourceTimeoutMs <= 0 || sourceTimeoutMs > 180000) throw Error('Invalid recruitment limit: sourceTimeoutMs')
  const deadline = entered + sourceTimeoutMs, controller = new AbortController()
  const timeout = new DOMException('FactSet source deadline exceeded', 'TimeoutError')
  const check = () => {
    callerSignal?.throwIfAborted()
    if (performance.now() >= deadline) { controller.abort(timeout); throw timeout }
    controller.signal.throwIfAborted()
  }
  check()
  const timer = setTimeout(() => controller.abort(timeout), Math.max(1, Math.ceil(deadline - performance.now())))
  let jobs
  try {
    const signal = AbortSignal.any([...(callerSignal ? [callerSignal] : []), controller.signal])
    const callerNow = options.now
    jobs = await scraper.run({ maxRequests: 96, maxDetails: 32, ...options, signal, now: () => {
      check()
      try { return callerNow ? callerNow() : new Date().toISOString() }
      finally { check() }
    } })
    check()
    for (const job of jobs) if (job.nativeLegalEmployer === FACTSET_NATIVE_EMPLOYER) Object.assign(job, {
      // company is persisted by the standard normalizer; preserve the actual
      // native legal entity there as well as in the detailed runtime proof.
      company: FACTSET_NATIVE_EMPLOYER,
      nativeEmployerBinding: { method: 'verified-subsidiary-on-current-official-board',
        registeredCompany: COMPANY, nativeLegalEmployer: FACTSET_NATIVE_EMPLOYER,
        boardURL: job.sourceOfficialBinding.matchedLinks[0],
        currentHandoffRechecked: job.sourceOfficialBinding.currentHandoffRechecked === true },
    })
    check()
    return jobs
  } catch (error) {
    callerSignal?.throwIfAborted()
    if (error === timeout && jobs?.[RECRUITMENT_OBSERVATIONS]) timeout.recruitmentObservations = jobs[RECRUITMENT_OBSERVATIONS]
    throw error
  } finally { clearTimeout(timer) }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
