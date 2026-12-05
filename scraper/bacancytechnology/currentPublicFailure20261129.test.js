import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { JOBS_PAGE_URL, run } from './script.js'

const original = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-public-20261129.json.gz', import.meta.url))))
const page = () => ({ status: original.status, url: original.url, body: Buffer.from(original.bodyBase64, 'base64').toString() })
const denied = error => error.status === 403 && error.requestedUrl === JOBS_PAGE_URL
  && error.sourceScopeComplete === false && error.lifecycleCleanupAllowed === false

test('genuine current Cloudflare403 remains a refused inventory, not zero jobs', async () => {
  let calls = 0
  await assert.rejects(run({ fetchPage: async url => { calls++; assert.equal(url, JOBS_PAGE_URL); return page() } }), denied)
  assert.equal(calls, 1)
})

for (const cleanup of ['resolve', 'throw', 'reject', 'never']) {
  test(`known403 survives unread body/cleanup ${cleanup}`, async () => {
    let texts = 0, cancels = 0
    const saved = globalThis.fetch
    globalThis.fetch = async () => ({ status: 403, url: JOBS_PAGE_URL, headers: new Headers(),
      text: async () => { texts++; throw Error('refused reader must not run') },
      body: { cancel() { cancels++; if (cleanup === 'throw') throw Error('cleanup'); if (cleanup === 'reject') return Promise.reject(Error('cleanup')); if (cleanup === 'never') return new Promise(() => {}); return Promise.resolve() } },
    })
    try { await assert.rejects(run(), denied); assert.equal(texts, 0); assert.equal(cancels, 1) }
    finally { globalThis.fetch = saved }
  })
}

test('known200 challenge headers stop before the page body and use blocked classification', async () => {
  let texts = 0
  const saved = globalThis.fetch
  globalThis.fetch = async () => ({ status: 200, url: JOBS_PAGE_URL, headers: new Headers({ 'cf-mitigated': 'challenge' }),
    text: async () => { texts++; throw Error('unexpected reader') }, body: { cancel: async () => {} } })
  try { await assert.rejects(run(), error => error.status === 200 && error.accessChallenge === true); assert.equal(texts, 0) }
  finally { globalThis.fetch = saved }
})

test('caller cancellation prevents reads and is passed into the real default fetch', async () => {
  const controller = new AbortController(), reason = Error('stop caller')
  controller.abort(reason)
  let calls = 0
  await assert.rejects(run({ signal: controller.signal, fetchPage: async () => { calls++; return page() } }), error => error === reason)
  assert.equal(calls, 0)
  const active = new AbortController(), saved = globalThis.fetch
  globalThis.fetch = async (url, options) => { assert.equal(url, JOBS_PAGE_URL); assert.ok(options.signal); active.abort(reason); assert.equal(options.signal.reason, reason); throw Error('later transport') }
  try { await assert.rejects(run({ signal: active.signal }), error => error === reason) }
  finally { globalThis.fetch = saved }
})

test('no status coercion and no accidental accessible-page qualification', async () => {
  for (const status of [null, '403', 0, 700]) await assert.rejects(run({ fetchPage: async () => ({ ...page(), status }) }), /HTTP status unavailable/)
  await assert.rejects(run({ fetchPage: async () => ({ status: 200, url: JOBS_PAGE_URL, body: '<h1>New public careers</h1>' }) }), /verified Cloudflare-blocked Bacancy jobs surface/i)
})
