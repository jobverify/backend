import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence, readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { CAREERS_URL, COMPANY, HOMEPAGE_URL, INTERNAL_ARCHIVE_URL, SOURCE, collectInternalVacancies } from './internalVacancies.js'
import { collectStaffingBoard } from './staffingBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export { CAREERS_URL, COMPANY, HOMEPAGE_URL, SOURCE }

export const PROVIDER_METADATA = {
  source: SOURCE,
  companyName: COMPANY,
  officialBrandName: COMPANY,
  adapter: 'script',
  modulePath: '../../scraper/vdart/script.js',
  homepageUrl: HOMEPAGE_URL,
  companyCareerPage: CAREERS_URL,
  jobsBoardUrl: INTERNAL_ARCHIVE_URL,
  atsPlatform: 'first-party-wordpress-internal-vacancies',
  countryFilter: 'India',
  paginationStrategy: 'advertised-archive-and-wordpress-collection-pages-with-closing-reconciliation',
  extractionStrategy: 'match-employer-card-and-role-html-to-native-post-identity-and-original-publication-date',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'www.vdart.com',
  verifiedOn: null,
  zeroResultPolicy: 'coverage-gap',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: 'VDart publishes an internal WordPress directory and links to a public CEIPAL staffing board. The internal reader checks role details and original publication dates. The staffing reader records published listings separately, with employer attribution and complete India coverage unverified.',
  dryRunFile: 'vdart/jobs.json',
}

export async function run(options = {}) {
  let staffingRead
  const result = await collectInternalVacancies({
    ...options,
    onPublisherCareers(careersPage) {
      staffingRead = collectStaffingBoard({ ...options, careersPage })
      staffingRead.catch(() => {})
    },
  }).then(jobs => ({ jobs }), error => ({ error }))
  options.signal?.throwIfAborted()
  const staffingBoard = (await staffingRead) ?? { status: 'undeclared', pagesRead: 0 }
  options.signal?.throwIfAborted()
  if (!result.jobs && !['reconciled', 'partial'].includes(staffingBoard.status)) throw result.error
  const internal = result.jobs ?? []
  const jobs = [...internal]
  const original = readSourceObservationEvidence(internal, SOURCE)
  const staffingObservations = staffingBoard.uniqueStaffingRows ?? 0
  attachSourceObservationEvidence(jobs, {
    source: SOURCE, recordKind: 'vacancy-rows', sourceScopeComplete: false,
    observedRecordCount: (original?.observedRecordCount ?? 0) + staffingObservations,
    observedVacancyCount: (original?.observedVacancyCount ?? 0) + staffingObservations,
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    ...internal.nativeCollectionEvidence,
    ...readSourceObservationEvidence(jobs, SOURCE),
    staffingBoard,
    internalDirectoryReconciled: Boolean(result.jobs),
    ...(result.error && { internalReadFailure: { httpStatus: result.error.status ?? null, message: result.error.message } }),
    lifecycleCleanupAllowed: false,
  } })
  const inventory = readInventoryEvidence(internal)
  return attachInventoryEvidence(jobs, {
    ...inventory,
    status: 'coverage-gap', surface: inventory?.surface ?? staffingBoard.surface ?? CAREERS_URL,
    firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
    pagesFetched: (inventory?.pagesFetched ?? 0) + staffingBoard.pagesRead,
    verifiedAt: inventory?.verifiedAt ?? new Date().toISOString(),
    reason: !result.jobs
      ? 'The public staffing roster supplied current observations. The internal vacancy directory could not be fully verified.'
      : staffingBoard.status === 'reconciled'
      ? 'The internal directory and public staffing roster were reconciled. Staffing employer attribution and company-wide scope remain unverified.'
      : 'The internal directory was reconciled. Complete current staffing coverage remains unverified.',
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
