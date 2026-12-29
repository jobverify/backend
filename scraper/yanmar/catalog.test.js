import assert from 'node:assert/strict'
import test from 'node:test'

import { generateCompanyCoverageReport } from '../../scraper-support/providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog } from '../../scraper-support/providers/index.js'

test('YANMAR registers the published global JobsApp data delegation and distinct board scope', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'yanmar')

  assert.ok(provider)
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyName, 'YANMAR')
  assert.equal(provider.companyCareerPage, 'https://www.yanmar.com/global/career/jobs/')
  assert.equal(provider.atsPlatform, 'first-party-sanity-jobs-board')
  assert.equal(provider.countryFilter, 'Global')
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.paginationStrategy, 'native-sanity-country-facets-and-pages')
  assert.equal(provider.extractionStrategy, 'verified-first-party-jobsapp+published-sanity-queries+role-article-reconciliation')
  assert.equal(provider.verifiedOn, '2026-12-28')
  assert.match(provider.verifiedSurfaceSummary, /16 total rows, four India rows and zero Japan rows/)
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.companyDomain, 'yanmar.com')
  assert.match(provider.modulePath, /yanmar[\\/]script\.js$/i)
})

test('YANMAR resolves through company coverage to the exact-name provider', () => {
  const report = generateCompanyCoverageReport({
    csvText: 'YANMAR,\n',
    catalog: getScraperCatalog(),
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['YANMAR', 'yanmar', 'YANMAR']],
  )

  const scraper = buildScrapers().find((item) => item.name === 'yanmar')

  assert.ok(scraper)
  assert.equal(typeof scraper.run, 'function')
  assert.equal(scraper.provider.source, 'yanmar')
  assert.equal(scraper.provider.companyCareerPage, 'https://www.yanmar.com/global/career/jobs/')
  assert.match(scraper.dryRunFile, /yanmar[\\/]jobs\.json$/i)
})
