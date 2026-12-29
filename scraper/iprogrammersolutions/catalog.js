import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const IPROGRAMMER_SOLUTIONS_CATALOG = {
  "source": "iprogrammersolutions",
  "companyName": "Iprogrammer Solutions",
  "officialBrandName": "iProgrammer Solutions",
  "homepageUrl": "https://iprogrammer.com/",
  "companyCareerPage": "https://iprogrammer.com/",
  "countryFilter": "India",
  "companyDomain": "iprogrammer.com",
  "atsPlatform": "official-homepage-and-employer-announcement",
  "paginationStrategy": "exact-homepage-before-employer-announcement",
  "extractionStrategy": "native-http-boundary-and-employer-authority",
  "verificationDisposition": "official-homepage-http-403",
  "verifiedSurfaceSummary": "The December 27, 2026 run recorded HTTP 403 from the exact iProgrammer Solutions homepage. Current employer authority and vacancy inventory remain unavailable. The October employer announcement and its Pune role are historical. India and company-wide vacancy totals remain unknown and lifecycle cleanup is disabled.",
  "adapter": "script",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "lastPublisherReviewOn": "2026-12-27",
  "verifiedInventoryStatus": "coverage-gap",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedObservedIndiaSubsetCount": null,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "authoritativeCurrentPublication": true,
  "dryRunFile": "iprogrammersolutions/jobs.json",
  modulePath: path.join(currentDir, 'script.js'),
}

export default IPROGRAMMER_SOLUTIONS_CATALOG
