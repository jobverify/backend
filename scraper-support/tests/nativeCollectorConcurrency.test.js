import assert from 'node:assert/strict'
import test from 'node:test'
import { createFirstPartyHTMLScraper } from '../shared/firstPartyHtmlJobs.js'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'
const BOARD = 'https://careers.example.invalid/India'
function fixture({ count = 7, options = {}, failIDs = [] } = {}) {
  const calls = [], active = new Set(); let peak = 0
  const config = { source: 'native-concurrency-fixture', companyName: 'Fixture', boardURL: BOARD, handoffs: [],
    validateURL(url) { assert.ok(url === BOARD || /^https:\/\/careers\.example\.invalid\/job\/\d+$/.test(url)) },
    sameReadIdentity: (a, b) => a === b, expectedContentType: () => 'application/json',
    parseListing: () => ({ pageNumber: 1, lastPage: 1, reportedTotal: count, observedRows: count,
      records: Array.from({ length: count }, (_, id) => ({ id: String(id), title: 'Role ' + id, url: 'https://careers.example.invalid/job/' + id })),
      errors: [], nextURL: null, terminationKnown: true }),
    pageFingerprint: p => String(p.reportedTotal), candidateForIndia: () => true,
    parseDetail(body, row) { if (failIDs.includes(Number(row.id))) throw Error('Representative upstream shape failure ' + row.id); return { id: row.id, title: row.title } },
    ...options,
  }
  return { calls, config, peak: () => peak, async transport(url) {
    calls.push(url)
    if (url !== BOARD) {
      active.add(url); peak = Math.max(peak, active.size)
      await new Promise(resolve => setTimeout(resolve, Number(url.split('/').at(-1)) % 3 === 0 ? 5 : 1))
      active.delete(url)
    }
    return { url, status: 200, headers: { 'content-type': 'application/json' }, body: Buffer.from('{"native":true}'), bodyComplete: true }
  } }
}
test('explicit bounded native concurrency reads a 600-role inventory without the default request ceiling truncating it', async () => {
  const f = fixture({ count: 600, options: { detailConcurrency: 4, maxRequests: 700 } })
  const result = await createFirstPartyHTMLScraper(f.config).collect({ transport: f.transport })
  assert.equal(result.jobs.length, 600)
  assert.equal(result.failures.length, 0); assert.equal(f.calls.length, 602)
  assert.ok(f.peak() > 1 && f.peak() <= 4)
  assert.deepEqual(result.jobs.map(j => j.id), Array.from({ length: 600 }, (_, i) => String(i)))
  assert.equal(result.closingInventoryMatches, true)
  assert.deepEqual(result.retainedResponses.map(p => p.url), [...result.retainedResponses.map(p => p.url)].sort((a, b) => a.localeCompare(b)))
})
test('unconfigured native sources retain sequential reads and their existing 512-request ceiling', async () => {
  const f = fixture({ count: 520 })
  const result = await createFirstPartyHTMLScraper(f.config).collect({ transport: f.transport })
  assert.equal(f.peak(), 1); assert.equal(f.calls.length, 512)
  assert.equal(result.jobs.length, 511); assert.ok(result.failures.length > 0)
  assert.equal(result.cleanupAllowed, false); assert.equal(result.verifiedZeroInventory, false)
  assert.equal(Object.hasOwn(result, 'collectionLimits'), false)
  assert.equal(Object.hasOwn(result, 'retainedResponseOrder'), false)
})
test('parallel failures and successful details retain stable listing order and exact unknown candidates', async () => {
  const f = fixture({ options: { detailConcurrency: 3 }, failIDs: [0, 2] })
  const result = await createFirstPartyHTMLScraper(f.config).collect({ transport: f.transport })
  assert.deepEqual(result.jobs.map(j => j.id), ['1', '3', '4', '5', '6'])
  assert.deepEqual(result.unknownRawFailures.map(f => f.candidate.id), ['0', '2'])
  assert.ok(result.unknownRawFailures.every(f => f.candidate.rawDetailHTML === '{"native":true}'))
  assert.equal(result.failures.length, 2); assert.equal(result.status, 'partial')
  assert.equal(result.cleanupAllowed, false); assert.ok(f.peak() <= 3)
})
test('native collection overrides are bounded integers and fail before public reads', async () => {
  for (const options of [{detailConcurrency:0},{detailConcurrency:9},{detailConcurrency:1.5},{detailConcurrency:'4'},
    {maxRequests:0},{maxRequests:2049},{maxRequests:1.5},{maxRequests:'700'}]) {
    const f = fixture({ options })
    await assert.rejects(createFirstPartyHTMLScraper(f.config).collect({ transport: f.transport }))
    assert.equal(f.calls.length, 0)
  }
})

test('paired listing pages hold the opening jobs when the later page changes', async () => {
  const nextPage = BOARD + '?page=2'
  const f = fixture({ options: {
    recheckAllListingPages: true,
    validateURL: url => assert.ok(url === BOARD || url === nextPage || /\/job\/\d+$/.test(url)),
    parseListing: (body, url) => {
      const first = url === BOARD
      const { id } = JSON.parse(body)
      return {
        pageNumber: first ? 1 : 2, lastPage: 2, reportedTotal: 2, observedRows: 1,
        nextURL: first ? nextPage : null, terminationKnown: !first,
        records: [{ id, title: 'Engineer', url: 'https://careers.example.invalid/job/' + id }],
      }
    },
    pageFingerprint: page => JSON.stringify(page.records),
    projectJobs: result => result.jobs.map(job => ({ jobId: job.id, sourceListingComplete: false })),
  } })
  const closingPages = []
  const transport = async (url, { fresh }) => {
    const response = await f.transport(url)
    if (/\/job\/\d+$/.test(url)) return response
    if (fresh) closingPages.push(url)
    const id = url === BOARD ? '1' : fresh ? '3' : '2'
    return { ...response, body: Buffer.from(JSON.stringify({ id })) }
  }
  await assert.rejects(createFirstPartyHTMLScraper(f.config).run({ transport }), error => {
    assert.equal(error.nativeEvidence.closingInventoryMatches, false)
    assert.equal(error.nativeEvidence.failures[0].stage, 'closing-inventory')
    return true
  })
  assert.deepEqual(closingPages, [BOARD, nextPage])

  closingPages.length = 0
  const partial = await createFirstPartyHTMLScraper({
    ...f.config,
    allowPartialOnClosingFailure: true,
    isCompleteIndiaScope: () => true,
  }).run({ transport })
  assert.deepEqual(partial.map(job => job.jobId), ['1', '2'])
  assert.ok(partial.every(job => job.sourceListingComplete === false))
  assert.equal(readInventoryEvidence(partial).listingComplete, false)
  assert.equal(readInventoryEvidence(partial).lifecycleCleanupAllowed, false)
  assert.deepEqual(closingPages, [BOARD, nextPage])
})
