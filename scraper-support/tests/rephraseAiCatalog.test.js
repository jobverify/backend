import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const modulePath = path.resolve(currentDir, '../../scraper/rephraseai/script.js')

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/rephraseai/catalog.js')
  } catch {
    assert.fail('Expected Rephrase.ai catalog module at ../../scraper/rephraseai/catalog.js')
  }
}

test('Rephrase.ai local catalog captures the verified empty first-party Careers publisher', async () => {
  const {
    REPHRASE_AI_CATALOG,
    VERIFIED_SURFACE_SUMMARY,
    default: defaultCatalog,
  } = await loadCatalogModule()

  assert.equal(defaultCatalog, REPHRASE_AI_CATALOG)
  assert.equal(REPHRASE_AI_CATALOG.source, 'rephraseai')
  assert.equal(REPHRASE_AI_CATALOG.companyName, 'Rephrase.ai')
  assert.equal(REPHRASE_AI_CATALOG.officialBrandName, 'Rephrase AI')
  assert.equal(REPHRASE_AI_CATALOG.adapter, 'script')
  assert.equal(REPHRASE_AI_CATALOG.modulePath, modulePath)
  assert.equal(REPHRASE_AI_CATALOG.dryRunFile, 'rephraseai/jobs.json')
  assert.equal(REPHRASE_AI_CATALOG.officialHomepageUrl, 'https://www.rephraseai.com/')
  assert.equal(REPHRASE_AI_CATALOG.aboutPageUrl, 'https://www.rephraseai.com/about')
  assert.equal(REPHRASE_AI_CATALOG.companyCareerPage, 'https://www.rephraseai.com/careers')
  assert.equal(REPHRASE_AI_CATALOG.jobsPageUrl, 'https://www.rephraseai.com/jobs')
  assert.equal(REPHRASE_AI_CATALOG.companyDomain, 'rephraseai.com')
  assert.equal(REPHRASE_AI_CATALOG.atsPlatform, 'official-company-careers')
  assert.equal(REPHRASE_AI_CATALOG.countryFilter, 'India')
  assert.equal(REPHRASE_AI_CATALOG.paginationStrategy, 'matched-first-party-careers-reads')
  assert.equal(
    REPHRASE_AI_CATALOG.extractionStrategy,
    'verified-current-employer-declaration+visible-publisher-vacancy-status',
  )
  assert.equal(REPHRASE_AI_CATALOG.parser, 'custom-script')
  assert.equal(REPHRASE_AI_CATALOG.normalizationProfile, 'engineering-default')
  assert.equal(REPHRASE_AI_CATALOG.verifiedOn, '2026-12-29')
  assert.equal(REPHRASE_AI_CATALOG.configuredCareersCount, 0)
  assert.equal(REPHRASE_AI_CATALOG.verifiedPublicJobCount, null)
  assert.equal(REPHRASE_AI_CATALOG.verifiedIndiaJobCount, null)
  assert.equal(REPHRASE_AI_CATALOG.lifecycleCleanupAllowed, false)
  assert.equal(REPHRASE_AI_CATALOG.verifiedSurfaceSummary, VERIFIED_SURFACE_SUMMARY)
  assert.match(VERIFIED_SURFACE_SUMMARY, /December 29, 2026/i)
  assert.match(VERIFIED_SURFACE_SUMMARY, /No open roles right now/i)
  assert.match(VERIFIED_SURFACE_SUMMARY, /Wider company and India totals remain unknown/i)
})
