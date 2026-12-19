import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'

import companyAliases from '../providers/companyAliases.json' with { type: 'json' }
import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const modulePath = path.resolve(currentDir, '../../scraper/e2logysoftwaresolutions/script.js')

const loadCatalogModule = async () => import('../../scraper/e2logysoftwaresolutions/catalog.js')

test('E2logy Software Solutions local catalog describes current native Zoho extraction with explicit runtime and scope holds', async () => {
  const { E2LOGY_SOFTWARE_SOLUTIONS_CATALOG, default: defaultCatalog } = await loadCatalogModule()
  const provider = hydrateProviderCatalogEntry(E2LOGY_SOFTWARE_SOLUTIONS_CATALOG)

  assert.equal(defaultCatalog, E2LOGY_SOFTWARE_SOLUTIONS_CATALOG)
  assert.equal(provider.source, 'e2logysoftwaresolutions')
  assert.equal(provider.companyName, 'E2logy Software Solutions')
  assert.equal(provider.companyCareerPage, 'https://e2logy.com/careers')
  assert.equal(provider.companyDomain, 'e2logy.com')
  assert.equal(provider.atsPlatform, 'zoho-recruit')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'first-party-position-cards+full-native-role-and-listing-opening-closing-reconciliation')
  assert.equal(
    provider.extractionStrategy,
    'first-party-role-links+complete-native-zoho-literal-records-as-data',
  )
  assert.equal(provider.modulePath, modulePath)
  assert.match(provider.verifiedSurfaceSummary, /Zoho Recruit/i)
  assert.equal(provider.verifiedOn, null)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.requiresRuntimeVerification, true)
  for (const field of ['runtimeVerified', 'sourceScopeComplete', 'sourceListingComplete', 'lifecycleCleanupAllowed']) assert.equal(provider[field], false)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'E2logy Software Solutions'), false)
})

test('E2logy preserves October empty-state verification as historical and aligns only its own registry metadata', async () => {
  const { E2LOGY_SOFTWARE_SOLUTIONS_CATALOG: current, LEGACY_E2LOGY_SOFTWARE_SOLUTIONS_CATALOG: legacy } = await loadCatalogModule()
  assert.equal(legacy.atsPlatform, 'official-company-careers')
  assert.equal(legacy.verifiedOn, '2026-10-08')
  assert.match(legacy.verifiedSurfaceSummary, /October 8, 2026/i)
  assert.match(legacy.verifiedSurfaceSummary, /No current openings/i)
  const fields = ['atsPlatform', 'paginationStrategy', 'extractionStrategy', 'verifiedOn', 'verifiedSurfaceSummary']
  assert.deepEqual(current.legacyRecruitmentVerification, Object.fromEntries(fields.map(key => [key, legacy[key]])))
  const rows = JSON.parse(readFileSync(new URL('../providers/customProviders.json', import.meta.url), 'utf8').replace(/^\uFEFF/, ''))
  const own = rows.filter(row => row.source === 'e2logysoftwaresolutions')
  assert.equal(own.length, 1)
  for (const field of [...fields, 'legacyRecruitmentVerification', 'verifiedPublicJobCount', 'verifiedIndiaJobCount',
    'requiresRuntimeVerification', 'runtimeVerified', 'sourceScopeComplete', 'sourceListingComplete', 'lifecycleCleanupAllowed']) assert.deepEqual(own[0][field], current[field])
})

test('E2logy Software Solutions backlog row matches directly from local provider metadata', async () => {
  const { E2LOGY_SOFTWARE_SOLUTIONS_CATALOG } = await loadCatalogModule()
  const report = generateCompanyCoverageReport({
    csvText: 'E2logy Software Solutions\n',
    catalog: [hydrateProviderCatalogEntry(E2LOGY_SOFTWARE_SOLUTIONS_CATALOG)],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
})

test('E2logy Software Solutions local provider stays script-runner compatible', async () => {
  const { E2LOGY_SOFTWARE_SOLUTIONS_CATALOG } = await loadCatalogModule()
  const provider = hydrateProviderCatalogEntry(E2LOGY_SOFTWARE_SOLUTIONS_CATALOG)
  const module = await import(pathToFileURL(provider.modulePath).href)

  assert.equal(typeof module.run, 'function')
  assert.match(provider.dryRunFile, /e2logysoftwaresolutions[\\/]jobs\.json$/i)
})
