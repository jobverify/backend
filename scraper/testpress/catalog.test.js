import assert from 'node:assert/strict'
import test from 'node:test'

import companyAliases from '../../scraper-support/providers/companyAliases.json' with { type: 'json' }
import { generateCompanyCoverageReport } from '../../scraper-support/providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog } from '../../scraper-support/providers/index.js'

test('Testpress registration records the current first-party intake and retains the legal-name alias', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'testpress')

  assert.ok(provider)
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyName, 'Testpress Tech Labs')
  assert.equal(provider.companyCareerPage, 'https://testpress.tech/careers/')
  assert.equal(provider.atsPlatform, 'official-company-careers-nonlisting')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.paginationStrategy, 'declared-first-party-careers-page')
  assert.equal(provider.extractionStrategy, 'verified-canonical-employer+software-developer-intake-coverage-hold')
  assert.equal(provider.verifiedOn, '2026-12-28')
  assert.match(provider.verifiedSurfaceSummary, /Software Developer intake/)
  assert.match(provider.verifiedSurfaceSummary, /role location, posting date, application availability and company-wide totals are unverified/)
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.companyDomain, 'testpress.tech')
  assert.match(provider.modulePath, /testpress[\\/]script\.js$/i)
  assert.equal(companyAliases['Testpress Tech Labs LLP'], 'testpress')
})

test('Testpress coverage resolves the official name and LLP alias to the same provider', () => {
  const report = generateCompanyCoverageReport({
    csvText: 'Testpress Tech Labs LLP,\nTestpress Tech Labs,\n',
    catalog: getScraperCatalog(),
  })

  assert.equal(report.matchedCount, 2)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [
      ['Testpress Tech Labs LLP', 'testpress', 'Testpress Tech Labs'],
      ['Testpress Tech Labs', 'testpress', 'Testpress Tech Labs'],
    ],
  )

  const scraper = buildScrapers().find((item) => item.name === 'testpress')

  assert.ok(scraper)
  assert.equal(typeof scraper.run, 'function')
  assert.equal(scraper.provider.source, 'testpress')
  assert.equal(scraper.provider.companyCareerPage, 'https://testpress.tech/careers/')
  assert.match(scraper.dryRunFile, /testpress[\\/]jobs\.json$/i)
})
