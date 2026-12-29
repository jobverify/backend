import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('getScraperCatalog includes the exact Perfios Darwinbox handoff and its current access hold', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'perfios')

  assert.ok(provider)
  assert.equal(provider.companyName, 'Perfios')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.atsPlatform, 'darwinbox')
  assert.equal(provider.companyCareerPage, 'https://perfios.ai/careers/')
  assert.equal(provider.companyDomain, 'perfios.ai')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'reviewed-public-native-contract')
  assert.equal(provider.extractionStrategy, 'verified-first-party-careers+reviewed-darwinbox-native+site-access-hold')
  assert.match(provider.modulePath, /perfios[\\/]script\.js$/i)
  assert.equal(provider.verifiedOn, '2026-12-29')
  assert.match(provider.verifiedSurfaceSummary, /HTTP 200 Perfios placeholder with an active Cloudflare challenge precursor/)
  assert.match(provider.verifiedSurfaceSummary, /India and company-wide vacancy totals remain unknown/)
})

test('buildScrapers exposes Perfios through the existing runner contract', () => {
  const scraper = buildScrapers().find((item) => item.name === 'perfios')

  assert.ok(scraper)
  assert.equal(typeof scraper.run, 'function')
  assert.equal(scraper.provider.source, 'perfios')
  assert.match(scraper.dryRunFile, /perfios[\\/]jobs\.json$/i)
})
