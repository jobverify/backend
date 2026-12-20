import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('BluSmart is wired to a bounded configured entry with unknown employer inventory', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'blusmart')
  const scraper = buildScrapers().find((item) => item.name === 'blusmart')

  assert.ok(provider)
  assert.ok(scraper)

  assert.equal(provider.companyName, 'BluSmart')
  assert.equal(provider.companyCareerPage, 'https://blusmart.com/')
  assert.equal(provider.companyDomain, 'blusmart.com')
  assert.equal(provider.atsPlatform, 'configured-entry-employer-authority-unqualified')
  assert.equal(
    provider.paginationStrategy,
    'single-configured-entry-no-redirect-following',
  )
  assert.equal(
    provider.extractionStrategy,
    'bounded-native-entry;terminal-metadata-retained;unknown-employer-inventory',
  )
  assert.equal(provider.verifiedOn, null)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.match(provider.modulePath, /[\\/]blusmart[\\/]script\.js$/i)
  assert.match(provider.verifiedSurfaceSummary, /domain-sale destination/i)
  assert.match(provider.verifiedSurfaceSummary, /cannot establish company zero/i)

  assert.equal(scraper.provider.modulePath, provider.modulePath)
})
