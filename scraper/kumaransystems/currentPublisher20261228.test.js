import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-publisher-20261228.json.gz', import.meta.url))))
const provider = getScraperCatalog().find(row => row.source === 'kumaransystems')
const board = 'https://careers.kumaran.com/jobs/Careers'
const fingerprint = bytes => createHash('sha256').update(bytes).digest('hex')

function matchesPrevious({ bodyBase64 }, names, previous) {
  let text = Buffer.from(bodyBase64, 'base64').toString('utf8')
  for (const [current, historical] of names) {
    assert.equal(text.split(current).length, 2)
    text = text.replace(current, historical)
  }
  assert.equal(fingerprint(text), previous)
}

async function replay(edit = () => {}) {
  const requests = []
  const boundary = new Error('End of the captured publisher requests')
  let caught
  try {
    await createCatalogScraper(provider).run({ requestIntervalMs: 0, fetchImpl: async (url, options) => {
      const packet = packets[requests.length]
      requests.push(url)
      assert.equal(options.method, 'GET')
      assert.equal(options.credentials, 'omit')
      assert.equal(options.redirect, 'manual')
      if (requests.length === 4 && url === board) throw boundary
      assert.ok(packet, 'Only captured publisher requests')
      assert.equal(packet.url, url)
      const bytes = Buffer.from(packet.bodyBase64, 'base64')
      assert.equal(bytes.length, packet.bytes)
      assert.equal(fingerprint(bytes), packet.sha256)
      const changed = { ...packet, body: bytes.toString('utf8') }
      edit(changed, requests.length)
      return Object.defineProperty(new Response(changed.body, { status: changed.status, headers: changed.headers }),
        'url', { value: changed.responseUrl })
    } })
  } catch (error) {
    caught = error
  }
  return { requests, caught, boundary }
}

test('only declared asset filenames differ from the previously reviewed Kumaran fingerprints', () => {
  matchesPrevious(packets[0], [
    ['Navigation.BaH5TBLs.js', 'Navigation.CAc1KXGF.js'],
    ['Careers.Ddc1Sx3z.js', 'Careers.pBQTnVGU.js'],
    ['NewsletterSignup.D6Xjv2ol.js', 'NewsletterSignup.BqRN_aVX.js'],
    ['CookieBanner.-8vPzBuH.js', 'CookieBanner.COeZuU2b.js'],
  ], '3c9c276496f8f4b68693ebfa95f68ffff1af8106181114186a813b50f42c0a1a')
  matchesPrevious(packets[1], [
    ['HeroBreadcrumb.D-E5rQr0.js', 'HeroBreadcrumb.Zan_VDTu.js'],
    ['icons.BxUy_cPm.js', 'icons.B0-rbkzW.js'],
  ], '3e9af068ad4c5e8ada3073151046941b001ce89a22901cd3359ef24d9929eafa')
})

test('the registered Kumaran source reaches the same native board after all current publisher checks', async () => {
  const { requests, caught, boundary } = await replay()
  assert.equal(caught, boundary)
  assert.deepEqual(requests, [...packets.map(row => row.url), board])
})

for (const [name, phase, mutate, reason] of [
  ['a mixed publisher deployment', 1, packet => { packet.body = packet.body.replace('Careers.Ddc1Sx3z.js', 'Careers.pBQTnVGU.js') },
    /whole current first-party publisher tuple changed/],
  ['a changed widget program', 2, packet => { packet.body += '\nvoid 0;' },
    /whole declared public widget program changed/],
  ['a foreign successful component URL', 2, packet => { packet.responseUrl = 'https://unrelated.example/Careers.Ddc1Sx3z.js' },
    /unexpected final URL/],
]) {
  test('Kumaran stops before the native board for ' + name, async () => {
    const { requests, caught } = await replay((packet, index) => { if (index === phase) mutate(packet) })
    assert.match(caught?.message ?? '', reason)
    assert.equal(requests.length, phase)
  })
}
