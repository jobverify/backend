import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createEmployerBoundWorkableScraper } from '../../scraper-support/utils/workableEmployerInventory.js'
import { mapJobsWithInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const SOURCE = "sapfioneer"
export const COMPANY = "SAP Fioneer"
export const CAREERS_URL = "https://www.sapfioneer.com/careers/"
export const DISPOSITION = 'current-employer-bound-workable-cursor-inventory'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = "Recheck the native employer website careers redirect, current official #jobs full-board handoff, reciprocal Workable account, unfiltered cursors, complete own India details and a closing snapshot on every run. Caller request, detail and source-deadline limits apply. Company-wide totals, worldwide applicant eligibility, legal employer and rendered application operation remain unqualified."
export const run = async (options = {}) => {
  const jobs = await createEmployerBoundWorkableScraper({
    source: SOURCE, company: COMPANY, tenant: 'fioneer',
    accountUid: '32bdb32c-b79c-4008-89c2-9f40946f73ab',
    // The native account still names fioneer.com. Recheck its HTTPS careers
    // redirect to the explicitly allowed current corporate page every snapshot.
    careersUrl: 'https://www.fioneer.com/careers/', canonicalCareersUrls: [CAREERS_URL],
    companyDomain: 'sapfioneer.com', reciprocalWebsiteUrl: 'http://www.fioneer.com/', allowJobsAnchor: true,
    reconcileClosingInventory: true, retainNativeCollectionEvidence: true, enforceRecruitmentCallerBudgets: true,
  }, {maxPages: 24}).run(options)
  const audit = jobs.nativeCollectionEvidence
  const details = new Map(audit.closing.details.map(detail => [detail.shortcode, detail]))
  const complete = readInventoryEvidence(jobs)?.listingComplete === true
  return mapJobsWithInventoryEvidence(jobs, job => {
    const detail = details.get(job.jobId)
    if (!detail || !Number.isSafeInteger(detail.id) || detail.id < 1) throw Error('SAP Fioneer native numeric role identity unavailable')
    // Keep the registered source identity and URLs used before this upgrade.
    const sourceUrl = 'https://apply.workable.com/j/' + detail.shortcode
    return {...job, companyCareerPage: CAREERS_URL, jobId: String(detail.id), sourceUrl, applyUrl: sourceUrl, link: sourceUrl,
      nativeCanonicalSourceUrl: job.sourceUrl, nativeCanonicalApplyUrl: job.applyUrl,
      nativeHiringOrganization: {name: audit.closing.account.name, url: audit.closing.account.url},
      nativeSourceRecord: {...structuredClone(detail), nativeAccount: {
        id: audit.closing.account.id, uid: audit.closing.account.uid,
        name: audit.closing.account.name, url: audit.closing.account.url,
      }},
      sourceScopeComplete: complete, lifecycleCleanupAllowed: complete, applicationVisited: false,
    }
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
