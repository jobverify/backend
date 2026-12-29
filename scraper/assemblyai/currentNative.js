import {runCurrentGreenhouseSource} from '../dataiku/currentNative.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'
import { readAssemblyAIWorksites } from './countryEvidence.js'
import config from './currentConfig.json' with {type:'json'}

export async function run(options = {}) {
  let audit
  const jobs = await runCurrentGreenhouseSource(config, { ...options, onAudit: result => { audit = result } })
  const observed = audit.openingRecords
  const vacancies = observed.filter(role => role.isListed !== false && !isGreenhouseProspectPost(role))
  const countryEvidence = readAssemblyAIWorksites(vacancies)
  const observation = { source: config.source, recordKind: vacancies.length === observed.length ? 'vacancy-rows' : 'mixed',
    observedRecordCount: observed.length, observedVacancyCount: vacancies.length, sourceScopeComplete: false,
    companyGlobalTotal: null, companyIndiaTotal: null }
  attachSourceObservationEvidence(jobs, observation)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...observation, countryEvidence, lifecycleCleanupAllowed: false }, configurable: true })
  options.onAudit?.({ ...audit, countryEvidence })
  options.signal?.throwIfAborted()
  return attachInventoryEvidence(jobs, { ...readInventoryEvidence(jobs), lifecycleCleanupAllowed: false })
}
