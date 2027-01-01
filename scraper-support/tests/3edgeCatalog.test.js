import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildScrapers,
  getScraperCatalog,
} from '../providers/index.js'

test('getScraperCatalog uses the Chennai 3Edge Solutions publisher and requires vacancy evidence', () => {
  const catalog = getScraperCatalog()
  const provider = catalog.find((item) => item.source === '3edge')

  assert.ok(provider)
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.atsPlatform, 'official-company-site')
  assert.equal(provider.companyCareerPage, 'https://www.3edge.in/')
  assert.equal(provider.companyDomain, '3edge.in')
  assert.equal(provider.publisherEmployerRelationshipVerified, true)
  assert.equal(provider.zeroResultPolicy, 'coverage-gap')
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.parser, 'custom-script')
  assert.match(provider.modulePath, /3edge[\\/]script\.js$/i)
})

test('buildScrapers exposes a runnable 3Edge Solutions scraper without changing the runner contract', () => {
  const scrapers = buildScrapers()
  const provider = scrapers.find((scraper) => scraper.name === '3edge')

  assert.ok(provider)
  assert.equal(typeof provider.run, 'function')
  assert.equal(provider.provider.adapter, 'script')
  assert.equal(provider.provider.parser, 'custom-script')
  assert.equal(provider.provider.companyCareerPage, 'https://www.3edge.in/')
})
