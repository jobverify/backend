import assert from 'node:assert/strict'
import test from 'node:test'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import {
  buildScrapers,
  getScraperCatalog,
} from '../providers/index.js'
import companyAliases from '../providers/companyAliases.json' with { type: 'json' }

test('getScraperCatalog registers the current Logic Fruit careers route and holds company inventory', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'logicfruittechnologies')

  assert.ok(provider)
  assert.equal(provider.companyName, 'Logic Fruit Technologies')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.atsPlatform, 'first-party-declared-native-api')
  assert.equal(provider.companyCareerPage, 'https://www.logic-fruit.com/career/jobs-current-opening/')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'published-native-count+whole-list-detail-closing-reconciliation')
  assert.equal(provider.extractionStrategy, 'reviewed-SPA-client+native-published-API+full-criteria+own-route-presentation-contract;company-scope-held')
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.companyDomain, 'logic-fruit.com')
  assert.equal(provider.verifiedOn, null)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.match(provider.modulePath, /logicfruittechnologies[\\/]script\.js$/i)
})

test('Logic Fruit Technologies alias coverage matches the exact CSV variants tied to the same official careers surface', () => {
  assert.equal(companyAliases['Logic-Fruit Technologies'], 'logicfruittechnologies')

  const scraper = buildScrapers().find((item) => item.name === 'logicfruittechnologies')

  assert.ok(scraper)
  assert.equal(typeof scraper.run, 'function')
  assert.match(scraper.dryRunFile, /logicfruittechnologies[\\/]jobs\.json$/i)
  assert.equal(scraper.provider.source, 'logicfruittechnologies')

  const report = generateCompanyCoverageReport({
    csvText: [
      'Logic Fruit Technologies,',
      'Logic-Fruit Technologies,',
    ].join('\n'),
    catalog: getScraperCatalog(),
  })

  assert.equal(report.matchedCount, 2)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [
      ['Logic Fruit Technologies', 'logicfruittechnologies', 'Logic Fruit Technologies'],
      ['Logic-Fruit Technologies', 'logicfruittechnologies', 'Logic Fruit Technologies'],
    ],
  )
})
