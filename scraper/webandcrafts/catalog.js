import path from 'node:path'
import {fileURLToPath} from 'node:url'
const directory = path.dirname(fileURLToPath(import.meta.url))
export const WEBANDCRAFTS_CATALOG = {
  source: 'webandcrafts', companyName: 'Webandcrafts', officialBrandName: 'Webandcrafts', adapter: 'script', modulePath: path.resolve(directory, 'script.js'),
  homepageUrl: 'https://webandcrafts.com/', companyCareerPage: 'https://webandcrafts.com/careers/job-openings', companyDomain: 'webandcrafts.com',
  atsPlatform: 'webandcrafts-first-party-careers-api', countryFilter: 'India', parser: 'custom-script', normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true, backfillMode: 'live-parser', scraperTimeoutMs: 180000,
  verifiedOn: null, verifiedJobCount: null, verifiedPublicJobCount: null, verifiedGlobalJobCount: null, verifiedIndiaJobCount: null,
  verificationDisposition: 'current-native-publication-assessment-required', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  paginationStrategy: 'single-native-flight-index+full-first-party-details+closing-reconciliation',
  extractionStrategy: 'current-first-party-careers-handoffs+active-literal-flight-listing+full-native-jobData+length-framed-literal-criteria+closing-model-reconciliation',
  verifiedSurfaceSummary: 'Directly reads the configured first-party job-openings INDEX, its visible native role hrefs and their exact same-role redirects. The captured listing has 35 observed summaries versus 49 advertised openings; no complete pagination or whole-company total is established. All observed rows, original responses, selected full jobData criteria and separate unselected CMS evidence are retained. Paired complete role details and the closing listing reconcile each identity and its criteria. Country requires an explicit native country token; city labels and corporate addresses do not establish India. Raw created_at and updated_at do not establish posting dates. Unknown criteria, country, changed rows and unread rows remain held. Company and India totals remain unknown and lifecycle cleanup is disabled. No application is submitted and backend activation is unverified.',
  zeroResultPolicy: 'evidence-required', dryRunFile: 'webandcrafts/jobs.json',
}
export default WEBANDCRAFTS_CATALOG
