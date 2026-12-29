export const KREDITBEE_CATALOG = {
  source: 'kreditbee',
  companyName: 'KreditBee',
  officialBrandName: 'KreditBee',
  adapter: 'script',
  modulePath: '../../scraper/kreditbee/script.js',
  dryRunFile: 'kreditbee/jobs.json',
  homepageUrl: 'https://www.kreditbee.in/',
  companyCareerPage: 'https://www.kreditbee.in/careers',
  publicPortalUrl: 'https://kreditbee.darwinbox.in/ms/candidatev2/main/careers/home',
  nativeCompanyConfigUrl: 'https://kreditbee.darwinbox.in/ms/candidateapi/getCompanyConfig?is_preview=false&companyId=main',
  sitemapUrl: 'https://www.kreditbee.in/sitemap.xml',
  verifiedDetailProbeUrls: [
    'https://www.kreditbee.in/careers/data-engineer',
    'https://www.kreditbee.in/careers/Team-Lead',
  ],
  companyDomain: 'kreditbee.in',
  atsPlatform: 'darwinbox',
  countryFilter: 'India',
  paginationStrategy: 'verified-first-party-careers-handoff-plus-darwinbox-access-check',
  extractionStrategy: 'active-kreditbee-client+published-darwinbox-configuration+scoped-access-hold',
  parser: 'custom-script',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    "On December 29, 2026, KreditBee's active first-party careers client linked to its published Darwinbox candidate portal. The portal shell and exact declared client were available. The client's public company-configuration request returned a Cloudflare HTTP 403 block. The historical sitemap returned HTTP 404. India and company-wide vacancy totals remain unknown, with lifecycle cleanup disabled.",
}

export default KREDITBEE_CATALOG

