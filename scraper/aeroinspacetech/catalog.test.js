import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../../scraper-support/providers/index.js'

test('Aeroin SpaceTech is registered against its official site', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'aeroinspacetech')

  assert.ok(provider)
  assert.equal(provider.companyName, 'Aeroin SpaceTech')
  assert.equal(provider.companyCareerPage, 'https://www.aeroin.space/')
  assert.equal(provider.atsPlatform, 'official-company-site')
  assert.equal(provider.paginationStrategy, 'exact-official-homepage-response')
  assert.equal(provider.extractionStrategy, 'bounded-employer-publisher-and-scoped-access-evidence')
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.observedPublisherHttpStatus, 404)
  assert.equal(provider.observedCorporateApexHttpStatus, 404)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(provider.companyDomain, 'aeroin.space')
  assert.match(provider.modulePath, /aeroinspacetech[\\/]script\.js$/i)
})

test('Aeroin SpaceTech is runnable through the scraper provider catalog', () => {
  const scraper = buildScrapers().find((item) => item.name === 'aeroinspacetech')

  assert.ok(scraper)
  assert.equal(typeof scraper.run, 'function')
  assert.match(scraper.dryRunFile, /aeroinspacetech[\\/]jobs\.json$/)
})
