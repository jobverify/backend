import path from 'node:path'
import { fileURLToPath } from 'node:url'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
export const RENEWBUY_CATALOG={
 source:'renewbuy',companyName:'RenewBuy',officialBrandName:'RenewBuy',exactCompanyMatchOnly:true,
 adapter:'script',modulePath:path.resolve(currentDir,'script.js'),dryRunFile:'renewbuy/jobs.json',companyDomain:'renewbuy.com',
 companyCareerPage:'https://www.linkedin.com/company/renewbuyofficial/',officialCareersPageUrl:'https://www.renewbuy.com/careers',
 atsPlatform:'linkedin-employer-published-partial',countryFilter:'India',parser:'custom-script',normalizationProfile:'engineering-default',
 paginationStrategy:'bounded-native-linkedin-visible-card-subset',
 extractionStrategy:'exact-company-profile+linked-legal-publisher+visible-india-cards+native-details',
 inventoryVerificationPolicy:'live-parser-evidence-required',verifiedOn:'2026-12-29',
 verifiedPublicPostingCount:null,verifiedIndiaJobCount:null,nativeReportedJobCount:137,observedPublicJobCount:60,verifiedRecoveredIndiaJobs:3,
 verifiedSurfaceSummary:'RenewBuy company 9350817 publishes the verified D2C legal website. The former corporate homepage returned HTTP 503. Its India-filtered LinkedIn board reported 137 results and rendered 60 employer-matched cards. The registered collection verified three India role details with August 23 posting dates and matched the closing listing. Company-wide totals remain unknown and lifecycle cleanup is disabled.',
}
export default RENEWBUY_CATALOG
