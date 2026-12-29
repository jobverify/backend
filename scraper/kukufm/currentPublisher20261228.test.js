import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import profile from './currentProfile20261219.json' with { type: 'json' }

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/publisher-context-20261228.json.gz', import.meta.url))))
const provider = getScraperCatalog().find(row => row.source === 'kukufm')

function replay(change = (_index, content) => content) {
  const requests = []
  const boundary = new Error('End of the captured publisher and iframe module context')
  const result = createCatalogScraper(provider).run({ requestIntervalMs: 0, fetchImpl: async (url, options) => {
    const index = requests.length
    requests.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    if (index === 3 && url === profile.native.programmes[0].url) throw boundary
    const packet = packets[index]
    assert.ok(packet)
    assert.equal(url, packet.url)
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
    return Object.defineProperty(new Response(change(index, bytes.toString('utf8')), { status: packet.status, headers: packet.headers }),
      'url', { value: packet.responseUrl })
  } })
  return { requests, result, boundary }
}

test('Kuku FM’s captured module differs from its reviewed predecessor only by the same loader identifier', () => {
  const current = Buffer.from(packets[2].bodyBase64, 'base64').toString('utf8')
  assert.equal(current.split('74284').length, 3)
  assert.equal(current.replaceAll('74284', '81562'), profile.corporate.iframeProgramme.wholeSource)
})

test('the registered Kuku FM scraper reaches its reviewed native programs after the new publisher pair', async () => {
  const { result, requests, boundary } = replay()
  await assert.rejects(result, error => error === boundary)
  assert.deepEqual(requests, [...packets.map(row => row.url), profile.native.programmes[0].url])
})

for (const [label, phase, edit, reason] of [
  ['an unreviewed publisher change', 1, body => body.replace('</head>', '<meta name="other" content="value"></head>'),
    /current whole corporate iframe context changed/],
  ['a current publisher paired with the earlier iframe program', 2, () => profile.corporate.iframeProgramme.wholeSource,
    /complete authored iframe consumer changed/],
]) {
  test('Kuku FM stops before native role acquisition for ' + label, async () => {
    const { result, requests } = replay((index, content) => index === phase ? edit(content) : content)
    await assert.rejects(result, reason)
    assert.equal(requests.length, phase + 1)
  })
}
