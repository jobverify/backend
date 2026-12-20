import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('APISero is wired to bounded declared parent publications with explicit inventory holds', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'apisero')
  const scraper = buildScrapers().find((item) => item.name === 'apisero')

  assert.ok(provider)
  assert.ok(scraper)

  assert.equal(provider.companyName, 'APISero')
  assert.equal(provider.companyCareerPage, 'https://apisero.com/')
  assert.equal(provider.companyDomain, 'apisero.com')
  assert.equal(provider.atsPlatform, 'declared-parent-recruitment-publication')
  assert.equal(
    provider.paginationStrategy,
    'two-literal-redirects-parent-about-and-declared-careers',
  )
  assert.equal(
    provider.extractionStrategy,
    'bounded-native-parent-handoff;original-publications;exact-source-inventory-unqualified',
  )
  assert.equal(provider.verifiedOn, null)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.match(provider.modulePath, /[\\/]apisero[\\/]script\.js$/i)
  assert.match(provider.verifiedSurfaceSummary, /https:\/\/apisero\.com\//i)
  assert.match(provider.verifiedSurfaceSummary, /not a verified zero/i)
  assert.match(provider.verifiedSurfaceSummary, /NTT DATA/i)

  assert.equal(scraper.provider.modulePath, provider.modulePath)
})
