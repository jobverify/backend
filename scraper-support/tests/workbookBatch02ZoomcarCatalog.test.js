import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('Zoomcar is registered with its current employer declaration and unknown vacancy totals', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'zoomcar')
  const scraper = buildScrapers().find((item) => item.name === 'zoomcar')

  assert.ok(provider)
  assert.ok(scraper)

  assert.equal(provider.companyName, 'ZoomCar')
  assert.equal(provider.companyCareerPage, 'https://www.zoomcar.com/careers')
  assert.equal(provider.companyDomain, 'zoomcar.com')
  assert.equal(provider.atsPlatform, 'official-careers-declared-employer-handoff')
  assert.equal(
    provider.paginationStrategy,
    'paired-first-party-careers-and-exact-declared-employer-handoff',
  )
  assert.equal(
    provider.extractionStrategy,
    'current-employer-careers-declaration-and-typed-public-jobs-access-hold',
  )
  assert.equal(provider.verifiedOn, '2026-12-29')
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.match(provider.modulePath, /[\\/]zoomcar[\\/]script\.js$/i)
  assert.match(provider.verifiedSurfaceSummary, /active Join Us declaration/i)
  assert.match(provider.verifiedSurfaceSummary, /HTTP 429/i)

  assert.equal(scraper.provider.modulePath, provider.modulePath)
})
