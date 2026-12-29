import path from 'node:path'
import {fileURLToPath} from 'node:url'

const currentDir=path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA={
 source:'brysa',companyName:'Brysa',adapter:'script',modulePath:path.join(currentDir,'script.js'),
 homepageUrl:'https://brysa.ai/',companyCareerPage:'https://null.zohorecruit.eu/jobs/Careers',companyDomain:'brysa.ai',
 atsPlatform:'verified-Brysa-Limited-public-Zoho-board',officialBrandName:'Brysa Limited',countryFilter:'India',
 paginationStrategy:'complete-current-native-array+matching-closing-census',
 extractionStrategy:'current-native-employer+declared-corporate-redirect+full-typed-role-details',
 authoritativeCurrentPublication:true,verifiedOn:'2026-12-29',
 verifiedSurfaceSummary:'On December 29, 2026, the registered Brysa Limited Zoho board identified its corporate publisher and declared the current common and detail controllers. The opening and closing census matched nine published, unlocked India roles with full criteria on the configured board. The current eligibility rules excluded six titles and three older postings, leaving zero eligible roles.',
 dryRunFile:path.join(currentDir,'jobs.json'),parser:'custom-script',normalizationProfile:'engineering-default',
}
export default PROVIDER_METADATA
export {PROVIDER_METADATA}
