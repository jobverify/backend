import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('getScraperCatalog records the current SonataOne candidate-v2 handoff', () => {
  const catalog = getScraperCatalog()
  const sonata = catalog.find((provider) => provider.source === 'sonata')

  assert.ok(sonata)
  assert.equal(sonata.adapter, 'script')
  assert.equal(sonata.atsPlatform, 'darwinbox')
  assert.match(sonata.companyCareerPage, /sonata-software\.com\/careers/i)
  assert.equal(sonata.officialCareersHandoffUrl, 'https://sonataone.darwinbox.in/ms/candidatev2/main/careers/home')
  assert.equal(sonata.authoritativeCurrentPublication, true)
  assert.equal(sonata.companyDomain, 'sonata-software.com')
  assert.equal(sonata.parser, 'custom-script')
  assert.match(sonata.modulePath, /sonata[\\/]script\.js$/i)
})

test('buildScrapers exposes a runnable Sonata script scraper without changing the runner contract', () => {
  const scrapers = buildScrapers()
  const sonata = scrapers.find((scraper) => scraper.name === 'sonata')

  assert.ok(sonata)
  assert.equal(typeof sonata.run, 'function')
  assert.equal(sonata.provider.adapter, 'script')
  assert.equal(sonata.provider.parser, 'custom-script')
  assert.match(sonata.provider.companyCareerPage, /sonata-software\.com\/careers/i)
  assert.equal(sonata.provider.officialCareersHandoffUrl, 'https://sonataone.darwinbox.in/ms/candidatev2/main/careers/home')
})
