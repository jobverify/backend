import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { WORKDAY_COUNTRY_INVENTORY_PROOF } from '../../scraper-support/myworkday/countryInventoryProof.js'
import { runVerifiedWorkdayBoardUnion } from '../../scraper-support/shared/workdayBoardUnion.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const scraperDir = path.dirname(fileURLToPath(import.meta.url))
const source = 'venaenergy'
const boardUrl = 'https://venaenergy.wd102.myworkdayjobs.com/External'
const qualifiedLegalEmployer = 'Vena Energy Infrastructure Services Pvt Ltd'
const employerPattern = /^(?:Vena Energy Infrastructure Services Pvt Ltd|Ecohub Shared Services Private Limited)$/

export async function run(options = {}) {
  const timeout = AbortSignal.timeout(300000)
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout
  const observed = await runVerifiedWorkdayBoardUnion({
    source, company: 'Vena Energy', boards: [{ tenant: 'venaenergy', site: 'External', baseUrl: boardUrl, scraperDir }],
    employerPattern, completeSourceScope: false, allowUnresolvedCountryScope: true,
    scopeReason: 'Vena Energy Workday role geography is reconciled within the configured board. Wider recruitment scope remains unknown.',
  }, { ...options, signal, nativeDetailRecovery: false, retainNativeProof: true })
  signal.throwIfAborted()
  const proof = observed[WORKDAY_COUNTRY_INVENTORY_PROOF]
  const board = proof.boards[0]
  const jobs = observed.filter((role) => role.nativeEmployer === qualifiedLegalEmployer)
  const heldLegalEmployerRoles = observed.filter((role) => role.nativeEmployer !== qualifiedLegalEmployer)
    .map(({ requisitionId, title, country, locations, nativeEmployer, sourceUrl }) =>
      ({ requisitionId, title, country, locations, nativeEmployer, sourceUrl }))
  const observations = { source, recordKind: 'vacancy-rows', observedRecordCount: board.reportedTotal,
    observedVacancyCount: board.reportedTotal, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null }

  Object.defineProperty(jobs, WORKDAY_COUNTRY_INVENTORY_PROOF, { value: proof })
  attachSourceObservationEvidence(jobs, observations)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    ...observations, selectedBoard: boardUrl, observedBoardRoleCount: board.reportedTotal,
    observedNativeIndiaJobCount: observed.length, qualifiedLegalEmployerIndiaJobCount: jobs.length,
    heldLegalEmployerRoles, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, { ...readInventoryEvidence(observed), lifecycleCleanupAllowed: false })
}
