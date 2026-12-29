import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const emudhraModulePath = path.resolve(currentDir, '../../scraper/emudhra/script.js')

const loadEmudhraCatalog = async () => {
  try {
    return await import('../../scraper/emudhra/catalog.js')
  } catch {
    assert.fail('Expected eMudhra catalog module at ../../scraper/emudhra/catalog.js')
  }
}

const loadEmudhraModule = async () => {
  try {
    return await import('../../scraper/emudhra/script.js')
  } catch {
    assert.fail('Expected eMudhra scraper module at ../../scraper/emudhra/script.js')
  }
}

test('eMudhra local catalog captures the current India engagement handoff and historical routes', async () => {
  const { EMUDHRA_CATALOG } = await loadEmudhraCatalog()
  const emudhra = await loadEmudhraModule()

  assert.equal(EMUDHRA_CATALOG.source, 'emudhra')
  assert.equal(EMUDHRA_CATALOG.companyName, 'eMudhra')
  assert.equal(EMUDHRA_CATALOG.officialBrandName, 'eMudhra')
  assert.equal(EMUDHRA_CATALOG.adapter, 'script')
  assert.equal(EMUDHRA_CATALOG.homepageUrl, 'https://emudhra.com/en-in/')
  assert.equal(EMUDHRA_CATALOG.companyCareerPage, 'https://emudhra.com/en-in/careers')
  assert.equal(EMUDHRA_CATALOG.careerPageUrl, 'https://emudhra.com/en-in/careers')
  assert.equal(EMUDHRA_CATALOG.employeeEngagementUrl, 'https://emudhra.com/en-in/employee-engagement')
  assert.equal(EMUDHRA_CATALOG.globalCareerPageUrl, 'https://emudhra.com/en/careers')
  assert.equal(EMUDHRA_CATALOG.publishedOpeningsUrl, 'https://emudhra.com/en/careers-open-positions')
  assert.deepEqual(EMUDHRA_CATALOG.checkedBrokenOpeningsUrls, [
    'https://emudhra.com/en/careers-open-positions',
    'https://emudhra.com/en-in/careers-open-positions',
  ])
  assert.equal(EMUDHRA_CATALOG.sitemapUrl, 'https://emudhra.com/sitemap.xml')
  assert.equal(EMUDHRA_CATALOG.companyDomain, 'emudhra.com')
  assert.equal(EMUDHRA_CATALOG.atsPlatform, 'official-company-site-no-public-careers')
  assert.equal(EMUDHRA_CATALOG.countryFilter, 'India')
  assert.equal(
    EMUDHRA_CATALOG.paginationStrategy,
    'verified-current-careers-redirect-and-employee-engagement',
  )
  assert.equal(
    EMUDHRA_CATALOG.extractionStrategy,
    'exact-careers-redirect+reciprocal-current-corporate-publisher+inventory-hold',
  )
  assert.equal(EMUDHRA_CATALOG.parser, 'custom-script')
  assert.equal(EMUDHRA_CATALOG.normalizationProfile, 'engineering-default')
  assert.equal(EMUDHRA_CATALOG.verifiedOn, '2026-12-29')
  assert.equal(EMUDHRA_CATALOG.authoritativeCurrentPublication, true)
  assert.equal(EMUDHRA_CATALOG.dryRunFile, 'emudhra/jobs.json')
  assert.match(EMUDHRA_CATALOG.verifiedSurfaceSummary, /HTTP 301 to https:\/\/emudhra\.com\/en-in\/employee-engagement/i)
  assert.match(EMUDHRA_CATALOG.verifiedSurfaceSummary, /India and company-wide vacancy totals remain unknown/i)
  assert.equal(EMUDHRA_CATALOG.modulePath, emudhraModulePath)

  assert.equal(emudhra.PROVIDER_METADATA.source, EMUDHRA_CATALOG.source)
  assert.equal(emudhra.PROVIDER_METADATA.companyName, EMUDHRA_CATALOG.companyName)
  assert.equal(emudhra.PROVIDER_METADATA.careerPageUrl, EMUDHRA_CATALOG.careerPageUrl)
  assert.equal(emudhra.PROVIDER_METADATA.publishedOpeningsUrl, EMUDHRA_CATALOG.publishedOpeningsUrl)
})

test('eMudhra backlog row hydrates locally through the exact company name', async () => {
  const { EMUDHRA_CATALOG } = await loadEmudhraCatalog()
  const provider = hydrateProviderCatalogEntry(EMUDHRA_CATALOG)

  assert.equal(provider.companyName, 'eMudhra')
  assert.equal(provider.companyDomain, 'emudhra.com')
  assert.match(provider.modulePath, /emudhra[\\/]script\.js$/i)
  assert.match(provider.dryRunFile, /emudhra[\\/]jobs\.json$/i)

  const report = generateCompanyCoverageReport({
    csvText: 'eMudhra\n',
    catalog: [provider],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['eMudhra', 'emudhra', 'eMudhra']],
  )
})
