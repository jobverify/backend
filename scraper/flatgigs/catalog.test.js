import test from 'node:test'
import assert from 'node:assert/strict'
import metadata from './catalog.js'
import { getScraperCatalog, loadProviderExtensions, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
test('the existing registered slot points at this exact source script and preserves raw native partial evidence', async () => {
  const { fixtureReader } = await import('./test-data/fixture.mjs')
  const actual = getScraperCatalog().find(provider => provider.source === 'flatgigs')
  assert.equal(actual.adapter, 'script'); assert.match(actual.modulePath.replaceAll('\\', '/'), /\/scraper\/flatgigs\/script\.js$/)
  const jobs = await createCatalogScraper(actual).run({ fetchPacket: fixtureReader().read })
  assert.equal(jobs.length, 3); assert.ok(jobs.every(job => job.nativeLegalEmployer === null && job.nativeCurrentAvailabilityQualified === false))
  assert.equal(readSourceObservationEvidence(jobs, 'flatgigs').observedVacancyCount, 73)
  assert.equal(readInventoryEvidence(jobs).verifiedAt, null)
})
test('the Flatgigs catalog records a verified public board snapshot with cleanup disabled', () => {
  assert.equal(metadata.verifiedPublicJobCount, 12)
  assert.equal(metadata.verifiedIndiaJobCount, 2)
  assert.equal(metadata.verifiedOn, '2026-12-30')
  assert.equal(metadata.verifiedInventoryStatus, 'complete-inventory')
  assert.equal(metadata.zeroResultPolicy, 'evidence-required')
  assert.equal(metadata.sourceScopeComplete, false)
  assert.equal(metadata.lifecycleCleanupAllowed, false)
  assert.equal(metadata.atsPlatform, 'workable-widget-v1')
})
test('the registered Flatgigs provider uses the verified public board snapshot', () => {
  const registered = getScraperCatalog().find(provider => provider.source === 'flatgigs')
  const overlay = getScraperCatalog({ providerExtensions: [...loadProviderExtensions(), metadata] }).find(provider => provider.source === 'flatgigs')
  for (const provider of [registered, overlay]) {
    assert.equal(provider.verifiedPublicJobCount, 12)
    assert.equal(provider.verifiedIndiaJobCount, 2)
    assert.equal(provider.verifiedInventoryStatus, 'complete-inventory')
    assert.equal(provider.zeroResultPolicy, 'evidence-required')
    assert.equal(provider.sourceScopeComplete, false)
    assert.equal(provider.lifecycleCleanupAllowed, false)
  }
})
