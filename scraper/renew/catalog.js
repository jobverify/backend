import path from 'node:path'
import {fileURLToPath} from 'node:url'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
const official='https://careers.renew.com/search/?createNewAlert=false&q=&locationsearch='
export const VERIFIED_SURFACE_SUMMARY='Current corporate growth-opportunities and the first-party ReNew Power rebranding announcement bind the official ReNew Jobs board. The configured native listing, every full role and the final census are reconciled using the fully reviewed declared pagination client. December 20 acquisition observed 64 rows and retained 63 complete India roles; one boilerplate-only role remains held. These are source observations, not company-wide totals. ReNew and ReNew Power are overlapping registrations of the same verified brand inventory and must not be added together. Application pages are not visited.'
export const RENEW_CATALOG={
 source:'renew',companyName:'ReNew',officialBrandName:'ReNew Power',adapter:'script',
 modulePath:path.join(currentDir,'script.js'),dryRunFile:'renew/jobs.json',
 companyCareerPage:official,verifiedJobsSearchUrl:official,primaryCareersUrl:'https://careers.renew.com/',
 companyDomain:'renew.com',atsPlatform:'successfactors',countryFilter:'India',
 paginationStrategy:'declared-native-client+two-full-role-rounds+final-native-census',
 extractionStrategy:'current-corporate-brand-authority+full-native-microdata-and-visible-criteria+explicit-country+per-role-holds',
 parser:'custom-script',normalizationProfile:'engineering-default',verifiedOn:'2026-12-20',verifiedSurfaceSummary:VERIFIED_SURFACE_SUMMARY,
 verifiedLiveActiveJobCount:null,verifiedLiveIndiaJobCount:null,
 inventoryVerification:{status:'coverage-gap',firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,surface:official,reportedTotal:null,indiaFacetCount:null,
  reason:'Configured official source is revalidated each run; company scope remains unknown and current unresolved role criteria forbid cleanup.'},
}
export default RENEW_CATALOG
