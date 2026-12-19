import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
import { hasCurrentScripboxClient, readCurrentScripboxPage } from './currentNative20261119.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-native-20261218.json.gz', import.meta.url))))
const [html, client] = fixture.map(row => Buffer.from(row.bodyBase64, 'base64').toString())
const currentURL = fixture[1].url
test.beforeEach(t => t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected live request')))

test('Scripbox reads the current declared renderer and retains the new empty legal-entity field', () => {
  assert.equal(hasCurrentScripboxClient(html), true)
  const result = readCurrentScripboxPage(html, client)
  assert.equal(result.records.length, 9)
  assert.equal(result.initialRenderedRoleCount, 9)
  assert.ok(result.records.every(row => Array.isArray(row.legal_entity) && row.legal_entity.length === 0))
  assert.equal(result.clientSHA256, '0438d51ed62a10958fdc4497c19788f438047839a7a5ffdd8029bdd055304869')
})

test('Scripbox rejects new legal-employer contents and additional eligibility fields pending native review', () => {
  for (const change of [
    '"legal_entity":["Unrelated employer"]',
    '"legal_entity":{}',
    '"legal_entity":[],"unreviewedRequirement":"foreign-country-only"',
  ]) {
    const changed = html.replace('"legal_entity":[]', change)
    assert.notEqual(changed, html)
    assert.throws(() => readCurrentScripboxPage(changed, client), /schema|legal|record/i)
  }
})

test('Scripbox retains exact current renderer URL and byte proof', () => {
  assert.throws(() => readCurrentScripboxPage(html, client + '\nunknownProgram()'), /renderer|client/i)
  assert.throws(() => readCurrentScripboxPage(html.replace(currentURL, currentURL.replace('e8cf0bb4e70ad8ad', '0000000000000000')), client), /renderer|client/i)
})

test('the registered Scripbox wrapper recovers current observations while keeping denied full criteria unresolved', async () => {
  const calls = [], detailReads = []
  const jobs = await run({ fetchText: async () => html, fetchImpl: async (url, init) => {
    assert.equal(init.method, 'GET')
    calls.push(url)
    const row = fixture.find(row => row.url === url)
    assert.ok(row, 'Only the current declared public source may be read: ' + url)
    return Object.defineProperty(new Response(Buffer.from(row.bodyBase64, 'base64'), { status: row.status, headers: row.headers }), 'url', { value: row.url })
  }, fetchJobDetail: async ({ jobId }) => {
    detailReads.push(jobId)
    throw Object.assign(Error('Native HTTP 403'), { status: 403 })
  } })
  assert.equal(jobs.length, 9)
  assert.equal(calls.filter(url => url === currentURL).length, 2)
  assert.ok(detailReads.length > 0 && detailReads.length <= 4)
  assert.equal(jobs.nativeCollectionEvidence.closingReconciled, true)
  assert.equal(jobs.nativeCollectionEvidence.fullCriteriaRecovered, false)
  assert.ok(jobs.every(job => job.sourceDetailComplete === false && job.sourceNativeJobRecord.legal_entity.length === 0))
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})
