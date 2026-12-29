import assert from 'node:assert/strict'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

import {
  FIRST_PARTY_ROOT_URL,
  createWestsideScraper,
  hasVerifiedOfficialSurface,
} from './script.js'
import { TRENT_CORPORATE_CAREERS, TRENT_CORPORATE_HOME, TRENT_SHARED_BOARD } from './currentCorporate.js'

const homepageHtml = `
  <html>
    <head><title>Westside - Fashion and Lifestyle</title></head>
    <body>
      <h1>Westside</h1>
      <p>India's fashion and lifestyle destination.</p>
    </body>
  </html>
`

const homepageHtmlWithGenericApplyLanguage = `
  <html>
    <head><title>Westside - A Tata Enterprise | Best Online Shopping Site in India</title></head>
    <body>
      <h1>Westside</h1>
      <p>Discover fashion, beauty, and home essentials online.</p>
      <button>Apply Coupon</button>
    </body>
  </html>
`

test('official surface helper requires the Westside first-party brand signal', () => {
  assert.equal(hasVerifiedOfficialSurface(homepageHtml), true)
  assert.equal(hasVerifiedOfficialSurface(homepageHtmlWithGenericApplyLanguage), true)
  assert.equal(hasVerifiedOfficialSurface('<html><body>Careers</body></html>'), false)
})

test('decoded retail homepage alone cannot establish current Westside inventory', async () => {
  const requestedUrls = []
  await assert.rejects(createWestsideScraper().run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      assert.equal(url, FIRST_PARTY_ROOT_URL)
      return homepageHtml
    },
  }), /decoded-only transport cannot qualify/)

  assert.deepEqual(requestedUrls, [])
})

const publishedPages = [
  [FIRST_PARTY_ROOT_URL, 'Westside - A Tata Enterprise | Best Online Shopping Site in India', 'https://westside.com/', 'Corporate', TRENT_CORPORATE_HOME],
  [TRENT_CORPORATE_HOME, 'Trent Limited', TRENT_CORPORATE_HOME, 'Careers', TRENT_CORPORATE_CAREERS],
  [TRENT_CORPORATE_CAREERS, 'Careers – Trent Limited', TRENT_CORPORATE_CAREERS, 'To explore opportunities at Trent, please click here', TRENT_SHARED_BOARD],
]

function corporateReplay(transform = input => input) {
  const calls = []
  const provider = getScraperCatalog().find(row => row.source === 'westside')
  const run = createCatalogScraper(provider).run({ fetchImpl: async (url, init) => {
    assert.deepEqual([url, init.method, init.redirect, init.credentials, init.body], [publishedPages[calls.length]?.[0], 'GET', 'manual', 'omit', undefined])
    const [, title, canonical, label, href] = publishedPages[calls.length]
    calls.push(url)
    const html = `<html><head><title>${title}</title><link rel="canonical" href="${canonical}"></head><body><a href="${href}">${label}</a></body></html>`
    const packet = transform({ url, html, status: 200, headers: { 'content-type': 'text/html' } })
    return Object.defineProperty(new Response(packet.html, { status: packet.status, headers: packet.headers }), 'url', { value: url })
  } })
  return { calls, provider, run }
}

test('registered Westside preserves the declared Trent board with unknown Westside vacancy coverage', async () => {
  const replay = corporateReplay()
  const jobs = await replay.run
  assert.deepEqual(replay.calls, publishedPages.map(([url]) => url))
  assert.deepEqual(jobs, [])
  assert.equal(replay.provider.verifiedPublicJobCount, null)
  assert.equal(replay.provider.verifiedIndiaJobCount, null)
  assert.equal(replay.provider.lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readSourceObservationEvidence(jobs, 'westside').observedRecordCount, 2)
  assert.equal(jobs.nativeCollectionEvidence.observations[1].declaredBoard, TRENT_SHARED_BOARD)
})

test('registered Westside stops if the Westside corporate delegation changes', async () => {
  const replay = corporateReplay(packet => ({ ...packet, html: packet.html.replace(TRENT_CORPORATE_HOME, 'https://jobs.example.test/') }))
  await assert.rejects(replay.run, /active Westside corporate delegation changed/)
  assert.deepEqual(replay.calls, [FIRST_PARTY_ROOT_URL])
})

test('registered Westside stops on a terminal response before reading its body', async () => {
  let bodyRead = false
  const replay = corporateReplay(packet => packet.url === TRENT_CORPORATE_HOME ? { ...packet, status: 429, headers: { 'retry-after': '90' },
    html: new ReadableStream({ pull(controller) { bodyRead = true; controller.close() } }, { highWaterMark: 0 }) } : packet)
  await assert.rejects(replay.run, error => error.status === 429 && error.abortRetries && error.lifecycleCleanupAllowed === false
    && error.sourceAudit?.responses.at(-1).retryAfter === '90')
  assert.deepEqual(replay.calls, [FIRST_PARTY_ROOT_URL, TRENT_CORPORATE_HOME])
  assert.equal(bodyRead, false)
})
