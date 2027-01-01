import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'

import { buildScrapers } from '../providers/index.js'
import { readInventoryDelegationEvidence } from '../utils/inventoryDelegationEvidence.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

const capture = JSON.parse(gunzipSync(readFileSync(new URL(
  '../../test/test-data/arcadia-current-controller-20261112.json.gz', import.meta.url,
))))

test('registered Urjanet route returns the captured Arcadia roles under their canonical source', async () => {
  const scrapers = buildScrapers()
  const urjanet = scrapers.find(scraper => scraper.name === 'urjanetenergysolutions')
  const arcadia = scrapers.find(scraper => scraper.name === 'arcadia')
  const historyUrl = urjanet.provider.inventoryDelegation.evidence.url
  const responseCounts = new Map()
  const transport = async url => {
    const candidates = capture.responses.filter(row => row.url === url)
    assert.ok(candidates.length, 'Expected a captured Arcadia response')
    const occurrence = responseCounts.get(url) ?? 0
    responseCounts.set(url, occurrence + 1)
    const row = candidates[Math.min(occurrence, candidates.length - 1)]
    return {
      url, status: row.status, headers: { 'content-type': row.contentType }, bodyComplete: true,
      body: Buffer.from(row.body), requestedAt: row.startedAt, completedAt: row.completedAt,
    }
  }
  let historyRequests = 0
  const fetchImpl = async (url, options) => {
    assert.equal(url, historyUrl)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    historyRequests++
    const response = new Response(
      '<html><head><title>Company History &amp; Acquisitions | Arcadia</title><link rel="canonical" href="' + historyUrl
      + '"></head><body><p>Urjanet is fully integrated into Arcadia.</p>'
      + '<p>Urjanet is not a separate company or competitor.</p><a href="/careers">Careers</a></body></html>',
      { headers: { 'Content-Type': 'text/html' } },
    )
    Object.defineProperty(response, 'url', { value: url })
    return response
  }

  const canonicalJobs = await arcadia.run({ transport })
  responseCounts.clear()
  const delegatedJobs = await urjanet.run({ fetchImpl, transport })

  assert.equal(historyRequests, 2)
  assert.equal(delegatedJobs.length, 13)
  assert.deepEqual(delegatedJobs, canonicalJobs)
  assert.equal(readInventoryEvidence(delegatedJobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(delegatedJobs).verifiedAt, readInventoryEvidence(canonicalJobs).verifiedAt)
  assert.equal(sourceLifecycleCleanupForbidden(delegatedJobs), true)
  assert.deepEqual(readInventoryDelegationEvidence(delegatedJobs).sources, ['arcadia'])
  const audit = delegatedJobs.nativeCollectionEvidence
  assert.equal(audit.source, 'urjanetenergysolutions')
  assert.equal(audit.delegatedSource, 'arcadia')
  assert.equal(audit.corporateRosterProof.indiaListings, 13)
  assert.equal(audit.lifecycleCleanupAllowed, false)
})
