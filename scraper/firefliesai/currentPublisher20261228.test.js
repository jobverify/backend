import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { run } from './script.js'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'

const captured = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-home-20261228.json.gz', import.meta.url))))
const html = Buffer.from(captured.bodyBase64, 'base64').toString('utf8')
const board = 'https://jobs.gem.com/fireflies'
const provider = getScraperCatalog().find(value => value.source === 'firefliesai')

function replay(t, original) {
  const requests = []
  const prefixComplete = new Error('Genuine homepage replay ends before the Gem board response')
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    if (url === board) throw prefixComplete
    assert.equal(url, captured.url)
    return Object.defineProperty(new Response(original, { status: captured.status, headers: captured.headers }), 'url', { value: captured.responseUrl })
  })
  return { requests, prefixComplete }
}

test('the registered Fireflies source follows the genuine new title to the exact declared Gem board', async t => {
  const { requests, prefixComplete } = replay(t, html)
  await assert.rejects(createCatalogScraper(provider).run(), error => error === prefixComplete)
  assert.deepEqual(requests, [captured.url, board])
})

test('the new Fireflies title cannot qualify a homepage with a foreign careers handoff', async t => {
  const changed = html.replaceAll(board, 'https://jobs.gem.com/foreign-publisher')
  assert.notEqual(changed, html)
  const { requests } = replay(t, changed)
  await assert.rejects(run(), /employer native board handoff changed/)
  assert.deepEqual(requests, [captured.url])
})
