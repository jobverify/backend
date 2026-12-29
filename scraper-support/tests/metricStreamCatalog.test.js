import assert from 'node:assert/strict'
import test from 'node:test'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'

const loadMetricStreamCatalog = async () => {
  try {
    return await import('../../scraper/metricstream/catalog.js')
  } catch {
    assert.fail('Expected MetricStream catalog module at ../../scraper/metricstream/catalog.js')
  }
}

test('MetricStream catalog retains current scope holds and its historical recruitment evidence', async () => {
  const {
    METRICSTREAM_CATALOG,
    default: defaultCatalog,
  } = await loadMetricStreamCatalog()
  const legacy = METRICSTREAM_CATALOG.legacyRecruitmentVerification

  assert.equal(defaultCatalog, METRICSTREAM_CATALOG)
  assert.equal(METRICSTREAM_CATALOG.source, 'metricstream')
  assert.equal(METRICSTREAM_CATALOG.companyName, 'MetricStream')
  assert.equal(METRICSTREAM_CATALOG.officialBrandName, 'MetricStream')
  assert.equal(METRICSTREAM_CATALOG.adapter, 'script')
  assert.equal(METRICSTREAM_CATALOG.homepageUrl, 'https://www.metricstream.com/')
  assert.equal(
    METRICSTREAM_CATALOG.companyCareerPage,
    'https://www.metricstream.com/about-us/careers.htm',
  )
  assert.equal(METRICSTREAM_CATALOG.companyDomain, 'metricstream.com')
  assert.equal(METRICSTREAM_CATALOG.successFactorsCompanyToken, 'metricstre')
  assert.equal(
    METRICSTREAM_CATALOG.successFactorsBoardUrl,
    'https://career5.successfactors.eu/career?company=metricstre',
  )
  assert.equal(
    METRICSTREAM_CATALOG.successFactorsSearchUrl,
    'https://career5.successfactors.eu/career?company=metricstre&career_ns=job_listing_summary&navBarLevel=JOB_SEARCH&',
  )
  assert.equal(
    legacy.verifiedSampleJobUrl,
    'https://in.linkedin.com/jobs/view/delivery-manager-at-metricstream-4468518584',
  )
  assert.equal(legacy.atsPlatform, 'official-first-party-job-cards+employer-linkedin-partial+legacy-successfactors')
  assert.equal(METRICSTREAM_CATALOG.countryFilter, 'India')
  assert.equal(legacy.paginationStrategy, 'first-party-role-cards+partial-employer-linkedin-snapshot+legacy-successfactors-dwr')
  assert.equal(
    legacy.extractionStrategy,
    'verified-first-party-homepage+country-conflict-preserved+employer-linkedin-identity-country-jd-expiry+partial-india-subset+legacy-successfactors',
  )
  assert.equal(METRICSTREAM_CATALOG.parser, 'custom-script')
  assert.equal(METRICSTREAM_CATALOG.normalizationProfile, 'engineering-default')
  assert.match(legacy.verifiedOn, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(METRICSTREAM_CATALOG.verifiedOn, null)
  assert.equal(METRICSTREAM_CATALOG.verifiedSampleJobUrl, null)
  assert.equal(METRICSTREAM_CATALOG.sourceListingComplete, false)
  assert.equal(METRICSTREAM_CATALOG.sourceScopeComplete, false)
  assert.equal(METRICSTREAM_CATALOG.lifecycleCleanupAllowed, false)
  assert.equal(METRICSTREAM_CATALOG.verifiedPublicJobCount, null)
  assert.equal(METRICSTREAM_CATALOG.verifiedIndiaJobCount, null)
  assert.equal(METRICSTREAM_CATALOG.verifiedObservedIndiaSubsetCount, null)
  assert.equal(legacy.verifiedObservedIndiaSubsetCount, 1)
  assert.equal(METRICSTREAM_CATALOG.linkedinEmployerUrl, 'https://www.linkedin.com/company/metricstream')
  assert.equal(METRICSTREAM_CATALOG.linkedinJobsUrl, 'https://www.linkedin.com/company/metricstream/jobs')
  assert.equal(METRICSTREAM_CATALOG.dryRunFile, 'metricstream/jobs.json')
  assert.match(METRICSTREAM_CATALOG.verifiedSurfaceSummary, /listing\/detail country conflict and a mismatched title/i)
  assert.ok(legacy.verifiedSurfaceSummary.includes(legacy.verifiedOn))
  assert.match(legacy.verifiedSurfaceSummary, /partial.*India subset/i)
  assert.match(legacy.verifiedSurfaceSummary, /LinkedIn/i)
  assert.match(legacy.verifiedSurfaceSummary, /global.*unknown/i)
  assert.match(legacy.verifiedSurfaceSummary, /https:\/\/www\.metricstream\.com\//)
  assert.match(legacy.verifiedSurfaceSummary, /https:\/\/www\.metricstream\.com\/about-us\/careers\.htm/)
  assert.match(legacy.verifiedSurfaceSummary, /https:\/\/career5\.successfactors\.eu\/career\?company=metricstre/)
  assert.match(legacy.verifiedSurfaceSummary, /four first-party role cards/i)
  assert.match(legacy.verifiedSurfaceSummary, /conflicting country scope/i)
  assert.match(legacy.verifiedSurfaceSummary, /head-of-services/i)
  assert.match(METRICSTREAM_CATALOG.modulePath, /metricstream[\\/]script\.js$/i)
})

test('MetricStream backlog matching works directly from the local catalog metadata', async () => {
  const { METRICSTREAM_CATALOG } = await loadMetricStreamCatalog()

  const report = generateCompanyCoverageReport({
    csvText: 'MetricStream,\n',
    catalog: [METRICSTREAM_CATALOG],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['MetricStream', 'metricstream', 'MetricStream']],
  )
})
