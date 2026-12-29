import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { currentCareerHandoff } from './currentPublisher20261121.js'
import { HOME, LISTING } from './currentConstraints20261121.js'
import { createCheckoutComScraper } from './script.js'

const fixture = name => JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/' + name, import.meta.url))))
const current = fixture('current-corporate-20261226.json.gz')
const historical = fixture('current-acquisition-20261220.json.gz')
const body = Buffer.from(current.bodyBase64, 'base64')
assert.equal(body.length, current.bytes)
assert.equal(createHash('sha256').update(body).digest('hex'), current.sha256)
assert.equal(current.url, HOME)
assert.equal(current.responseUrl, HOME)
assert.equal(current.status, 200)
assert.equal(current.complete, true)
const html = body.toString('utf8')

const newIntegrity = 'sha384-QWdgDPv1YfLltq2F6RfAjNAc7pi0zP6qszdQpuCuhbNYUXJ7VaQazMZAAhUzGHee'
const oldIntegrity = 'sha384-WWhbpAVRbdtJHgEzpF9WXEM7g3LsomPVUAtOSuFjEy5rCA6y7mierU7Cn0P+X+vY'

test('registered Checkout.com follows the jobs handoff on the genuine December 26 publisher', async () => {
  const requests = []
  const sentinel = Error('jobs acquisition is outside this publisher regression')
  await assert.rejects(createCheckoutComScraper().run({ now: current.capturedAt, requestIntervalMs: 0, fetchImpl: async (url, init) => {
    requests.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    if (url === LISTING) throw sentinel
    assert.equal(url, HOME)
    return Object.defineProperty(new Response(body, { status: current.status, headers: current.headers }), 'url', { value: HOME })
  } }), () => requests.at(-1) === LISTING)
  assert.deepEqual(requests, [HOME, LISTING])
})

test('previous corporate deployment remains qualified', () => {
  const packet = historical.packets.find(item => item.url === HOME)
  assert.equal(currentCareerHandoff(Buffer.from(packet.bodyBase64, 'base64').toString('utf8'), historical.at).listingURL, LISTING)
})

for (const [label, mutate] of [
  ['mixed deployment integrity', page => page.replace(newIntegrity, oldIntegrity)],
  ['unreviewed program alongside the genuine declaration', page => page.replace('</body>', '<script>window.location="https://example.invalid/"</script></body>')],
]) {
  test('current corporate deployment rejects ' + label, () => {
    const modified = mutate(html)
    assert.notEqual(modified, html)
    assert.throws(() => currentCareerHandoff(modified, current.capturedAt), /whole programme\/declaration\/handoff context differs/)
  })
}

const listing = fixture('current-listing-20261228.json.gz')
const listingBody = Buffer.from(listing.bodyBase64, 'base64')
const proxy = 'https://ashby-careers-checkout-production.up.railway.app/api/jobs'
assert.equal(listing.url, LISTING)
assert.equal(listing.responseUrl, LISTING)
assert.equal(listing.status, 200)
assert.equal(listing.complete, true)
assert.equal(listingBody.length, listing.bytes)
assert.equal(createHash('sha256').update(listingBody).digest('hex'), listing.sha256)

for (const [label, listingHTML, accepts] of [
  ['matches the current connected proxy consumer', listingBody.toString('utf8'), true],
  ['rejects the old integrity mixed with the current URL', listingBody.toString('utf8').replace(newIntegrity, oldIntegrity), false],
]) {
  test('Checkout.com jobs page ' + label, async () => {
    const requests = []
    const stop = Error('proxy acquisition is outside the corporate deployment regression')
    await assert.rejects(createCheckoutComScraper().run({ now: listing.capturedAt, requestIntervalMs: 0, fetchImpl: async (url, init) => {
      requests.push(url)
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.credentials, 'omit')
      if (url === proxy) throw stop
      assert.ok([HOME, LISTING].includes(url))
      const packet = url === HOME ? current : listing
      return Object.defineProperty(new Response(url === HOME ? body : listingHTML, { status: packet.status, headers: packet.headers }), 'url', { value: url })
    } }), error => accepts ? requests.at(-1) === proxy : /current template adopted asset declarations differ/.test(error.message))
    assert.deepEqual(requests, accepts ? [HOME, LISTING, proxy] : [HOME, LISTING])
  })
}
