import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { TOKOPEDIA_CATALOG } from '../../scraper/tokopedia/catalog.js'
import { PROVIDER_METADATA } from '../../scraper/tokopedia/script.js'
import companyAliases from '../providers/companyAliases.json' with { type: 'json' }
import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { getScraperCatalog, hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const modulePath = path.resolve(currentDir, '../../scraper/tokopedia/script.js')

test('Tokopedia local and central catalogs use the verified brand-owned recruiting chain', () => {
  const local = hydrateProviderCatalogEntry(TOKOPEDIA_CATALOG)
  const registered = getScraperCatalog().find(provider => provider.source === 'tokopedia')
  assert.strictEqual(PROVIDER_METADATA, TOKOPEDIA_CATALOG)
  for (const [key, value] of Object.entries({
    source: 'tokopedia',
    companyName: 'Tokopedia',
    officialBrandName: 'Tokopedia',
    companyCareerPage: 'https://www.tokopedia.com/careers',
    officialCareersHandoffUrl: 'https://www.tokopedia.com/careers/jobs',
    publicListingApiUrl: 'https://api.tokopedia.com/ent-hris//career/job?search=&department=&location=',
    legacyCareersHandoffUrl: 'https://tokopedia.darwinbox.com/ms/candidate/careers',
    countryFilter: 'Indonesia',
    zeroResultPolicy: 'coverage-gap',
    lifecycleCleanupAllowed: false,
    sourceScopeComplete: false,
    atsPlatform: 'tokopedia-native-careers',
  })) {
    assert.equal(local[key], value, key)
    assert.equal(registered[key], value, key)
  }
  assert.match(registered.verifiedSurfaceSummary, /HTTP 404/)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'Tokopedia'), false)
})

test('Tokopedia exact backlog row matches directly from the local provider metadata', () => {
  const report = generateCompanyCoverageReport({
    csvText: 'Tokopedia\n',
    catalog: [hydrateProviderCatalogEntry(TOKOPEDIA_CATALOG)],
  })
  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map(item => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Tokopedia', 'tokopedia', 'Tokopedia']],
  )
})

test('Tokopedia hydrated local catalog stays script-runner compatible for central registry integration', async () => {
  const provider = hydrateProviderCatalogEntry(TOKOPEDIA_CATALOG)
  const module = await import(pathToFileURL(provider.modulePath).href)
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.modulePath, modulePath)
  assert.match(provider.dryRunFile, /tokopedia[\\/]jobs\.json$/i)
  assert.equal(typeof module.run, 'function')
})
