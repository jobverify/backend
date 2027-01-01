import assert from 'node:assert/strict'
import test from 'node:test'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog } from '../providers/index.js'
import { CUELOGIC_CATALOG, MERGER } from '../../scraper/cuelogic/catalog.js'

test('Cuelogic local catalog points to the verified LTM Ripplehire India board', () => {
  assert.equal(CUELOGIC_CATALOG.source, 'cuelogic')
  assert.equal(CUELOGIC_CATALOG.companyName, 'Cuelogic')
  assert.equal(CUELOGIC_CATALOG.companyCareerPage, 'https://www.ltm.com/careers')
  assert.equal(CUELOGIC_CATALOG.boardUrl, 'https://ltm.ripplehire.com/candidate/')
  assert.equal(CUELOGIC_CATALOG.atsPlatform, 'ripplehire-successor-careers')
  assert.equal(CUELOGIC_CATALOG.successorSource, 'ltimindtree')
  assert.equal(CUELOGIC_CATALOG.mergerEvidence, MERGER)
  assert.equal(MERGER.effectiveOn, '2023-07-11')
})

test('Cuelogic remains registered with scoped successor evidence', () => {
  const catalog = getScraperCatalog()
  const provider = catalog.find(item => item.source === 'cuelogic')
  assert.ok(provider)
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyCareerPage, 'https://www.ltm.com/careers')
  assert.equal(provider.atsPlatform, 'ripplehire-successor-careers')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'successor-board-paired-control-and-legacy-name-search')
  assert.equal(provider.companyDomain, 'ltm.com')
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(provider.verifiedInventoryStatus, 'verified-empty')
  assert.equal(provider.verifiedIndiaJobCount, 0)
  assert.deepEqual(provider.mergerEvidence, MERGER)
  assert.ok(catalog.some(entry => entry.source === provider.successorSource && entry.adapter === 'script'))
  assert.match(provider.modulePath, /cuelogic[\\/]script\.js$/i)
})

test('buildScrapers and company coverage resolve Cuelogic rows', () => {
  const scraper = buildScrapers().find(item => item.name === 'cuelogic')
  assert.ok(scraper)
  assert.equal(typeof scraper.run, 'function')
  assert.equal(scraper.provider.source, 'cuelogic')
  assert.match(scraper.dryRunFile, /cuelogic[\\/]jobs\.json$/i)

  const report = generateCompanyCoverageReport({ csvText: 'Cuelogic,\n', catalog: getScraperCatalog() })
  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(report.matched.map(item => [item.companyName, item.source, item.provider?.companyName ?? null]), [['Cuelogic', 'cuelogic', 'Cuelogic']])
})
