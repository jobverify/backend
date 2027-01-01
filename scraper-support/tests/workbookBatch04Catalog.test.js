import assert from 'node:assert/strict'
import test from 'node:test'

import workbookAliases from '../providers/companyAliasExtensions/zz-workbook-dedicated.json' with { type: 'json' }
import { generateCompanyCoverageReport, getCompanyAliasMap } from '../providers/companyCoverage.js'
import { getScraperCatalog } from '../providers/index.js'

const BATCH_04_PROVIDER_SOURCES = [
  'nectarbits',
  'netmeds',
  'neuralgarage',
  'neuropixel',
  'nomuraindia',
  'openprise',
  'orbo',
  'optymyzeindia',
  'outgrow',
  'panasonicindiadigital',
  'paramai',
  'pebble',
  'photomathindia',
  'piramaleswasthya',
  'piramalpharmadigital',
  'qburstindia',
  'quicko',
  'quiklyz',
  'quicksell',
  'rategain',
  'redcliffelabs',
  'revv',
  'sahamati',
  'sastasundar',
  'securonixindia',
  'selfscribe',
  'simpliwork',
  'skitai',
  'slanglabs',
  'smartshift',
]
const PROVIDERS_BY_SOURCE = new Map(getScraperCatalog().map((provider) => [provider.source, provider]))
const manifest = {
  batch: '04',
  companies: [
    ...BATCH_04_PROVIDER_SOURCES.map((source) => PROVIDERS_BY_SOURCE.get(source)?.companyName ?? source),
    'Plum',
    'Saarthi AI',
    'Sattva',
  ],
}

test('workbook batch 04 companies all resolve to providers after dedicated aliases load', () => {
  const report = generateCompanyCoverageReport({
    csvText: `${manifest.companies.join('\n')}\n`,
    catalog: getScraperCatalog(),
    aliasMap: getCompanyAliasMap(),
  })

  assert.equal(manifest.batch, '04')
  assert.equal(manifest.companies.length, 33)
  assert.equal(report.matchedCount, manifest.companies.length)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(report.unmatched, [])
})

test('workbook batch 04 alias extensions route the known renamed companies to existing providers', () => {
  assert.deepEqual({
    Plum: workbookAliases.Plum,
    'Saarthi AI': workbookAliases['Saarthi AI'],
    Sattva: workbookAliases.Sattva,
  }, {
    Plum: 'plumhq',
    'Saarthi AI': 'saarthi',
    Sattva: 'sattvamedia',
  })
})

test('workbook batch 04 uses the current Redcliffe roster and the exact Slang Labs publisher', () => {
  const redcliffe = PROVIDERS_BY_SOURCE.get('redcliffelabs')
  assert.equal(redcliffe.verifiedOn, '2026-12-30')
  assert.equal(redcliffe.verifiedPublicJobCount, 15)
  assert.equal(redcliffe.verifiedIndiaJobCount, 15)
  assert.equal(redcliffe.atsPlatform, 'first-party-next-careers')
  assert.equal(redcliffe.zeroResultPolicy, 'evidence-required')
  assert.equal(redcliffe.lifecycleCleanupAllowed, false)
  assert.match(redcliffe.modulePath, /redcliffelabs[\\/]script\.js$/i)

  const slang = PROVIDERS_BY_SOURCE.get('slanglabs')
  assert.equal(slang.companyCareerPage, 'https://www.slanglabs.in/')
  assert.equal(slang.verifiedPublicJobCount, null)
  assert.equal(slang.verifiedIndiaJobCount, null)
  assert.equal(slang.atsPlatform, 'official-company-site-discovery-only')
  assert.equal(slang.zeroResultPolicy, 'coverage-gap')
  assert.equal(slang.lifecycleCleanupAllowed, false)
  assert.match(slang.modulePath, /slanglabs[\\/]script\.js$/i)
})

test('QBurst records complete coverage for the configured public board', () => {
  const provider = PROVIDERS_BY_SOURCE.get('qburstindia')
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.equal(provider.verifiedInventoryStatus, 'complete-inventory')
  assert.equal(provider.verifiedPublicJobCount, 16)
  assert.equal(provider.verifiedIndiaJobCount, 15)
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
})

test('Nomura records partial public India coverage in place of its historical verified-zero claim', () => {
  const provider = PROVIDERS_BY_SOURCE.get('nomuraindia')
  assert.equal(provider.atsPlatform, 'successfactors-rmk-public-native')
  assert.equal(provider.verifiedOn, '2026-12-30')
  assert.equal(provider.verifiedInventoryStatus, 'coverage-gap')
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
})

test('Skit.ai uses current Keka evidence for its public India roster', () => {
  const provider = PROVIDERS_BY_SOURCE.get('skitai')
  assert.equal(provider.atsPlatform, 'keka')
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.equal(provider.verifiedInventoryStatus, 'complete-inventory')
  assert.ok(provider.verifiedIndiaJobCount > 0)
})

test('Openprise uses its public JazzHR roster for India coverage', () => {
  const provider = PROVIDERS_BY_SOURCE.get('openprise')
  assert.equal(provider.atsPlatform, 'jazzhr')
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.equal(provider.verifiedInventoryStatus, 'complete-inventory')
  assert.ok(provider.verifiedIndiaJobCount > 0)
})
