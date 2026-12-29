import assert from 'node:assert/strict'
import test from 'node:test'

import companyAliases from '../../scraper-support/providers/companyAliases.json' with { type: 'json' }
import { generateCompanyCoverageReport } from '../../scraper-support/providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog } from '../../scraper-support/providers/index.js'

test('Grafana Labs is registered against its verified first-party careers page and Greenhouse feed', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'grafanalabs')

  assert.ok(provider, 'Expected Grafana Labs provider to be registered in apiPortalProviders.json')
  assert.equal(provider.adapter, 'apiPortal')
  assert.equal(provider.companyName, 'Grafana Labs')
  assert.equal(provider.companyCareerPage, 'https://grafana.com/careers/')
  assert.equal(provider.companyDomain, 'grafana.com')
  assert.equal(provider.atsPlatform, 'greenhouse')
  assert.equal(provider.paginationStrategy, 'single-page')
  assert.equal(provider.extractionStrategy, 'api')
  assert.equal(provider.parser, 'api-portal')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.bindingEvidence.officialURL, provider.companyCareerPage)
  assert.equal(provider.bindingEvidence.httpStatus, 200)
  assert.deepEqual(provider.bindingEvidence.matchedLinks, ['https://job-boards.greenhouse.io/grafanalabs?pg=careers&plcmt=footer-btn-1'])
  assert.equal(provider.verifiedInventoryStatus, 'unverified')
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'Grafana Labs'), false)
})

test('Grafana Labs matches company coverage directly from provider metadata', () => {
  const report = generateCompanyCoverageReport({
    csvText: 'Grafana Labs,\n',
    catalog: getScraperCatalog(),
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Grafana Labs', 'grafanalabs', 'Grafana Labs']],
  )
})

test('Grafana Labs is runnable through the scraper provider catalog', () => {
  const scraper = buildScrapers().find((item) => item.name === 'grafanalabs')

  assert.ok(scraper, 'Expected buildScrapers() to return the Grafana Labs scraper')
  assert.equal(typeof scraper.run, 'function')
  assert.equal(scraper.provider.source, 'grafanalabs')
  assert.equal(scraper.provider.companyCareerPage, 'https://grafana.com/careers/')
  assert.match(scraper.dryRunFile, /grafanalabs[\\/]jobs\.json$/i)
})
