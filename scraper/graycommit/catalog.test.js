import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../../scraper-support/providers/index.js'

test('Graycommit is registered against its official careers page', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'graycommit')

  assert.ok(provider)
  assert.equal(provider.companyName, 'Graycommit')
  assert.equal(provider.officialBrandName, 'Graycommit')
  assert.equal(provider.companyCareerPage, 'https://www.graycommit.com/careers')
  assert.equal(provider.homepageUrl, 'https://graycommit.com/')
  assert.equal(provider.redirectHomepageUrl, 'https://www.graycommit.com/')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.atsPlatform, 'official-company-site-no-public-careers')
  assert.equal(provider.paginationStrategy, 'verified-careers-redirect-plus-canonical-product-site')
  assert.equal(
    provider.extractionStrategy,
    'exact-careers-redirect+verified-product-publisher+inventory-hold',
  )
  assert.equal(provider.companyDomain, 'graycommit.com')
  assert.equal(provider.verifiedOn, '2026-12-29')
  assert.equal(provider.verifiedPublicJobCount, undefined)
  assert.equal(provider.verifiedIndiaJobCount, undefined)
  assert.match(provider.verifiedSurfaceSummary, /HTTP 307/i)
  assert.match(provider.verifiedSurfaceSummary, /Ritlo Technologies Private Limited/i)
  assert.match(provider.verifiedSurfaceSummary, /India and company-wide vacancy totals remain unknown/i)
  assert.equal(provider.parser, 'custom-script')
  assert.match(provider.modulePath, /graycommit[\\/]script\.js$/i)
})

test('Graycommit is runnable through the scraper provider catalog', () => {
  const scraper = buildScrapers().find((item) => item.name === 'graycommit')

  assert.ok(scraper)
  assert.equal(typeof scraper.run, 'function')
  assert.match(scraper.dryRunFile, /graycommit[\\/]jobs\.json$/i)
})
