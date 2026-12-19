import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createFirstPartyHTMLScraper } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { nativePostingJobs } from '../../scraper-support/shared/nativeJobPosting.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createSourceConfig, HOME } from './parser.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "bectondickinson"
export const COMPANY = "Becton Dickinson"
export const CAREERS_URL = HOME
export const DISPOSITION = "official-TalentBrew-native-India"
export const VERIFIED_ON = "2026-10-23"
export const VERIFIED_SURFACE_SUMMARY = "Official BD TalentBrew India inventory with full native descriptions, typed India country evidence, public/Workday requisition identity and original JobPosting dates. Native address discrepancies retained with country-only projection. Whole-employer and production unverified."

export const run = async (options = {}) => {
  const config = createSourceConfig(options)
  config.projectJobs = result => nativePostingJobs(result, config).map(job => ({ ...job,
    requisitionId: job.nativeFacts.sourceRequisitionID,
    nativeTalentBrewJobID: job.nativeFacts.nativeTalentBrewJobID,
    nativeTalentBrewOrganizationID: job.nativeFacts.nativeTalentBrewOrganizationID,
    nativePrimaryWorkLocation: job.nativeFacts.nativePrimaryWorkLocation,
    nativeLocationDiscrepancy: job.nativeFacts.nativeLocationDiscrepancy,
    nativeGeographicProjection: job.nativeFacts.nativeGeographicProjection,
    city: job.nativeFacts.projectedCity, state: job.nativeFacts.projectedState,
    location: job.nativeFacts.projectedCity
      ? [job.nativeFacts.projectedCity, job.nativeFacts.projectedState, 'India'].filter(Boolean).join(', ') : 'India',
    employmentType: job.nativeFacts.nativeJobPosting.employmentType ?? null,
  }))
  const jobs = await createFirstPartyHTMLScraper(config).run(options)
  const audit = jobs[Symbol.for('jobverify.native-html-evidence')]
  const indiaTotal = config.nativeIndiaFacetCount()
  // The current global public country facet defines this employer's India
  // inventory. Every declared page and each own role must reconcile before
  // overriding the shared HTML collector's conservative default hold.
  const complete = audit.handoffVerified === true && audit.listingPaginationComplete === true
    && audit.closingInventoryMatches === true && audit.failures.length === 0
    && audit.exclusions.length === 0 && Number.isSafeInteger(indiaTotal) && indiaTotal >= 0
    && audit.nativeReportedTotal === indiaTotal && audit.observedListingCount === indiaTotal
    && audit.listingRecords.length === indiaTotal && jobs.length === indiaTotal
    && jobs.every(job => job.sourceDetailComplete === true && job.country === 'India'
      && job.nativeFacts.nativeGlobalIndiaFacetCount === indiaTotal)
  if (complete) {
    Object.assign(audit, { sourceScopeComplete: true, cleanupAllowed: true,
      publicIndiaInventoryComplete: true, nativeGlobalIndiaFacetCount: indiaTotal,
      verifiedZeroInventory: indiaTotal === 0 })
    for (const job of jobs) {
      Object.assign(job, { sourceScopeComplete: true, sourceListingComplete: true, lifecycleCleanupAllowed: true })
      Object.assign(job.nativeCollectionEvidence, { sourceScopeComplete: true, cleanupAllowed: true,
        publicIndiaInventoryComplete: true, nativeGlobalIndiaFacetCount: indiaTotal })
    }
  }
  return attachInventoryEvidence(jobs, {
    status: complete ? (indiaTotal === 0 ? 'verified-empty' : 'complete-inventory') : 'coverage-gap',
    surface: config.boardURL, firstParty: audit.handoffVerified === true, listingComplete: complete,
    lifecycleCleanupAllowed: complete, pagesFetched: audit.pagesFetched, reportedTotal: audit.nativeReportedTotal,
    indiaFacetCount: indiaTotal, verifiedAt: options.now ? options.now() : new Date().toISOString(),
    reason: complete ? 'current-global-India-facet;all-native-pages-and-own-country-qualified-details-reconciled;closing-inventory-matches'
      : 'native-India-inventory-unreconciled;global-facet=' + indiaTotal + ';listing=' + audit.nativeReportedTotal
        + ';pagination-complete=' + audit.listingPaginationComplete + ';failures=' + audit.failures.length + ';excluded=' + audit.exclusions.length,
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
