export const provider = {
  source: 'raybusinesstechnologies',
  companyName: 'Ray Business Technologies',
  officialBrandName: 'Ray Business Technologies Pvt. Ltd.',
  adapter: 'script',
  modulePath: '../../scraper/raybusinesstechnologies/script.js',
  homepageUrl: 'https://raybiztech.com/',
  companyCareerPage: 'https://raybiztech.com/about-us/careers/current-openings',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'paired-first-party-accordion-list',
  extractionStrategy: 'public-role-details-and-explicit-worksite',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'raybiztech.com',
  zeroResultPolicy: 'coverage-gap',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-29',
  verifiedAt: '2026-12-29T23:01:50.244Z',
  verifiedInventoryStatus: 'coverage-gap',
  verificationDisposition: 'verified-registered-partial-inventory',
  verifiedSurfaceSummary:
    'Both reads of the public openings page agreed on twelve postings. Eight have published India worksites and usable details. One names a US worksite and three lack explicit worksites. Employment type is captured when the employer supplies it.',
  dryRunFile: 'raybusinesstechnologies/jobs.json',
}

export default provider

