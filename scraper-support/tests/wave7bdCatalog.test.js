import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const companyFixtures = [
  {
    exportName: 'CYBER_INFRASTRUCTURE_CATALOG',
    moduleDir: 'cyberinfrastructure',
    expected: {
      source: 'cyberinfrastructure',
      companyName: 'Cyber Infrastructure',
      officialBrandName: 'Cyber Infrastructure (CIS)',
      adapter: 'script',
      companyCareerPage: 'https://career.cisin.com/',
      companyDomain: 'cisin.com',
      atsPlatform: 'first-party-native-jobposting',
      countryFilter: 'India',
      paginationStrategy: 'current-advertised-pages-opening-closing;whole-source-unqualified',
      extractionStrategy: 'own-role-full-criteria-original-fields-and-explicit-country;all-observations-before-India-selection',
      parser: 'identity-bound-published-role-observations',
      normalizationProfile: 'engineering-default',
      verifiedOn: null,
      verifiedSurfaceSummary:
        "Identity-bound published role observations and complete original criteria; whole source scope, active recruitment, application activation, database persistence and publication remain unqualified. No static complete inventory or India-zero claim.",
    },
  },
  {
    exportName: 'WEBTEL_ELECTROSOFT_CATALOG',
    moduleDir: 'webtelelectrosoft',
    expected: {
      source: 'webtelelectrosoft',
      companyName: 'Webtel Electrosoft',
      officialBrandName: 'Webtel Electrosoft Limited',
      adapter: 'script',
      companyCareerPage: 'https://webtel.in/careers',
      companyDomain: 'webtel.in',
      atsPlatform: 'official-careers-page-no-public-job-cards',
      countryFilter: 'India',
      paginationStrategy: 'single-first-party-careers-page-sentinel',
      extractionStrategy: 'verified-first-party-careers-copy+no-public-openings-detection+fail-closed-sentinel',
      parser: 'custom-script',
      normalizationProfile: 'engineering-default',
      verifiedOn: '2026-07-18',
      verifiedSurfaceSummary:
        'Verified on Saturday, July 18, 2026 that https://webtel.in/careers is Webtel Electrosoft\'s live first-party careers page, but the public page currently exposes employer-branding copy only and does not publish a trustworthy machine-readable jobs inventory or stable public job cards. The local scraper therefore fails closed and returns no jobs until Webtel exposes a real public openings feed.',
    },
  },
  {
    exportName: 'CI_INFOTECH_CATALOG',
    moduleDir: 'ciinfotech',
    expected: {
      source: 'ciinfotech',
      companyName: 'CI Infotech',
      officialBrandName: 'CI Infotech Pvt. Ltd.',
      adapter: 'script',
      companyCareerPage: 'https://ciinfotech.net/current-openings/',
      officialOpportunitiesURL: 'https://ciinfotech.net/apply-at-ci-infotech/',
      companyDomain: 'ciinfotech.net',
      atsPlatform: 'first-party-current-openings-page',
      countryFilter: 'India',
      paginationStrategy: 'single-first-party-openings-page',
      extractionStrategy: 'first-party-html-opening-cards+detail-link-extraction',
      parser: 'custom-script',
      normalizationProfile: 'engineering-default',
      verifiedOn: '2026-12-29',
      verifiedPublicJobCount: null,
      verifiedIndiaJobCount: null,
      sourceScopeComplete: false,
      lifecycleCleanupAllowed: false,
      verifiedSurfaceSummary:
        'The original openings address returns HTTP 404. The corporate site declares the first-party Apply at CI Infotech listing. Its exact current JobWP program matches the previously reviewed bytes and the listing links one verified native role. Work country and legal hiring employer remain unresolved, and cleanup is disabled.',
    },
  },
  {
    exportName: 'APPCINO_TECHNOLOGIES_CATALOG',
    moduleDir: 'appcinotechnologies',
    expected: {
      source: 'appcinotechnologies',
      companyName: 'Appcino Technologies',
      officialBrandName: 'Appcino Technologies | Part of Xebia',
      adapter: 'script',
      companyCareerPage: 'https://xebia.com/careers/',
      parentAcquisitionURL: 'https://xebia.com/news/global-it-consultancy-firm-xebia-group-acquires-appcino/',
      companyDomain: 'xebia.com',
      atsPlatform: 'parent-company-careers-hub',
      countryFilter: 'India',
      paginationStrategy: 'paired-parent-careers-and-acquisition',
      extractionStrategy: 'verified-xebia-publisher+appcino-acquisition+scoped-coverage-gap',
      parser: 'custom-script',
      normalizationProfile: 'engineering-default',
      verifiedOn: '2026-12-29',
      authoritativeCurrentPublication: true,
      zeroResultPolicy: 'coverage-gap',
      verifiedPublicJobCount: null,
      verifiedIndiaJobCount: null,
      sourceScopeComplete: false,
      lifecycleCleanupAllowed: false,
      verifiedSurfaceSummary:
        'Xebia’s official announcement confirms the Appcino acquisition. Its current Careers page provides parent-company recruiting context. Current Appcino vacancy totals for India and globally remain unknown and cleanup is disabled.',
    },
  },
  {
    exportName: 'LOTUS_WIRELESS_TECHNOLOGIES_CATALOG',
    moduleDir: 'lotuswirelesstechnologies',
    expected: {
      source: 'lotuswirelesstechnologies',
      companyName: 'Lotus Wireless Technologies',
      officialBrandName: 'Lotus Wireless Technologies India Pvt. Ltd.',
      adapter: 'script',
      companyCareerPage: 'https://lotuswireless.com/careers-page',
      companyDomain: 'lotuswireless.com',
      atsPlatform: 'official-first-party-careers-page-visible-opening-cards-with-email-apply',
      countryFilter: 'India',
      paginationStrategy: 'single-first-party-careers-page-visible-opening-card-validation',
      extractionStrategy: 'verified-first-party-careers-page+visible-opening-card-extraction+mailto-apply',
      parser: 'custom-script',
      normalizationProfile: 'engineering-default',
      verifiedOn: '2026-08-15',
      verifiedPublicJobCount: 1,
      verifiedSurfaceSummary:
        'Verified on Saturday, August 15, 2026 that https://lotuswireless.com/careers-page is Lotus Wireless Technologies\' live first-party careers page, that it currently publishes visible Current Openings cards on the page itself, and that it instructs candidates to apply via careers@lotuswireless.com. The verified public surface exposed one unique India opening during live review, so the scraper now extracts the visible first-party opening cards and uses the published careers email as the apply handoff.',
    },
  },
]

const loadModule = async (relativePath) => {
  try {
    return await import(relativePath)
  } catch {
    assert.fail(`Expected module at ${relativePath}`)
  }
}

for (const fixture of companyFixtures) {
  test(`${fixture.expected.companyName} local catalog matches the verified first-party contract`, async () => {
    const catalogModule = await loadModule(`../../scraper/${fixture.moduleDir}/catalog.js`)
    const scriptModule = await loadModule(`../../scraper/${fixture.moduleDir}/script.js`)
    const actualCatalog = catalogModule[fixture.exportName]

    assert.deepEqual(actualCatalog, {
      ...fixture.expected,
      modulePath: path.resolve(currentDir, '../../scraper', fixture.moduleDir, 'script.js'),
    })
    assert.equal(catalogModule.default, actualCatalog)
    assert.equal(scriptModule.PROVIDER_METADATA.source, actualCatalog.source)
    assert.equal(scriptModule.PROVIDER_METADATA.companyName, actualCatalog.companyName)
  })
}
