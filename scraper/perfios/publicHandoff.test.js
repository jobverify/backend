import assert from 'node:assert/strict'
import test from 'node:test'
import { isPerfiosHandoffInterstitial } from './publicHandoff.js'
import { CAREERS_PAGE_URL, DARWINBOX_URL, createPerfiosScraper } from './script.js'

const handoff = new URL('ms/candidate/careers/', DARWINBOX_URL).href
const publisher = `<main><a href="${handoff}">Lead with Us</a></main>`
const script = `<script>window.__CF$cv$params={};const node=document.createElement('script');
  node.src='/cdn-cgi/challenge-platform/scripts/precursor/main.js';document.head.appendChild(node);</script>`
const branded = (extra = '', carrier = script) => `<html><head><title>Perfios</title></head><body>Perfios - ${carrier}${extra}</body></html>`

function replay(portal, status = 200) {
  const rows = [[CAREERS_PAGE_URL, publisher, 200], [handoff, portal, status]], calls = []
  const result = createPerfiosScraper().run({ fetchImpl: async (url, options) => {
    const [expected, body, code] = rows[calls.length] ?? []
    assert.equal(url, expected)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    calls.push(url)
    const response = new Response(body, { status: code, headers: { 'content-type': 'text/html; charset=utf-8' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } })
  return { result, calls }
}

test('Perfios stops at the branded HTTP 200 precursor before using a legacy client or API', async () => {
  const { result, calls } = replay(branded())
  await assert.rejects(result, { httpStatus: 200, requestedUrl: handoff, accessChallenge: true,
    failureKind: 'blocked_or_access_denied', abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false })
  assert.deepEqual(calls, [CAREERS_PAGE_URL, handoff])
})

test('Perfios requires an active precursor in a branded placeholder without candidate declarations', () => {
  assert.equal(isPerfiosHandoffInterstitial(branded()), true)
  assert.equal(isPerfiosHandoffInterstitial(branded('<script src="/ms/candidate/main.current.js"></script>')), false)
  assert.equal(isPerfiosHandoffInterstitial(branded('<a href="/ms/candidatev2/main">View jobs</a>')), false)
  assert.equal(isPerfiosHandoffInterstitial(branded('<meta http-equiv="refresh" content="0;url=/ms/candidatev2/main">')), false)
  assert.equal(isPerfiosHandoffInterstitial(branded('', script.replace('<script>', '<script type="application/json">'))), false)
  assert.equal(isPerfiosHandoffInterstitial(branded('', '<!-- ' + script + ' -->')), false)
  assert.equal(isPerfiosHandoffInterstitial(branded().replace('<title>Perfios</title>', '<title>Other company</title>')), false)
})

test('Perfios preserves the existing review hold when candidate markup changes without an access interstitial', async () => {
  const { result, calls } = replay(branded('<script src="/ms/candidate/main.current.js"></script>'))
  await assert.rejects(result, /legacy transition shell changed/)
  assert.deepEqual(calls, [CAREERS_PAGE_URL, handoff])
})

test('Perfios preserves a terminal HTTP 429 on the declared handoff', async () => {
  const { result, calls } = replay('<title>Too Many Requests</title>', 429)
  await assert.rejects(result, { httpStatus: 429, requestedUrl: handoff, failureKind: 'blocked_or_access_denied',
    abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false })
  assert.deepEqual(calls, [CAREERS_PAGE_URL, handoff])
})
