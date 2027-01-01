import path from 'node:path'
import {fileURLToPath} from 'node:url'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA={
 source:'freshpaint',companyName:'Freshpaint',officialBrandName:'Freshpaint',companyDomain:'freshpaint.io',
 adapter:'script',modulePath:path.join(currentDir,'script.js'),dryRunFile:path.join(currentDir,'jobs.json'),
 homepageUrl:'https://www.freshpaint.io/',companyCareerPage:'https://www.freshpaint.io/careers',
 atsPlatform:'own-declared-native-ashby-v1-connected-embed-public-board',countryFilter:'India',parser:'custom-script',normalizationProfile:'engineering-default',
 authoritativeCurrentPublication:true,backfillMode:'live-parser',scraperTimeoutMs:180000,
 paginationStrategy:'paired-current-own-connected-v1-client-consumer-and-native-unfiltered-listed-collection',
 extractionStrategy:'paired-native-board-and-public-feed-with-typed-india-workplaces-and-native-details',
 zeroResultPolicy:'evidence-required',verifiedInventoryStatus:'verified-empty',
 verifiedOn:'2026-12-30',verifiedPublicJobCount:5,verifiedGlobalJobCount:null,verifiedIndiaJobCount:0,
 sourceScopeComplete:false,lifecycleCleanupAllowed:false,
 verifiedSurfaceSummary:'Freshpaint’s configured Ashby board listed five roles with explicitly US workplaces on 2026-12-30 and zero India roles. The adapter reconciles the board and public feed twice, then extracts published roles with a typed primary or secondary India workplace.'
}
export default PROVIDER_METADATA
export{PROVIDER_METADATA}
