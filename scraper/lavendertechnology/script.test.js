import assert from 'node:assert/strict'
import test from 'node:test'

import { CONTACT_CLIENT_URL, HOMEPAGE_URL, hasTrustedHomepageSignal, run } from './script.js'

const html = `<html><head><title>Lavender Technologies</title>
  <meta property="og:title" content="Lavender Technologies">
  <meta property="og:site_name" content="Lavender Technologies">
  <meta property="og:url" content="https://lavendertechnologies.in/">
  <meta property="og:locale" content="en_IN">
  <script src="${new URL(CONTACT_CLIENT_URL).pathname}" async></script>
  </head><body><p>Loading contact form...</p></body></html>`

test('Lavender Technology accepts its exact current contact shell and refuses a foreign publisher declaration', () => {
  assert.equal(hasTrustedHomepageSignal(html), true)
  assert.equal(hasTrustedHomepageSignal(html.replace('https://lavendertechnologies.in/', 'https://example.org/')), false)
  assert.equal(hasTrustedHomepageSignal(html.replace('<p>Loading contact form...</p>', '<a href="/careers">Careers</a>')), false)
})

test('Lavender Technology rejects changed Contact client bytes without reading another publisher route', async () => {
  const requests = []
  await assert.rejects(run({ fetchText: async url => {
    requests.push(url)
    return url === HOMEPAGE_URL ? html : 'Unexpected Contact client'
  } }), /declared Contact client changed/)
  assert.deepEqual(requests, [HOMEPAGE_URL, CONTACT_CLIENT_URL])
})

test('Lavender Technology stops a genuine access challenge before requesting the Contact client', async () => {
  const requests = []
  await assert.rejects(run({ fetchImpl: async (url, options) => {
    requests.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    return Object.defineProperty(new Response('Challenge', { status: 200, headers: { 'cf-mitigated': 'challenge' } }),
      'url', { value: url })
  } }), { failureKind: 'blocked_or_access_denied', abortRetries: true, status: 200, requestedUrl: HOMEPAGE_URL })
  assert.deepEqual(requests, [HOMEPAGE_URL])
})
