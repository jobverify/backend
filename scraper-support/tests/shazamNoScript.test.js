import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

import {
  COMPANY, HOMEPAGE_URL, OFFICIAL_BRAND_NAME, SOURCE, VERIFIED_ON,
  containsLiteralBacklogRow, createShazamNoScraper, hasVerifiedShazamBrandPageSignal,
} from '../../scraper/shazamno/script.js'

const SHAZAM_HTML = [
  '<!doctype html><html lang="en"><head>',
  '<title>Shazam - Music Discovery, Charts &amp; Song Lyrics</title>',
  '<link rel="canonical" href="https://www.shazam.com/en-us">',
  '</head><body><main><h1>Name songs in seconds</h1>',
  '<h2>Find music, concerts and more with Shazam</h2></main>',
  '<footer><h2>Shazam Footer</h2><h3>Company</h3>',
  '<a href="https://jobs.apple.com/en-us/search?sort=relevance&amp;search=shazam">Careers</a>',
  '<p>Copyright 2026 Apple Inc. and its affiliates</p>',
  '</footer></body></html>',
].join('\n')

const makeResponse = (url, html, status = 200, headers = {}) => {
  const response = new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...headers } })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

test('Shazam? no keeps the canonical brand publisher and exact noisy row identity distinct', () => {
  assert.equal(SOURCE, 'shazamno')
  assert.equal(COMPANY, 'Shazam? no')
  assert.equal(OFFICIAL_BRAND_NAME, 'Shazam')
  assert.equal(HOMEPAGE_URL, 'https://www.shazam.com/en-us')
  assert.equal(VERIFIED_ON, '2026-12-28')
  assert.equal(hasVerifiedShazamBrandPageSignal(SHAZAM_HTML), true)
  assert.equal(hasVerifiedShazamBrandPageSignal(SHAZAM_HTML.replace('<footer>', '<footer hidden>')), false)
  assert.equal(containsLiteralBacklogRow(SHAZAM_HTML), false)
})

test('Shazam holds the exact row even when the product footer declares Apple Careers', async () => {
  const calls = []
  const jobs = await createShazamNoScraper().run({ fetchImpl: async (url, init) => {
    calls.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    return makeResponse(url, SHAZAM_HTML)
  } })

  assert.deepEqual(calls, [HOMEPAGE_URL])
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reason, 'shazamno-exact-employer-identity-unverified')
  assert.equal(readInventoryEvidence(jobs).firstParty, false)
  assert.equal(jobs.nativeCollectionEvidence.brandPublisherVerified, true)
  assert.equal(jobs.nativeCollectionEvidence.recruitingEmployerVerified, false)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Shazam brand verification accepts a variable marketing title with corroborated identity', () => {
  const titleChanged = SHAZAM_HTML.replace('Shazam - Music Discovery, Charts &amp; Song Lyrics', 'Explore the latest music')
  assert.equal(hasVerifiedShazamBrandPageSignal(titleChanged), true)
  assert.equal(hasVerifiedShazamBrandPageSignal(titleChanged.replace('shazam.com/en-us', 'example.test/')), false)
})

test('Shazam keeps a literal row mention in review without assigning an employer', async () => {
  const mentioned = SHAZAM_HTML.replace('<main>', '<main><p>Shazam? no</p>')
  assert.equal(containsLiteralBacklogRow(mentioned), true)
  assert.equal(containsLiteralBacklogRow(SHAZAM_HTML.replace('<main>', '<main><template>Shazam? no</template>')), false)
  const jobs = await createShazamNoScraper().run({ fetchImpl: async url => {
    assert.equal(url, HOMEPAGE_URL)
    return makeResponse(url, mentioned)
  } })
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).reason, 'shazamno-exact-employer-identity-review-required')
  assert.equal(jobs.nativeCollectionEvidence.exactRowTextObserved, true)
  assert.equal(jobs.nativeCollectionEvidence.recruitingEmployerVerified, false)
})

test('Shazam holds the initial access boundary and never follows a publisher redirect', async () => {
  for (const status of [302, 403]) {
    const calls = []
    const jobs = await createShazamNoScraper().run({ fetchImpl: async url => {
      calls.push(url)
      return makeResponse(url, null, status, { location: 'https://jobs.apple.com/en-us/search' })
    } })
    assert.deepEqual(calls, [HOMEPAGE_URL])
    assert.equal(jobs.length, 0)
    assert.equal(readInventoryEvidence(jobs).reason, 'shazamno-configured-publisher-http-' + status)
    assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
    assert.equal(jobs.nativeCollectionEvidence.brandPublisherVerified, false)
    assert.equal(jobs.nativeCollectionEvidence.accessBoundary, status === 403)
  }
})
