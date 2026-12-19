import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'

import companyAliases from '../providers/companyAliases.json' with { type: 'json' }
import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const liciousModulePath = path.resolve(currentDir, '../../scraper/licious/script.js')

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/licious/catalog.js')
  } catch {
    assert.fail('Expected Licious catalog module at ../../scraper/licious/catalog.js')
  }
}

const loadScriptModule = async () => {
  try {
    return await import('../../scraper/licious/script.js')
  } catch {
    assert.fail('Expected Licious scraper module at ../../scraper/licious/script.js')
  }
}

test('Licious local catalog describes its current MyNextHire migration', async () => {
  const { LICIOUS_CATALOG } = await loadCatalogModule()
  const licious = await loadScriptModule()
  const provider = hydrateProviderCatalogEntry(LICIOUS_CATALOG)
  assert.equal(provider.source, 'licious')
  assert.equal(provider.companyName, 'Licious')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyCareerPage, 'https://www.licious.in/careers')
  assert.equal(provider.officialCareersHandoffUrl, 'https://www.licious.in/careers/jobs')
  assert.equal(provider.publicPortalUrl, 'https://licious.mynexthire.com/employer/jobs/careers')
  assert.equal(provider.companyDomain, 'licious.in')
  assert.equal(provider.atsPlatform, 'mynexthire')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.equal(provider.verifiedOn, null)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.requiresRuntimeVerification, true)
  for (const field of ['runtimeVerified', 'sourceScopeComplete', 'sourceListingComplete', 'lifecycleCleanupAllowed']) assert.equal(provider[field], false)
  assert.equal(provider.modulePath, liciousModulePath)
  assert.match(provider.verifiedSurfaceSummary, /1163/)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'Licious'), false)
  assert.equal(licious.PROVIDER_METADATA, LICIOUS_CATALOG)
})

test('Licious preserves historical verification separately and aligns its own registry metadata', async () => {
  const { LICIOUS_CATALOG: current, LEGACY_LICIOUS_CATALOG: legacy } = await loadCatalogModule()
  assert.equal(legacy.verifiedOn, '2026-10-26')
  assert.match(legacy.verifiedSurfaceSummary, /October 26, 2026/)
  const fields = ['atsPlatform', 'paginationStrategy', 'extractionStrategy', 'verifiedOn', 'verifiedSurfaceSummary']
  assert.deepEqual(current.legacyRecruitmentVerification, Object.fromEntries(fields.map(key => [key, legacy[key]])))
  const rows = JSON.parse(readFileSync(new URL('../providers/customProviders.json', import.meta.url), 'utf8').replace(/^\uFEFF/, ''))
  const own = rows.filter(row => row.source === 'licious')
  assert.equal(own.length, 1)
  assert.equal(own[0].legacyRecruitmentVerification.verifiedOn, '2026-11-13')
  assert.equal(own[0].legacyRecruitmentVerification.atsPlatform, 'mynexthire')
  assert.equal(own[0].legacyRecruitmentVerification.paginationStrategy, 'full-unfiltered-native-array-all-details-publication-events-and-closing-reconciliation')
  for (const field of [...fields, 'verifiedPublicJobCount', 'verifiedIndiaJobCount',
    'requiresRuntimeVerification', 'runtimeVerified', 'sourceScopeComplete', 'sourceListingComplete', 'lifecycleCleanupAllowed']) assert.deepEqual(own[0][field], current[field])
})

test('Licious backlog row matches directly from the local catalog without alias churn', async () => {
  const { LICIOUS_CATALOG } = await loadCatalogModule()
  const report = generateCompanyCoverageReport({
    csvText: 'Licious\n',
    catalog: [hydrateProviderCatalogEntry(LICIOUS_CATALOG)],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Licious', 'licious', 'Licious']],
  )
})
