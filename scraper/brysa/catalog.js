import path from 'node:path'
import {fileURLToPath} from 'node:url'

const currentDir=path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA={
 source:'brysa',companyName:'Brysa',adapter:'script',modulePath:path.join(currentDir,'script.js'),
 companyCareerPage:'https://null.zohorecruit.eu/jobs/Careers',companyDomain:'brysa.ai',
 atsPlatform:'verified-Brysa-Limited-public-Zoho-board',officialBrandName:'Brysa Limited',countryFilter:'India',
 paginationStrategy:'complete-current-native-array+matching-closing-census',
 extractionStrategy:'current-native-employer+declared-corporate-redirect+full-typed-role-details',
 authoritativeCurrentPublication:true,verifiedOn:'2026-12-06',
 verifiedSurfaceSummary:'The current native Brysa Limited public board declares its corporate website, which normally redirects to brysa.ai. Its pinned controller renders the complete nine-record array; all nine current details are published, unlocked and explicitly in India with full criteria. The adapter reconciles a closing census and retains holds for changed or incomplete records. Native titles, dates and criteria are preserved; absent expiry stays null.',
 dryRunFile:path.join(currentDir,'jobs.json'),parser:'custom-script',normalizationProfile:'engineering-default',
}
export default PROVIDER_METADATA
export {PROVIDER_METADATA}
