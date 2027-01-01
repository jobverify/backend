import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { getScraperCatalog, hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const modulePath = path.resolve(currentDir, '../../scraper/ncsitechnologiespvtltd/script.js')

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/ncsitechnologiespvtltd/catalog.js')
  } catch {
    assert.fail('Expected NCSI Technologies Pvt Ltd catalog module at ../../scraper/ncsitechnologiespvtltd/catalog.js')
  }
}

const buildProvider = (catalogEntry) => hydrateProviderCatalogEntry({
  ...catalogEntry,
  modulePath,
})

test('NCSI Technologies Pvt Ltd delegates to the official India recruiting inventory', async () => {
  const { NCSI_TECHNOLOGIES_PVT_LTD_CATALOG, default: defaultCatalog } = await loadCatalogModule()
  const provider = buildProvider(NCSI_TECHNOLOGIES_PVT_LTD_CATALOG)

  assert.equal(defaultCatalog, NCSI_TECHNOLOGIES_PVT_LTD_CATALOG)
  assert.equal(provider.source, 'ncsitechnologiespvtltd')
  assert.equal(provider.companyName, 'NCSI Technologies Pvt Ltd')
  assert.equal(provider.officialBrandName, 'NCS India')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.homepageUrl, 'https://www.ncs.co/en-in/')
  assert.equal(provider.companyCareerPage, 'https://www.ncs.co/en-in/careers/')
  assert.equal(provider.jobsBoardUrl, 'https://careers.in.ncs-i.com/ncsi/jobslist')
  assert.equal(provider.atsPlatform, 'zwayam')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'delegated-official-ncs-india-inventory')
  assert.equal(provider.extractionStrategy, 'official-india-office-identity-and-ncs-native-role-details')
  assert.equal(provider.companyDomain, 'ncs.co')
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.equal(provider.verifiedInventoryStatus, 'complete-configured-india-roster')
  assert.equal(provider.latestPublicInventoryCheck.configuredIndiaBoardComplete, true)
  assert.equal(provider.sourceScopeComplete, false)
  assert.deepEqual(provider.inventoryDelegation.sources, ['ncs'])
  assert.equal(provider.inventoryDelegation.preservesChildSourceAndCompany, true)
  assert.equal(provider.modulePath, modulePath)
})

test('the effective NCS and NCSI entries report verified coverage of the shared India board', () => {
  const catalog = getScraperCatalog()
  for (const source of ['ncs', 'ncsitechnologiespvtltd']) {
    const provider = catalog.find(item => item.source === source)

    assert.equal(provider.zeroResultPolicy, 'evidence-required')
    assert.equal(provider.verifiedInventoryStatus, 'complete-configured-india-roster')
    assert.equal(provider.sourceScopeComplete, false)
    assert.equal(provider.lifecycleCleanupAllowed, false)
  }
})

test('NCSI Technologies Pvt Ltd exact backlog row resolves from the local provider contract', async () => {
  const { NCSI_TECHNOLOGIES_PVT_LTD_CATALOG } = await loadCatalogModule()
  const report = generateCompanyCoverageReport({
    csvText: 'NCSI Technologies Pvt Ltd\n',
    catalog: [buildProvider(NCSI_TECHNOLOGIES_PVT_LTD_CATALOG)],
    aliasMap: {},
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
})
