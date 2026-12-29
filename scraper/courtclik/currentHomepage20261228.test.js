import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { CAREERS_URL, HOMEPAGE_URL, run } from './script.js'

const raw = gunzipSync(readFileSync(new URL('./fixtures/current-home-20261228.html.gz', import.meta.url)))
assert.equal(createHash('sha256').update(raw).digest('hex'), 'f66edce29e44fa5b0dbb59d2c75e014bc7723d2ed1d186684a49409c3a2a35f2')
const html = raw.toString('utf8')
const destination = new Error('Reached configured careers page')

function exchange(homepage = {}) {
  const calls = []
  const collect = () => run({ fetchPage: async url => {
    calls.push(url)
    if (url === CAREERS_URL) throw destination
    assert.equal(url, HOMEPAGE_URL)
    return { status: 200, url, html, ...homepage }
  } })
  return { calls, collect }
}

test('Courtclik accepts the current verified publisher after it removes a marketing line', async () => {
  const { calls, collect } = exchange()
  await assert.rejects(collect, error => error === destination)
  assert.deepEqual(calls, [HOMEPAGE_URL, CAREERS_URL])
})

test('Courtclik rejects a foreign response URL, changed canonical, and changed legal publisher', async () => {
  const changes = [
    { url: 'https://example.invalid/' },
    { html: html.replace('rel="canonical" href="https://www.courtclick.com"', 'rel="canonical" href="https://example.invalid/"') },
    { html: html.replaceAll('Digilaw Legal Software Pvt Ltd.', 'Example Software Pvt Ltd.') },
  ]
  for (const change of changes) {
    if (change.html !== undefined) assert.notEqual(change.html, html)
    const { calls, collect } = exchange(change)
    await assert.rejects(collect, /official homepage/)
    assert.deepEqual(calls, [HOMEPAGE_URL])
  }
})
