import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { runCurrentPublications as run } from './currentPublished20261119.js'
import { replayCurrentComplete } from './currentCompletionTestSupport.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-handoff-20261129.json.gz', import.meta.url))))
const corporate = 'https://www.providence.in/'
const experienced = 'https://www.providence.in/experienced-professionals/'
const board = 'https://careers.providence.in/search/'
const clock = fixture.responses.at(-1).finishedAt
const text = packet => Buffer.from(packet.bodyBase64, 'base64').toString('utf8')

function replay(change, entry = run) {
  const reads = [], counts = new Map()
  return { reads, promise: entry({
    requestIntervalMs: 0,
    now: () => clock,
    fetchImpl: async (url, init) => {
      assert.equal(init.method, 'GET')
      assert.equal(init.credentials, 'omit')
      assert.equal(init.redirect, 'manual')
      const occurrence = counts.get(url) || 0
      counts.set(url, occurrence + 1)
      reads.push(url)
      const original = fixture.responses.filter(packet => packet.requestedUrl === url)[occurrence]
      assert.ok(original, 'Replay requires the original current response: ' + url + ' #' + occurrence)
      const packet = { ...original, text: text(original) }
      change?.(packet, url, occurrence)
      const response = new Response(packet.text, { status: packet.status, headers: packet.headers })
      Object.defineProperty(response, 'url', { value: packet.url })
      Object.defineProperty(response, 'redirected', { value: packet.redirected })
      return response
    },
  }) }
}

test('current employer-declared experienced-careers chain reaches all six native pages and keeps unknown-country role held', async () => {
  const { promise, reads } = replay()
  const jobs = await promise
  assert.equal(jobs.length, 85)
  assert.deepEqual(reads.slice(0, 5), [corporate, experienced, corporate, experienced, board])
  assert.equal(jobs.nativeCollectionEvidence.nativeOpeningInventory.length, 86)
  assert.equal(jobs.nativeCollectionEvidence.pages.length, 6)
  assert.equal(jobs.nativeCollectionEvidence.listingOpeningPaginationComplete, true)
  assert.ok(jobs.nativeCollectionEvidence.held.some(row => row.id === '19021344' && /country|geograph|India/.test(row.reason)))
  assert.ok(!jobs.some(job => job.jobId === '19021344'))
  assert.ok(jobs.every(job => job.country === 'India' && job.lifecycleCleanupAllowed === false && job.sourceDetailComplete === false))
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.applicationsSubmitted, false)
})

test('actual catalog dispatch preserves current declared handoff and completed public inventory', async () => {
  const { getScraperCatalog, createCatalogScraper } = await import('../../scraper-support/providers/index.js')
  const provider = getScraperCatalog().find(item => item.source === 'providence')
  const scraper = createCatalogScraper(provider)
  const jobs = await replayCurrentComplete(scraper.run.bind(scraper))
  assert.equal(jobs.length, 83)
  assert.equal(jobs.nativeCollectionEvidence.publisherOpening.extraCorporate, experienced)
  assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete, true)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
})

test('removing the employer homepage intermediate anchor stops before any intermediate or native request', async () => {
  const { promise, reads } = replay((packet, url) => {
    if (url === corporate) packet.text = packet.text.replaceAll('/experienced-professionals/', '/removed-careers/')
  })
  await assert.rejects(promise, /corporate.*handoff/)
  assert.deepEqual(reads, [corporate])
})

test('wrong-company native links on the intermediate page never qualify the native publisher', async () => {
  const { promise, reads } = replay((packet, url) => {
    if (url === experienced) packet.text = packet.text.replaceAll('https://careers.providence.in/', 'https://careers.other-company.invalid/')
  })
  await assert.rejects(promise, /corporate.*handoff/)
  assert.deepEqual(reads, [corporate, experienced])
})

test('inert or disabled intermediate declarations cannot replace the current active employer chain', async () => {
  for (const edit of [
    html => html.replaceAll('href="/experienced-professionals/"', 'aria-disabled="true" href="/experienced-professionals/"'),
    html => '<template>' + html + '</template>',
    html => '<!-- ' + html.replaceAll('-->', '') + ' -->',
  ]) {
    const { promise, reads } = replay((packet, url) => { if (url === corporate) packet.text = edit(packet.text) })
    await assert.rejects(promise, /corporate.*handoff/)
    assert.deepEqual(reads, [corporate])
  }
})

test('closing intermediate handoff changes fail before the native board is read', async () => {
  const { promise, reads } = replay((packet, url, occurrence) => {
    if (url === experienced && occurrence === 1) packet.text = packet.text.replace('href="https://careers.providence.in/"', 'href="https://careers.providence.in/search/"')
  })
  await assert.rejects(promise, /handoff changed/)
  assert.deepEqual(reads, [corporate, experienced, corporate, experienced])
})

for (const [label, replacement] of [
  ['removed neutral link while category links remain', 'https://www.providence.in/experienced-professionals/'],
  ['credential-bearing neutral link', 'https://user:password@careers.providence.in/'],
  ['query-decorated neutral link', 'https://careers.providence.in/?q=Clinical+Applications'],
  ['hash-decorated neutral link', 'https://careers.providence.in/#jobs'],
]) test(label + ' cannot confer unfiltered publisher authority', async () => {
  const { promise, reads } = replay((packet, url) => {
    if (url === experienced) {
      const changed = packet.text.replace('href="https://careers.providence.in/"', 'href="' + replacement + '"')
      assert.notEqual(changed, packet.text)
      packet.text = changed
      assert.ok(packet.text.includes('q=Clinical+Applications'), 'Original category link remains in the controlled intermediate page')
    }
  })
  await assert.rejects(promise, /corporate.*handoff/)
  assert.deepEqual(reads, [corporate, experienced])
})

test('genuine neutral root link alone binds the publisher while category query changes confer no inventory authority', async () => {
  const jobs = await replay((packet, url, occurrence) => {
    if (url === experienced && occurrence === 1) packet.text = packet.text.replace('q=Clinical+Applications', 'q=Changed+Clinical+Applications')
  }).promise
  assert.equal(jobs.length, 85)
  assert.deepEqual(jobs.nativeCollectionEvidence.publisherOpening.nativeLinks, [{ href: 'https://careers.providence.in/', text: 'Explore open positions' }])
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
})

test('original current response bytes and complete header bytes retain their capture digests', () => {
  assert.equal(fixture.responses.length, 26)
  for (const packet of fixture.responses) {
    const body = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(body.length, packet.bytes)
    assert.equal(createHash('sha256').update(body).digest('hex'), packet.sha256)
    assert.equal(createHash('sha256').update(Buffer.from(packet.originalHeadersBase64, 'base64')).digest('hex'), packet.headersSHA256)
    assert.equal(packet.status, 200)
  }
})
