import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createFamAppScraper } from './script.js'
import { createFampayScraper } from '../fampay/script.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261218/current-publisher.json.gz', import.meta.url))))
const CLIENT = 'https://www.famapp.in/_next/static/chunks/2ms-o-oarw6yw.js'
const API = 'https://api.lever.co/v0/postings/fampay?mode=json'
const CAREERS = 'https://www.famapp.in/careers/'
function harness(mutate = () => {}) {
  const requests = []
  return { requests, fetchImpl: async input => {
    const url = String(input)
    requests.push(url)
    if (url === API) throw Object.assign(new Error('Reached declared current native tenant'), { nativeTenantReached: true })
    const row = fixture.packets.find(row => row.requestedUrl === url)
    assert.ok(row, 'Uncaptured request: ' + url)
    const state = { url, status: row.status, body: Buffer.from(row.bodyBase64, 'base64').toString(), headers: { ...row.headers } }
    mutate(state)
    return Object.defineProperty(new Response(state.body, { status: state.status, headers: state.headers }), 'url', { value: row.responseUrl })
  } }
}

test('FamApp and Fampay use the injected transport and current declared native client', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Uncaptured global fetch is forbidden') })
  for (const create of [createFamAppScraper, createFampayScraper]) {
    const h = harness()
    await assert.rejects(create().run(h), error => error.nativeTenantReached === true)
    assert.ok(h.requests.includes(CLIENT))
    assert.equal(h.requests.at(-1), API)
  }
})

test('a changed current recruitment client cannot qualify its declared feed', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Uncaptured global fetch is forbidden') })
  const h = harness(state => { if (state.url === CLIENT) state.body = state.body.replace('postings/fampay?mode=json', 'postings/another-employer?mode=json') })
  await assert.rejects(createFamAppScraper().run(h), /recruiting client profile requires review/)
  assert.ok(!h.requests.includes(API))
})

test('multiple accepted careers clients cannot qualify a mixed deployment', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Uncaptured global fetch is forbidden') })
  const h = harness(state => { if (state.url === CAREERS) state.body = state.body.replace('</head>', '<script src="/_next/static/chunks/2cyegqtq_3d48.js"></script></head>') })
  await assert.rejects(createFamAppScraper().run(h), /careers client declaration changed/)
  assert.ok(!h.requests.includes(API))
})

test('cancellation bounds an uncooperative initial publisher fetch and preserves its opaque reason', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Uncaptured global fetch is forbidden') })
  const controller = new AbortController(), reason = Object.freeze({ canceledByCaller: true })
  const pending = createFamAppScraper().run({ signal: controller.signal, fetchImpl: () => new Promise(() => {}) })
  setTimeout(() => controller.abort(reason), 5)
  await assert.rejects(pending, error => error === reason)
})

test('an initial public access block is retained and prevents further requests', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Uncaptured global fetch is forbidden') })
  for (const status of [401, 403, 429]) {
    const h = harness(state => { state.status = status })
    await assert.rejects(createFamAppScraper().run(h), error => error.status === status && error.abortRetries === true)
    assert.equal(h.requests.length, 1)
  }
})
