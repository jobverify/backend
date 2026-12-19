import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  source:'alma',companyName:'Alma',adapter:'script',catalogOverride:true,
  modulePath:path.join(currentDir,'script.js'),dryRunFile:path.join(currentDir,'jobs.json'),
  companyCareerPage:'https://helloalma.com/careers/',companyDomain:'helloalma.com',
  atsPlatform:'employer-declared-parent-ashby',countryFilter:'India',parser:'custom-script',
  normalizationProfile:'engineering-default',backfillMode:'live-parser',scraperTimeoutMs:180000,
  verifiedOn:null,verifiedPublicJobCount:null,verifiedIndiaJobCount:null,
  sourceScopeComplete:false,lifecycleCleanupAllowed:false,zeroResultPolicy:'evidence-required',
  paginationStrategy:'current-complete-parent-and-native-inventories-with-closing-reconciliation',
  extractionStrategy:'current-Alma-handoff+declared-parent-feed+native-affiliation-country-and-application-reconciliation',
  verifiedSurfaceSummary:'Alma careers now declares Spring Health. Current parent/native data and native applications are reconciled. Shared-employer coverage and missing explicit countries remain open; no complete zero or cleanup authority is asserted.',
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
