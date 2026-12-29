import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { runCurrentCollection } from './collection20261206.js'

export async function run(options) {
  const jobs = await runCurrentCollection(options)
  const inventory = readInventoryEvidence(jobs)
  const audit = jobs.nativeCollectionEvidence
  for (const job of jobs) Object.assign(job, {
    sourceScopeComplete: false, sourceCompanyWideScopeComplete: false, lifecycleCleanupAllowed: false,
  })

  const widerScope = { sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null }
  attachSourceObservationEvidence(jobs, {
    source: 'island', recordKind: 'vacancy-rows', observedRecordCount: audit.publishedListingCount,
    observedVacancyCount: audit.publishedListingCount, ...widerScope,
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    ...audit, ...widerScope, configuredScopeComplete: inventory.listingComplete,
    sourceCompanyWideScopeComplete: false, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, { ...inventory, lifecycleCleanupAllowed: false })
}
