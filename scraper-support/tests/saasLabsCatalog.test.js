import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('SaaS Labs source follows its current AtomsAI publisher and renamed Kula tenant', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'saaslabs')

  assert.ok(provider)
  assert.equal(provider.companyName, 'AtomsAI')
  assert.equal(provider.companyCareerPage, 'https://atomsai.com/company/careers')
  assert.equal(provider.officialJobsBoardUrl, 'https://careers.kula.ai/atomsai?jobs=true')
  assert.equal(provider.atsPlatform, 'kula')
  assert.equal(provider.companyDomain, 'atomsai.com')
  assert.equal(provider.parser, 'custom-script')
  assert.match(provider.modulePath, /saaslabs[\\/]script\.js$/i)
})

test('SaaS Labs is runnable through the scraper provider catalog', () => {
  const scraper = buildScrapers().find((item) => item.name === 'saaslabs')

  assert.ok(scraper)
  assert.equal(typeof scraper.run, 'function')
  assert.match(scraper.dryRunFile, /saaslabs[\\/]jobs\.json$/)
})

