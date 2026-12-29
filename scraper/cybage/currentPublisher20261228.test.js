import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data-20261228/publisher-title.json.gz', import.meta.url))))
const provider = getScraperCatalog().find(row => row.source === 'cybage')
const currentTitle = 'Build Your Career with Cybage | Explore New Job Opportunities'

function replay(edit = (_index, html) => html) {
  const requests = []
  const boundary = new Error('End of the captured publisher and opening detail')
  const result = createCatalogScraper(provider).run({ fetchImpl: async (url, options) => {
    const index = requests.length
    requests.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    if (index === 2 && url === fixture[1].url) throw boundary
    const packet = fixture[index]
    assert.ok(packet, 'Only the captured public prefix is available')
    assert.equal(url, packet.url)
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
    return Object.defineProperty(new Response(edit(index, bytes.toString('utf8')), { status: packet.status, headers: packet.headers }),
      'url', { value: packet.responseUrl })
  } })
  return { result, requests, boundary }
}

test('the registered Cybage source accepts the current listing title and first role-specific detail', async () => {
  const { result, requests, boundary } = replay()
  await assert.rejects(result, error => error === boundary)
  assert.deepEqual(requests, [fixture[0].url, fixture[1].url, fixture[1].url])
})

const controls = [
  ['a foreign listing canonical', 0, html => html.replace('href="https://www.cybage.com/careers/open-positions"',
    'href="https://unrelated.example/careers/open-positions"')],
  ['a new listing base URL', 0, html => html.replace('</head>', '<base href="https://unrelated.example/"></head>')],
  ['the listing title on an individual role', 1, html => html.replace(/<title>[^<]*<\/title>/, '<title>' + currentTitle + '</title>')],
]
for (const [label, phase, change] of controls) {
  test('Cybage rejects ' + label, async () => {
    const { result, requests } = replay((index, html) => {
      if (index !== phase) return html
      const changed = change(html)
      assert.notEqual(changed, html)
      return changed
    })
    await assert.rejects(result, /publisher title, canonical or base changed/)
    assert.equal(requests.length, phase + 1)
  })
}
