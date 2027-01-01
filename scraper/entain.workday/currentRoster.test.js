import assert from 'node:assert/strict'
import test from 'node:test'
import { API, CORPORATE, run } from './native.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

function currentPublicResponses({ removeClosingHandoff = false } = {}) {
 const corporateReads = []
 const fetchImpl = async (url, options) => {
  const corporate = url === CORPORATE
  const body = corporate
   ? (removeClosingHandoff && corporateReads.length ? '<p>Corporate home</p>' : '<a href="https://careers.smartrecruiters.com/Entain">Careers</a>')
   : JSON.stringify({ offset: 0, limit: 100, totalFound: 0, content: [] })
  if (corporate) corporateReads.push(options.cache)
  else assert.equal(url, API + '?destination=PUBLIC&country=in&offset=0&limit=100')
  const response = new Response(body, { headers: { 'content-type': corporate ? 'text/html' : 'application/json' } })
  return Object.defineProperty(response, 'url', { value: url })
 }
 return { fetchImpl, corporateReads }
}

test('Entain verifies an empty India roster only after the employer handoff and native reads agree', async () => {
 const { fetchImpl, corporateReads } = currentPublicResponses()
 const jobs = await run({ fetchImpl })
 const evidence = readInventoryEvidence(jobs)
 assert.equal(evidence.status, 'verified-empty')
 assert.equal(evidence.indiaFacetCount, 0)
 assert.equal(evidence.lifecycleCleanupAllowed, false)
 assert.deepEqual(corporateReads, [undefined, 'no-store'])
})

test('Entain rejects a missing employer handoff on the second read', async () => {
 const { fetchImpl } = currentPublicResponses({ removeClosingHandoff: true })
 await assert.rejects(run({ fetchImpl }), /Corporate active Careers link/i)
})
