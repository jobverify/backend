import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { getScraperCatalog, hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const modulePath = path.resolve(currentDir, '../../scraper/perennialsystems/script.js')

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/perennialsystems/catalog.js')
  } catch {
    assert.fail('Expected Perennial Systems catalog module at ../../scraper/perennialsystems/catalog.js')
  }
}

test('Perennial Systems catalog records board-level evidence with cleanup disabled', async () => {
  const { PERENNIAL_SYSTEMS_CATALOG, default: defaultCatalog } = await loadCatalogModule()
  const provider = hydrateProviderCatalogEntry(PERENNIAL_SYSTEMS_CATALOG)

  assert.equal(defaultCatalog, PERENNIAL_SYSTEMS_CATALOG)
  assert.equal(provider.source, 'perennialsystems')
  assert.equal(provider.companyName, 'Perennial Systems')
  assert.equal(provider.companyCareerPage, 'https://perennialsys.com/careers/')
  assert.equal(provider.officialJobOpeningsPageUrl, 'https://perennialsys.com/job-openings')
  assert.equal(provider.atsPlatform, 'keka')
  assert.equal(provider.verifiedOn, '2026-12-29')
  assert.equal(provider.verifiedIndiaJobCount, 2)
  assert.match(provider.verifiedSurfaceSummary, /original May 2025 posting dates/)
  assert.equal(provider.modulePath, modulePath)
  const registered = getScraperCatalog().find(entry => entry.source === provider.source)
  assert.equal(registered.zeroResultPolicy, 'evidence-required')
  assert.equal(registered.verifiedInventoryStatus, 'complete-inventory')
  assert.equal(registered.verifiedIndiaJobCount, provider.verifiedIndiaJobCount)
  assert.equal(registered.lifecycleCleanupAllowed, false)
})

test('Perennial Systems exact backlog row resolves from the local provider metadata', async () => {
  const { PERENNIAL_SYSTEMS_CATALOG } = await loadCatalogModule()
  const report = generateCompanyCoverageReport({
    csvText: 'Perennial Systems\n',
    catalog: [hydrateProviderCatalogEntry(PERENNIAL_SYSTEMS_CATALOG)],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
})
