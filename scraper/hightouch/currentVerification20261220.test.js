import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'

globalThis.fetch = async () => {throw Error('Current verification tests forbid public network')}
const {getScraperCatalog, createCatalogScraper} = await import('../../scraper-support/providers/index.js')
const {classifyScraperError} = await import('../../scraper-support/utils/failureClassification.js')
const {document} = await import('../../scraper-support/shared/rmkNativePairHtml.js')
const {HOME, BOARD, FEED, currentPrimary, currentOwnRole, currentBoard, currentFeed} = await import('./currentCollection20261121.js')
const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-verification-20261220.json.gz', import.meta.url))))
const provider = getScraperCatalog().find(p => p.source === 'hightouch')
const at = new Date(fixture.clocks.find(p => p.kind === 'construct').epoch).toISOString()
const body = url => Buffer.from(fixture.packets.find(p => p.request.url === url).bodyBase64, 'base64').toString()
const feed = JSON.parse(body(FEED))
async function collect(edit = (_url, text) => text) {
  let count = 0, harnessError
  const outcome = await createCatalogScraper(provider).run({now: at, requestIntervalMs: 0, fetchImpl: async (url, init) => {
    try {
      const p = fixture.packets[count++]; assert(p, 'Only original chronological reads'); assert.equal(url, p.request.url)
      assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
      const text = edit(url, Buffer.from(p.bodyBase64, 'base64').toString())
      return Object.defineProperties(new Response(text, {status: p.status, headers: p.headers}), {url: {value: p.finalURL}, redirected: {value: p.redirected}})
    } catch (error) {harnessError = error; throw error}
  }}).then(jobs => ({jobs}), error => ({error}))
  if (harnessError) throw harnessError
  return {...outcome, count}
}

test('genuine current originals retain eleven paced GET200 packets and all thirty-four recorded source clocks', () => {
  assert.equal(fixture.packets.length, 11); assert.equal(fixture.clocks.length, 34)
  for (const [i, p] of fixture.packets.entries()) {
    const bytes = Buffer.from(p.bodyBase64, 'base64')
    assert.equal(p.status, 200); assert.equal(p.bodyComplete, true); assert.equal(bytes.length, p.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), p.sha256)
    assert.equal(p.request.method, 'GET'); assert.equal(p.request.credentials, 'omit'); assert.equal(p.request.redirect, 'manual')
    if (i) assert(p.startedMonotonicMs - fixture.packets[i - 1].startedMonotonicMs >= 1100)
  }
})
test('persisted Flight collection reaches genuine feed then keeps unknown-address inventory unavailable', async () => {
  const {error, jobs, count} = await collect()
  assert.equal(jobs, undefined); assert.equal(count, 11)
  assert.equal(error.message, 'Current published role: original primary address wrapper absent')
  assert.equal(error.failureKind, 'source_inventory_unavailable'); assert.equal(error.partial, true)
  const audit = error.nativeCollectionEvidence
  assert.deepEqual(audit.nativeCurrentPhaseModel, feed); assert.deepEqual(audit.nativeOpeningInventory, feed.jobs)
  assert.equal(audit.nativeOpeningInventory.length, 82)
  assert.deepEqual(audit.missingPrimaryAddressIds, fixture.result.nativeAudit.missingPrimaryAddressIds)
  assert.equal(audit.currentPhaseContext.ownRoles.length, 6)
  assert.equal(audit.currentPhaseContext.ownHandoff.boardURL, BOARD)
  for (const field of ['jobsPublished', 'sourceScopeComplete', 'lifecycleCleanupAllowed', 'configuredBoardClosingQualified', 'nativeProgramsExecuted', 'applicationEndpointFetched', 'applicationsSubmitted']) assert.equal(audit[field], false)
  for (const field of ['configuredBoardCurrentIndiaJobs', 'companyIndiaTotal', 'companyGlobalTotal', 'nativeClosingInventory']) assert.equal(audit[field], null)
  assert.equal(classifyScraperError(error).failureKind, 'source_inventory_unavailable')
})
test('direct native parser also refuses missing original typed address rather than filtering it away', () => {
  const primary = currentPrimary(body(HOME), at), board = currentBoard(body(BOARD), at)
  const roles = fixture.packets.filter(p => p.request.url.startsWith(HOME + '/')).map(p => currentOwnRole(body(p.request.url), primary.rows.find(r => r.id === p.request.url.split('/').at(-1)), at))
  assert.throws(() => currentFeed(body(FEED), board, primary, roles, at), e => e.nativeContradiction === true && e.message === 'Current published role: original primary address wrapper absent')
})
test('different native API version remains a contradiction before address-hold decoration', async () => {
  const {error, count} = await collect((url, text) => url === FEED ? JSON.stringify({...JSON.parse(text), apiVersion: 'unreviewed'}) : text)
  assert.equal(count, 6); assert.equal(error.nativeContradiction, true); assert.equal(error.failureKind, 'parser_or_contract_error'); assert.equal(error.nativeCollectionEvidence, undefined)
})
test('contradictory explicit country remains a parser contradiction rather than the known unknown-address hold', async () => {
  const {error} = await collect((url, text) => {
    if (url !== FEED) return text
    const model = JSON.parse(text), record = model.jobs.find(r => r.isListed && r.address)
    ;(record.address.postalAddress ?? record.address).addressCountry = 'India'
    return JSON.stringify(model)
  })
  assert.equal(error.nativeContradiction, true); assert.equal(error.failureKind, 'parser_or_contract_error'); assert.equal(error.nativeCollectionEvidence, undefined)
})
test('inert Flight carrier cannot borrow recruitment authority from its literal text', async () => {
  const {error, count} = await collect((url, text) => {
    if (url !== HOME) return text
    const node = document(text).nodes(n => n.tag === 'script' && (n.raw ?? '').includes('self.__next_f'))[0]
    assert(node)
    return text.slice(0, node.openStart) + '<script type="application/json">' + text.slice(node.openEnd)
  })
  assert.equal(count, 1); assert.equal(error.nativeContradiction, true); assert.equal(error.failureKind, 'parser_or_contract_error'); assert.equal(error.nativeCollectionEvidence, undefined)
})
