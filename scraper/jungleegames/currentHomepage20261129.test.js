import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'

import { run, HOMEPAGE_URL, GROW_PAGE_URL, VERIFIED_EMPTY_DEPARTMENT_URL } from './script.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-homepage-20261129.json.gz', import.meta.url))))
const packet = fixture.packet, body = Buffer.from(packet.bodyBase64, 'base64'), html = body.toString('utf8')
assert.equal(createHash('sha256').update(body).digest('hex'), packet.bodySHA256)
assert.equal(packet.bodySHA256, '47261d8c39a2662854b598771246920ec500c32d34364b0caf927d27db550b5f')

test('Junglee genuine current corporate page is retained as unavailable inventory before obsolete recruiting reads', async () => {
  const calls = []
  await assert.rejects(run({ fetchText: async url => {
    calls.push(url)
    assert.equal(url, HOMEPAGE_URL, 'Current homepage declares no grow or old department route')
    return { status: 200, url: HOMEPAGE_URL, html }
  } }), error => {
    assert.equal(error.code, 'JUNGLEE_NATIVE_INVENTORY_UNAVAILABLE')
    assert.equal(error.failureKind, 'source_inventory_unavailable')
    assert.equal(error.softFailure, true)
    assert.equal(error.abortRetries, true)
    assert.equal(error.sourceScopeComplete, false)
    assert.equal(error.lifecycleCleanupAllowed, false)
    assert.equal(error.companyIndiaTotal, null)
    assert.equal(error.companyGlobalTotal, null)
    const audit = error.nativeCollectionEvidence
    assert.equal(audit.currentNativePublicationVerified, true)
    assert.equal(audit.observedRecordCount, 1)
    assert.equal(audit.observedVacancyCount, null)
    assert.equal(audit.sourceNativeRaw[0].sourceNativeHtml, html)
    assert.equal(audit.sourceNativeRaw[0].bodySHA256, packet.bodySHA256)
    assert.equal(audit.sourceNativeRaw[0].country, null)
    assert.equal(audit.sourceNativeRaw[0].city, null)
    assert.equal(audit.sourceNativeRaw[0].legalHiringEmployer, null)
    assert.equal(audit.sourceNativeRaw[0].jobId, null)
    assert.equal(audit.sourceNativeRaw[0].fullRoleCriteria, null)
    assert.deepEqual(audit.sourceNativeRaw[0].recruitingDeclarations, [])
    assert.equal(audit.sourceNativeRaw[0].activeLinks.length, 5)
    assert.match(audit.sourceNativeRaw[0].registeredAddressText, /Gurugram.*India/)
    assert.equal(audit.applicationURLRead, false)
    return true
  })
  assert.deepEqual(calls, [HOMEPAGE_URL])
  assert.ok(!calls.includes(GROW_PAGE_URL) && !calls.includes(VERIFIED_EMPTY_DEPARTMENT_URL))
})

test('Junglee current page cannot qualify through a foreign final URL', async () => {
  let calls = 0
  await assert.rejects(run({ fetchText: async () => { calls++; return { status: 200, url: 'https://foreign.invalid/', html } } }), /unexpected final URL/i)
  assert.equal(calls, 1)
})

test('Junglee known error metadata is retained before reading an untrusted html property', async () => {
  let reads = 0, calls = 0
  await assert.rejects(run({ fetchText: async () => { calls++; return { status: 502, url: HOMEPAGE_URL, headers: new Headers(), get html() { reads++; throw Error('body reader must not replace known status') } } } }), error => error.status === 502 && error.httpStatus === 502)
  assert.equal(reads, 0)
  assert.equal(calls, 1)
})

test('Junglee a homepage transport timeout is an unavailable read and never an empty inventory', async () => {
  const failure = new TypeError('fetch failed | Connect Timeout Error (timeout:10000ms)'), calls = []
  await assert.rejects(run({ fetchText: async url => { calls.push(url); throw failure } }), error => error === failure)
  assert.deepEqual(calls, [HOMEPAGE_URL])
})

test('Junglee cancellation before a read retains the opaque caller reason', async () => {
  const controller = new AbortController(), reason = Object.freeze({ caller: 'Junglee pre-abort' })
  controller.abort(reason)
  let calls = 0
  await assert.rejects(run({ signal: controller.signal, fetchText: async () => { calls++; return html } }), error => error === reason)
  assert.equal(calls, 0)
})

test('Junglee simultaneous metadata-accessor failure cannot replace caller cancellation', async () => {
  const controller = new AbortController(), reason = Object.freeze({ caller: 'Junglee metadata abort' })
  let calls = 0
  await assert.rejects(run({ signal: controller.signal, fetchText: async () => { calls++; return { get status() { controller.abort(reason); throw Error('later metadata accessor') }, html } } }), error => error === reason)
  assert.equal(calls, 1)
})

test('Junglee inert or foreign current copy cannot supply the reviewed active publisher', async () => {
  for (const [open, close] of [['<!--', '-->'], ['<template>', '</template>'], ['<object>', '</object>'], ['<svg>', '</svg>'], ['<math>', '</math>']]) {
    let calls = 0
    await assert.rejects(run({ fetchText: async () => { calls++; return '<html><head><title>Other</title></head><body>' + open + html + close + '</body></html>' } }), error => error.code !== 'JUNGLEE_NATIVE_INVENTORY_UNAVAILABLE')
    assert.equal(calls, 1)
  }
})

test('Junglee new active native recruiting declarations require review and cause no guessed graph reads', async () => {
  for (const declaration of ['<a href="/careers/">Careers</a>', '<script type="application/ld+json">{"@type":"https://schema.org/JobPosting","title":"New role"}</script>']) {
    const changed = html.replace('</body>', declaration + '</body>')
    assert.notEqual(changed, html)
    let calls = 0
    await assert.rejects(run({ fetchText: async () => { calls++; return changed } }), error => error.code !== 'JUNGLEE_NATIVE_INVENTORY_UNAVAILABLE')
    assert.equal(calls, 1)
  }
})

test('Junglee default source transport consumes only the genuine homepage and retains a native deadline', async () => {
  const originalFetch = globalThis.fetch, calls = []
  globalThis.fetch = async (url, init) => {
    calls.push(String(url))
    assert.equal(String(url), HOMEPAGE_URL)
    assert.equal(init.method ?? 'GET', 'GET')
    assert.ok(init.signal instanceof AbortSignal)
    assert.match(init.headers['User-Agent'], /Chrome\/138/)
    return Object.defineProperty(new Response(body, { status: 200, headers: { 'content-type': 'text/html' } }), 'url', { value: HOMEPAGE_URL })
  }
  try { await assert.rejects(run(), error => error.code === 'JUNGLEE_NATIVE_INVENTORY_UNAVAILABLE') }
  finally { globalThis.fetch = originalFetch }
  assert.deepEqual(calls, [HOMEPAGE_URL])
})
