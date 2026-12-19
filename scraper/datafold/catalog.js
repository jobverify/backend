import path from 'node:path'
import {fileURLToPath} from 'node:url'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA={
 source:'datafold',companyName:'Datafold',officialBrandName:'Datafold',companyDomain:'datafold.com',
 adapter:'script',catalogOverride:true,modulePath:path.join(currentDir,'script.js'),dryRunFile:path.join(currentDir,'jobs.json'),
 homepageUrl:'https://www.datafold.com/',companyCareerPage:'https://www.datafold.com/careers/',jobsBoardUrl:'https://jobs.ashbyhq.com/datafold',boardToken:'datafold',
 atsPlatform:'ashby',countryFilter:'India',parser:'custom-script',normalizationProfile:'engineering-default',
 currentProgrammeZeroProfile:null,authoritativeCurrentPublication:true,backfillMode:'live-parser',scraperTimeoutMs:180000,
 paginationStrategy:'paired-current-own-native-board-full-public-roles-and-declared-backend-queries-with-final-reconciliation',
 extractionStrategy:'declared-own-board-and-compensation-queries-reconciled-with-every-full-native-role-and-explicit-work-applicant-country',
 verifiedOn:null,verifiedAt:null,verifiedPublicJobCount:null,verifiedGlobalJobCount:null,verifiedIndiaJobCount:null,
 sourceScopeComplete:null,lifecycleCleanupAllowed:null,runtimeSourceScopeVerification:true,zeroResultPolicy:'evidence-required',
 verifiedSurfaceSummary:'Current Datafold careers authority and both complete native inventories/full public roles must reconcile with the actual declared anonymous board and per-role compensation queries. Final employer producer and native feed reads must agree after all details. Complete configured-public-inventory India-zero evidence is runtime-only and requires explicit matching work/applicant countries and full criteria for every role. Company-wide hiring, browser execution and application submission are separate claims. No cached counts or marketing empty messages certify absence.'
}
export default PROVIDER_METADATA
export{PROVIDER_METADATA}
