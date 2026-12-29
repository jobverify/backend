import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../../scraper-support/providers/index.js'
import companyAliases from '../../scraper-support/providers/companyAliases.json' with { type: 'json' }

test('Suyati Technologies uses the verified Milestone publisher handoff with unknown vacancy totals', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'suyatitechnologies')

  assert.ok(provider)
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyName, 'Suyati Technologies')
  assert.equal(provider.companyCareerPage, 'https://suyati.com/')
  assert.equal(provider.atsPlatform, 'official-milestone-publisher-handoff')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'exact-suyati-to-milestone-publisher-redirect')
  assert.equal(
    provider.extractionStrategy,
    'current-milestone-publisher-access-and-suyati-employer-scope-hold',
  )
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.companyDomain, 'suyati.com')
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.match(provider.modulePath, /suyatitechnologies[\\/]script\.js$/i)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'Suyati Technologies'), false)
})

test('Suyati Technologies is runnable through the provider catalog', () => {
  const scraper = buildScrapers().find((item) => item.name === 'suyatitechnologies')

  assert.ok(scraper)
  assert.equal(typeof scraper.run, 'function')
  assert.equal(scraper.provider.source, 'suyatitechnologies')
  assert.match(scraper.dryRunFile, /suyatitechnologies[\\/]jobs\.json$/i)
})
