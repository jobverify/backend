import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createEmployerBoundWorkableScraper } from '../../scraper-support/utils/workableEmployerInventory.js'
import { mapJobsWithInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const SOURCE = "proarch"
export const COMPANY = "ProArch"
export const CAREERS_URL = "https://www.proarch.com/career"
export const DISPOSITION = 'current-employer-bound-workable-cursor-inventory'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'Reconcile the current official careers handoff, reciprocal Workable account, unfiltered cursor inventory, own India details and a closing snapshot on every run. Company-wide totals, legal employing entity and rendered application operation are not established.'
export const run = async (options = {}) => {
  const jobs = await createEmployerBoundWorkableScraper({
    source: SOURCE, company: COMPANY, tenant: 'proarch-3',
    accountUid: 'e3d9dc59-ae8f-47b0-a284-a669427a8769',
    careersUrl: CAREERS_URL, companyDomain: 'proarch.com', reciprocalWebsiteUrl: 'http://www.proarch.com/',
    reconcileClosingInventory: true, retainNativeCollectionEvidence: true, enforceRecruitmentCallerBudgets: true,
  }).run(options)
  const audit = jobs.nativeCollectionEvidence
  const details = new Map(audit.closing.details.map(detail => [detail.shortcode, detail]))
  const complete = readInventoryEvidence(jobs)?.listingComplete === true
  return mapJobsWithInventoryEvidence(jobs, job => {
    const detail = details.get(job.jobId)
    if (!detail || !Number.isSafeInteger(detail.id) || detail.id < 1) throw Error('ProArch native numeric role identity unavailable')
    // Keep the registered source identity and URLs used before this upgrade.
    const sourceUrl = 'https://apply.workable.com/j/' + detail.shortcode
    return {...job, jobId: String(detail.id), sourceUrl, applyUrl: sourceUrl, link: sourceUrl,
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
