import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const careersShellHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>KreditBee</title>
  </head>
  <body>
    <div id="app"></div>
    <script defer src="/react/runtime-main.31a1b939d85abc3049a1.js"></script>
    <script defer src="/react/main.4c3987ab6f4e3d7b8891.js"></script>
  </body>
</html>
`

const detailShellHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>KreditBee</title>
  </head>
  <body>
    <div id="app"></div>
    <script defer src="/react/runtime-main.31a1b939d85abc3049a1.js"></script>
    <script defer src="/react/main.4c3987ab6f4e3d7b8891.js"></script>
  </body>
</html>
`

const sitemapXml = `
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://www.kreditbee.in/careers</loc>
  </url>
  <url>
    <loc>https://www.kreditbee.in/about-us</loc>
  </url>
</urlset>
`

const sitemapWithDetailUrlsXml = `
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://www.kreditbee.in/careers</loc>
  </url>
  <url>
    <loc>https://www.kreditbee.in/careers/data-engineer</loc>
  </url>
</urlset>
`

const trustworthyDetailHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Data Engineer | KreditBee Careers</title>
  </head>
  <body>
    <main>
      <h1>Data Engineer</h1>
      <h2>Job Description</h2>
      <p>Build and maintain production data pipelines.</p>
      <h2>Job Requirements</h2>
      <p>Experience with distributed data systems.</p>
      <p>Need More Details?</p>
      <label>Position Applied</label>
    </main>
  </body>
</html>
`

const loadKreditBeeModule = async () => {
  try {
    return await import('../../scraper/kreditbee/script.js')
  } catch {
    assert.fail('Expected KreditBee scraper module at ../../scraper/kreditbee/script.js')
  }
}

test('KreditBee pins the verified careers shell, sitemap, and non-verifiable detail-route signals', async () => {
  const kreditbee = await loadKreditBeeModule()

  assert.equal(kreditbee.SOURCE, 'kreditbee')
  assert.equal(kreditbee.COMPANY_NAME, 'KreditBee')
  assert.equal(kreditbee.CAREERS_URL, 'https://www.kreditbee.in/careers')
  assert.equal(kreditbee.SITEMAP_URL, 'https://www.kreditbee.in/sitemap.xml')
  assert.deepEqual(kreditbee.VERIFIED_DETAIL_PROBE_URLS, [
    'https://www.kreditbee.in/careers/data-engineer',
    'https://www.kreditbee.in/careers/Team-Lead',
  ])
  assert.equal(kreditbee.VERIFIED_ON, '2026-12-29')
  assert.equal(kreditbee.hasVerifiedCareersShellSignal(careersShellHtml), true)
  assert.deepEqual(kreditbee.extractCareerUrlsFromSitemap(sitemapXml), [
    'https://www.kreditbee.in/careers',
  ])
  assert.equal(kreditbee.hasVerifiedSitemapShape(sitemapXml), true)
  assert.equal(kreditbee.hasTrustworthyPublicJobDetailSignal(detailShellHtml), false)
  assert.equal(kreditbee.hasNonVerifiableDetailShell(detailShellHtml), true)
  assert.equal(kreditbee.hasTrustworthyPublicJobDetailSignal(trustworthyDetailHtml), true)
})

test('KreditBee returns [] while the official careers surface remains non-verifiable', async () => {
  const kreditbee = await loadKreditBeeModule()
  const requestedUrls = []

  const jobs = await kreditbee.createKreditBeeScraper().run({
    fetchText: async (url) => {
      requestedUrls.push(url)

      if (url === kreditbee.CAREERS_URL) return careersShellHtml
      if (url === kreditbee.SITEMAP_URL) return sitemapXml
      if (kreditbee.VERIFIED_DETAIL_PROBE_URLS.includes(url)) return detailShellHtml

      throw new Error(`Unexpected KreditBee fixture URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [
    kreditbee.CAREERS_URL,
    kreditbee.SITEMAP_URL,
    'https://www.kreditbee.in/careers/data-engineer',
    'https://www.kreditbee.in/careers/Team-Lead',
  ])
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs)?.reason, 'kreditbee-historical-text-inventory-unverified')
  assert.equal(readInventoryEvidence(jobs)?.lifecycleCleanupAllowed, false)
})

