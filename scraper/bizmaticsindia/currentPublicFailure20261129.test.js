import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { HOMEPAGE_URL, CAREERS_URL, SOLD_DOMAIN_URL, run } from './script.js'

const originals = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-public-20261129.json.gz', import.meta.url))))
const pages = originals.map(row => ({ status: row.status, url: row.url,
  html: Buffer.from(row.bodyBase64, 'base64').toString(),
  headers: new Headers(Buffer.from(row.rawHeadersBase64, 'base64').toString().split(/\r?\n/).filter(line => /^[\w-]+:/.test(line)).map(line => { const i = line.indexOf(':'); return [line.slice(0, i), line.slice(i + 1).trim()] })),
}))
const expected = [HOMEPAGE_URL, CAREERS_URL, SOLD_DOMAIN_URL]
const unavailable = error => error.failureKind === 'source_inventory_unavailable'
  && error.sourceScopeComplete === false && error.sourceListingComplete === false && error.lifecycleCleanupAllowed === false

test('three full genuine current surfaces diagnose domain-sale handoff without following it', async () => {
  const requests = []
  await assert.rejects(run({ fetchPage: async url => { requests.push(url); return pages[expected.indexOf(url)] } }), error => unavailable(error) && error.status === 307)
  assert.deepEqual(requests, expected)
})

test('actual default caller uses manual redirects and refuses known307 before body consumption', async () => {
  const requests = [], saved = globalThis.fetch
  let texts = 0, cancels = 0
  globalThis.fetch = async (url, options) => {
    requests.push(url); assert.equal(options.redirect, 'manual'); assert.ok(options.signal)
    const page = pages[expected.indexOf(url)]
    return { ...page, text: async () => { texts++; if (url === SOLD_DOMAIN_URL) throw Error('refused body'); return page.html }, body: { cancel: async () => { cancels++ } } }
  }
  try { await assert.rejects(run(), error => unavailable(error) && error.status === 307); assert.deepEqual(requests, expected); assert.equal(texts, 2); assert.equal(cancels, 1) }
  finally { globalThis.fetch = saved }
})

test('historical sold-domain200 is unavailable rather than an authoritative empty inventory', async () => {
  const sold = '<h1>bizmatics.com is for sale</h1>GoDaddy https://forsale.godaddy.com/'
  await assert.rejects(run({ fetchPage: async url => ({ status: 200, url, html: url === SOLD_DOMAIN_URL ? sold : pages[0].html }) }), unavailable)
})

test('transport unavailability does not become zero jobs or trigger three duplicate probes', async () => {
  let calls = 0
  const cause = Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } })
  await assert.rejects(run({ fetchPage: async () => { calls++; throw cause } }), error => unavailable(error) && error.cause === cause)
  assert.equal(calls, 1)
})

for (const status of [403, 429, 502]) {
  test(`original HTTP${status} precedes foreign URLs and rejecting bodies`, async () => {
    let calls = 0, texts = 0, cancels = 0
    const saved = globalThis.fetch
    globalThis.fetch = async () => { calls++; return { status, url: 'https://foreign.invalid/', headers: new Headers(),
      text: async () => { texts++; throw Error('unread body') }, body: { cancel: async () => { cancels++; throw Error('cleanup') } } } }
    try { await assert.rejects(run(), error => error.status === status); assert.equal(calls, 1); assert.equal(texts, 0); assert.equal(cancels, 1) }
    finally { globalThis.fetch = saved }
  })
}

test('unreviewed redirect cannot borrow domain-sale diagnosis', async () => {
  for (const target of ['https://other.invalid/forsale/www.bizmatics.com', 'https://forsale.godaddy.com/forsale/other.com', 'http://forsale.godaddy.com/forsale/www.bizmatics.com', 'https://user@forsale.godaddy.com/forsale/www.bizmatics.com']) {
    await assert.rejects(run({ fetchPage: async url => url === SOLD_DOMAIN_URL ? { status: 307, url, headers: new Headers({ location: target }) } : pages[expected.indexOf(url)] }), error => error.status === 307 && error.failureKind !== 'source_inventory_unavailable')
  }
})

test('caller cancellation wins before reads and after injected transport rejection', async () => {
  const controller = new AbortController(), reason = Error('stop caller')
  controller.abort(reason)
  let calls = 0
  await assert.rejects(run({ signal: controller.signal, fetchPage: async () => { calls++; return pages[0] } }), error => error === reason)
  assert.equal(calls, 0)
  const active = new AbortController()
  await assert.rejects(run({ signal: active.signal, fetchPage: async () => { active.abort(reason); throw Error('later reader') } }), error => error === reason)
})

test('unrelated200 and invalid status remain unqualified contract failures', async () => {
  await assert.rejects(run({ fetchPage: async () => ({ status: 200, url: HOMEPAGE_URL, html: '<h1>Current unknown publisher</h1>' }) }), /verified homepage shell/i)
  for (const status of [null, '200', 0, 700]) await assert.rejects(run({ fetchPage: async () => ({ ...pages[0], status }) }), /HTTP status unavailable/)
})
