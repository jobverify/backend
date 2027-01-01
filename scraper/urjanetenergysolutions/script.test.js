import assert from 'node:assert/strict'
import test from 'node:test'

import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readInventoryDelegationEvidence } from '../../scraper-support/utils/inventoryDelegationEvidence.js'
import { LISTING_URL } from '../arcadia/script.js'
import { createUrjanetEnergySolutionsScraper, PROVIDER_METADATA } from './script.js'

const historyUrl = PROVIDER_METADATA.inventoryDelegation.evidence.url
const integration = '<p>Urjanet is fully integrated into Arcadia.</p><p>Urjanet is not a separate company or competitor.</p>'
const historyPage = content => {
  const response = new Response(
    '<html><head><title>Company History &amp; Acquisitions | Arcadia</title><link rel="canonical" href="' + historyUrl
    + '"></head><body><main>' + content + '</main><a href="/careers">Careers</a></body></html>',
    { headers: { 'Content-Type': 'text/html' } },
  )
  Object.defineProperty(response, 'url', { value: historyUrl })
  return response
}

const partialArcadia = () => attachInventoryEvidence([{ source: 'arcadia', company: 'Arcadia', country: 'India', jobId: 'native-id' }], {
  status: 'coverage-gap', surface: LISTING_URL, firstParty: true, listingComplete: false, pagesFetched: 1,
})

test('verified integration delegates partial positive Arcadia roles with cleanup disabled', async () => {
  const canonicalJobs = partialArcadia()
  const calls = []
  const scraper = createUrjanetEnergySolutionsScraper({
    runArcadia: async () => { calls.push('arcadia'); return canonicalJobs },
  })
  const jobs = await scraper.run({
    fetchImpl: async url => { calls.push(url); return historyPage(integration) },
  })

  assert.deepEqual(calls, [historyUrl, 'arcadia', historyUrl])
  assert.equal(jobs, canonicalJobs)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.deepEqual(readInventoryDelegationEvidence(jobs).sources, ['arcadia'])
})

test('hidden integration text cannot authorize delegation', async () => {
  const scraper = createUrjanetEnergySolutionsScraper({
    runArcadia: async () => assert.fail('A hidden relationship must not authorize Arcadia collection'),
  })
  await assert.rejects(scraper.run({
    fetchImpl: async () => historyPage('<template>' + integration + '</template>'),
  }), /company history no longer confirms integration/)
})

test('the alias rejects a changed relationship at closing', async () => {
  let requests = 0
  const scraper = createUrjanetEnergySolutionsScraper({ runArcadia: async () => partialArcadia() })
  await assert.rejects(scraper.run({
    fetchImpl: async () => historyPage(++requests === 1 ? integration : '<p>Hiring separately.</p>'),
  }), /company history no longer confirms integration/)
})

test('an upstream roster failure propagates without issuing an empty result', async () => {
  const failure = new Error('Arcadia current public response HTTP 403')
  const scraper = createUrjanetEnergySolutionsScraper({ runArcadia: async () => { throw failure } })
  await assert.rejects(scraper.run({ fetchImpl: async () => historyPage(integration) }), error => error === failure)
})