test('KreditBee fails closed when the first-party surface becomes a trustworthy public jobs contract', async () => {
  const kreditbee = await loadKreditBeeModule()

  await assert.rejects(
    kreditbee.createKreditBeeScraper().run({
      fetchText: async (url) => {
        if (url === kreditbee.CAREERS_URL) return '<html><body><h1>Careers</h1></body></html>'
        if (url === kreditbee.SITEMAP_URL) return sitemapXml
        if (kreditbee.VERIFIED_DETAIL_PROBE_URLS.includes(url)) return detailShellHtml
        throw new Error(`Unexpected KreditBee fixture URL: ${url}`)
      },
    }),
    /careers shell/i,
  )

  await assert.rejects(
    kreditbee.createKreditBeeScraper().run({
      fetchText: async (url) => {
        if (url === kreditbee.CAREERS_URL) return careersShellHtml
        if (url === kreditbee.SITEMAP_URL) return sitemapWithDetailUrlsXml
        if (kreditbee.VERIFIED_DETAIL_PROBE_URLS.includes(url)) return detailShellHtml
        throw new Error(`Unexpected KreditBee fixture URL: ${url}`)
      },
    }),
    /sitemap now exposes public career detail urls/i,
  )

  await assert.rejects(
    kreditbee.createKreditBeeScraper().run({
      fetchText: async (url) => {
        if (url === kreditbee.CAREERS_URL) return careersShellHtml
        if (url === kreditbee.SITEMAP_URL) return sitemapXml
        if (url === 'https://www.kreditbee.in/careers/data-engineer') return trustworthyDetailHtml
        if (url === 'https://www.kreditbee.in/careers/Team-Lead') return detailShellHtml
        throw new Error(`Unexpected KreditBee fixture URL: ${url}`)
      },
    }),
    /detail route now exposes trustworthy public job content/i,
  )
})

const publisherClient = '/react/main.b8751244a78fa7155845.js'
// Synthetic controls exercising the current declaration checks without network dependencies.
const currentPublisherShell = `<html><head><title>KreditBee</title>
    <script defer src="/react/runtime-main.c18c8069240bca6289d2.js"></script>
    <script defer src="${publisherClient}"></script></head><body><div id="app"></div></body></html>`

function reply(url, body, status = 200, headers = { 'content-type': 'text/html' }) {
  const response = new Response(body, { status, headers })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

test('KreditBee requires an active employer program before reading the program', async () => {
  const kreditbee = await loadKreditBeeModule()
  let reads = 0
  await assert.rejects(kreditbee.run({ fetchImpl: async (url) => {
    reads++
    assert.equal(url, kreditbee.CAREERS_URL)
    const inactive = currentPublisherShell.replace(`<script defer src="${publisherClient}"></script>`,
      `<template><script defer src="${publisherClient}"></script></template>`)
    return reply(url, inactive)
  } }), error => error.softFailure === true && /active program declaration/.test(error.message))
  assert.equal(reads, 1)
})

test('KreditBee requires the reviewed company program bytes before reading Darwinbox', async () => {
  const kreditbee = await loadKreditBeeModule()
  const seen = []
  await assert.rejects(kreditbee.run({ fetchImpl: async (url, init) => {
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    seen.push(url)
    if (url === kreditbee.CAREERS_URL) return reply(url, currentPublisherShell)
    assert.equal(url, new URL(publisherClient, kreditbee.CAREERS_URL).href)
    return reply(url, '/* synthetic changed program */', 200, { 'content-type': 'application/javascript' })
  } }), error => error.abortRetries === true && /careers navigation binding/.test(error.message))
  assert.equal(seen.length, 2)
})

test('KreditBee stops immediately on an HTTP 200 challenge or login redirect', async () => {
  const kreditbee = await loadKreditBeeModule()
  for (const [status, body, headers, classification] of [
    [200, '<title>Just a moment...</title>', { 'content-type': 'text/html' }, 'access-challenge'],
    [302, '', { location: '/login' }, 'login-required'],
  ]) {
    let reads = 0
    const jobs = await kreditbee.run({ fetchImpl: async (url) => {
      reads++
      assert.equal(url, kreditbee.CAREERS_URL)
      return reply(url, body, status, headers)
    } })
    const inventory = readInventoryEvidence(jobs)
    assert.equal(reads, 1)
    assert.equal(jobs.length, 0)
    assert.equal(jobs.nativeCollectionEvidence.publisherVerified, false)
    assert.equal(jobs.nativeCollectionEvidence.failureKind, 'blocked_or_access_denied')
    assert.equal(inventory.status, 'coverage-gap')
    assert.equal(inventory.reason, `kreditbee-darwinbox-publisher-${classification}-http-${status}`)
    assert.equal(inventory.lifecycleCleanupAllowed, false)
  }
})
