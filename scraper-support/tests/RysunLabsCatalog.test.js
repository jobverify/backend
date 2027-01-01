import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import companyAliases from '../providers/companyAliases.json' with { type: 'json' }
import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { getScraperCatalog, hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const modulePath = path.resolve(currentDir, '../../scraper/rysunlabs/script.js')

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/rysunlabs/catalog.js')
  } catch {
    assert.fail('Expected Rysun Labs catalog module at ../../scraper/rysunlabs/catalog.js')
  }
}

const loadScriptModule = async () => {
  try {
    return await import('../../scraper/rysunlabs/script.js')
  } catch {
    assert.fail('Expected Rysun Labs scraper module at ../../scraper/rysunlabs/script.js')
  }
}

test('Rysun Labs catalog registers the verified first-party India board', async () => {
  const { RYSUN_LABS_CATALOG, default: defaultCatalog } = await loadCatalogModule()
  const rysun = await loadScriptModule()
  const provider = hydrateProviderCatalogEntry(RYSUN_LABS_CATALOG)

  assert.equal(defaultCatalog, RYSUN_LABS_CATALOG)
  assert.equal(provider.source, 'rysunlabs')
  assert.equal(provider.companyName, 'Rysun Labs')
  assert.equal(provider.officialBrandName, 'Rysun Labs')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.homepageUrl, 'https://www.rysun.com/')
  assert.equal(provider.companyCareerPage, 'https://www.rysun.com/current-openings/')
  assert.equal(provider.observedPublicJobsUrl, provider.companyCareerPage)
  assert.equal(provider.companyDomain, 'rysun.com')
  assert.equal(provider.atsPlatform, 'first-party-wordpress-openings')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'paired-full-HTML-rosters-with-local-worksite-filter')
  assert.equal(
    provider.extractionStrategy,
    'employer-declared-board+matched-role-cards-and-panels+first-party-worksite-verification',
  )
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.verifiedOn, '2026-12-30')
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(provider.latestPublicInventoryCheck.verifiedIndiaRoles, 6)
  const registered = getScraperCatalog().find(entry => entry.source === 'rysunlabs')
  assert.equal(registered.companyCareerPage, provider.companyCareerPage)
  assert.equal(registered.zeroResultPolicy, provider.zeroResultPolicy)
  assert.deepEqual(registered.latestPublicInventoryCheck, provider.latestPublicInventoryCheck)
  assert.equal(provider.modulePath, modulePath)
  assert.match(provider.verifiedSurfaceSummary, /six India postings/)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'Rysun Labs'), false)

  assert.equal(rysun.PROVIDER_METADATA.source, RYSUN_LABS_CATALOG.source)
  assert.equal(rysun.PROVIDER_METADATA.observedPublicJobsUrl, RYSUN_LABS_CATALOG.observedPublicJobsUrl)
})

test('Rysun Labs exact backlog row resolves from the local provider contract', async () => {
  const { RYSUN_LABS_CATALOG } = await loadCatalogModule()
  const report = generateCompanyCoverageReport({
    csvText: 'Rysun Labs\n',
    catalog: [hydrateProviderCatalogEntry(RYSUN_LABS_CATALOG)],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Rysun Labs', 'rysunlabs', 'Rysun Labs']],
  )
})
