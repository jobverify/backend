import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CURRENT_ABOUT_URL, CURRENT_HOMEPAGE_URL, run } from './script.js'

const page = (url, title, body) => `<html><head><title>${title}</title>
  <link rel="canonical" href="${url}"></head><body>${body}</body></html>`
const homepage = page(CURRENT_HOMEPAGE_URL, 'Dukaan — Your Online Store in Seconds', '<a href="/about">About</a>')
const about = content => page(CURRENT_ABOUT_URL, 'About — Dukaan', content)

function fixture(pages) {
  const calls = []
  const fetchImpl = async (url, options) => {
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    calls.push(url)
    assert(pages.has(url), 'Unreviewed publisher request')
    const packet = pages.get(url)
    const response = new Response(packet.body, { status: packet.status ?? 200,
      headers: { 'content-type': 'text/html', ...packet.headers } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
  return { calls, run: () => run({ fetchImpl }) }
}

test('current default publisher path follows the declared About page and holds vacancy totals', async () => {
  const current = fixture(new Map([
    [CURRENT_HOMEPAGE_URL, { body: homepage }],
    [CURRENT_ABOUT_URL, { body: about('<h1>About Dukaan</h1>') }],
  ]))
  const evidence = readInventoryEvidence(await current.run())
  assert.deepEqual(current.calls, [CURRENT_HOMEPAGE_URL, CURRENT_ABOUT_URL])
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.surface, CURRENT_ABOUT_URL)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.reason, 'dukaan-current-publisher-handoff-unavailable')
})

test('a missing About declaration prevents a dependent read', async () => {
  const current = fixture(new Map([
    [CURRENT_HOMEPAGE_URL, { body: page(CURRENT_HOMEPAGE_URL, 'Dukaan — Your Online Store in Seconds', '<h1>Dukaan</h1>') }],
  ]))
  await assert.rejects(current.run(), /current About declaration changed/)
  assert.deepEqual(current.calls, [CURRENT_HOMEPAGE_URL])
})

test('a newly declared jobs link remains held for review instead of reviving the earlier Wellfound route', async () => {
  const current = fixture(new Map([
    [CURRENT_HOMEPAGE_URL, { body: homepage }],
    [CURRENT_ABOUT_URL, { body: about('<a href="/careers">Careers</a>') }],
  ]))
  const evidence = readInventoryEvidence(await current.run())
  assert.deepEqual(current.calls, [CURRENT_HOMEPAGE_URL, CURRENT_ABOUT_URL])
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.reason, 'dukaan-current-hiring-declaration-requires-review')
})

test('an HTTP access interstitial stops the current source at the affected publisher', async () => {
  const current = fixture(new Map([
    [CURRENT_HOMEPAGE_URL, { status: 429, body: null, headers: { 'cf-mitigated': 'challenge' } }],
  ]))
  await assert.rejects(current.run(), error => {
    assert.equal(error.httpStatus, 429)
    assert.equal(error.accessChallenge, true)
    assert.equal(error.abortRetries, true)
    return true
  })
  assert.deepEqual(current.calls, [CURRENT_HOMEPAGE_URL])
})
