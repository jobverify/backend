import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { getScraperCatalog, hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const modulePath = path.resolve(currentDir, '../../scraper/tekfridayprocessingsolutions/script.js')

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/tekfridayprocessingsolutions/catalog.js')
  } catch {
    assert.fail('Expected TekFriday Processing Solutions catalog module at ../../scraper/tekfridayprocessingsolutions/catalog.js')
  }
}

test('TekFriday Processing Solutions catalogs bind the reviewed Zoho Recruit tenant', async () => {
  const { TEKFRIDAY_PROCESSING_SOLUTIONS_CATALOG, default: defaultCatalog } = await loadCatalogModule()
  const provider = hydrateProviderCatalogEntry(TEKFRIDAY_PROCESSING_SOLUTIONS_CATALOG)

  assert.equal(defaultCatalog, TEKFRIDAY_PROCESSING_SOLUTIONS_CATALOG)
  assert.equal(provider.source, 'tekfridayprocessingsolutions')
  assert.equal(provider.companyName, 'TekFriday Processing Solutions')
  assert.equal(provider.homepageUrl, 'https://www.tekfriday.com/')
  assert.equal(provider.companyCareerPage, 'https://tekfriday.zohorecruit.in/jobs/Careers')
  assert.equal(provider.officialCareersPageUrl, 'https://www.tekfriday.com/careers.html')
  assert.equal(provider.atsPlatform, 'zohorecruit')
  assert.equal(provider.paginationStrategy, 'complete-public-zoho-roster-with-closing-reconciliation')
  assert.equal(provider.extractionStrategy, 'reviewed-zoho-tenant+paired-board-and-api+full-native-role-details')
  assert.equal(provider.verifiedOn, '2026-08-05')
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(provider.modulePath, modulePath)
  const registered = getScraperCatalog().find(entry => entry.source === provider.source)
  for (const field of ['companyCareerPage', 'jobsBoardUrl', 'zeroResultPolicy', 'verifiedInventoryStatus', 'lifecycleCleanupAllowed']) {
    assert.equal(registered?.[field], provider[field])
  }
})

test('TekFriday Processing Solutions exact backlog row resolves from the local provider metadata', async () => {
  const { TEKFRIDAY_PROCESSING_SOLUTIONS_CATALOG } = await loadCatalogModule()
  const report = generateCompanyCoverageReport({
    csvText: 'TekFriday Processing Solutions\n',
    catalog: [hydrateProviderCatalogEntry(TEKFRIDAY_PROCESSING_SOLUTIONS_CATALOG)],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
})
