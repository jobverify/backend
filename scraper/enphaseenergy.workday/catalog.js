import path from 'node:path'
import {fileURLToPath} from 'node:url'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA={
 source:'enphaseenergy',companyName:'Enphase Energy',adapter:'script',
 modulePath:path.join(currentDir,'script.js'),dryRunFile:path.join(currentDir,'jobs.json'),
 companyDomain:'enphase.com',officialHomepageUrl:'https://enphase.com/',companyCareerPage:'https://enphase.com/careers',
 jobsBoardUrl:'https://enphase.com/api/v2/jobs',atsPlatform:'enphase-native-corporate-api',
 countryFilter:'India',parser:'custom-script',normalizationProfile:'engineering-default',
 paginationStrategy:'paired-zero-based-corporate-pages-and-location-filters',
 extractionStrategy:'explicit-India-native-IDs-matching-full-corporate-JDs-and-exact-configured-Jobvite-links',
 verifiedOn:'2026-12-30',verifiedAt:'2026-12-30T01:24:19.431Z',verifiedPublicJobCount:null,verifiedIndiaJobCount:null,
 verifiedInventoryStatus:'complete-inventory',sourceScopeComplete:false,lifecycleCleanupAllowed:false,
 zeroResultPolicy:'evidence-required',backfillMode:'implemented',remediationStatus:'registered-corporate-India-inventory-verified',
 latestPublicInventoryCheck:{observedAt:'2026-12-30T01:24:19.431Z',publishedRecords:32,verifiedOpenIndiaRoles:9},
 verifiedSurfaceSummary:'Two reads of the corporate board and location filters reconciled 32 postings. All nine India role pages matched their full descriptions and active postings in the public listing.',
}
export default PROVIDER_METADATA
export {PROVIDER_METADATA}
