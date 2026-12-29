import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { AMNET_SYSTEMS_CATALOG } from './catalog.js'
import { LEGACY_CURRENT_OPENINGS_URL, run } from './script.js'

const { companyCareerPage, historicalCareersUrl, homepageUrl } = AMNET_SYSTEMS_CATALOG
// Minimal synthetic tests for the reviewed publisher and the boundaries around it.
const document = (url, title, body) => `<html><head><title>${title}</title>
  <link rel="canonical" href="${url}">
  <meta property="og:url" content="${url}">
  <meta property="og:site_name" content="Amnet">
</head><body>${body}</body></html>`
const home = document(homepageUrl, 'Amnet | Content, Learning, Accessibility and AI Solutions',
  '<a href="/life-at-amnet">Life at Amnet</a>')
const currentCareers = document(companyCareerPage, 'Life at Amnet | Careers, Culture &amp; Growth', `
  <a href="#careers">See current openings</a>
  <section id="careers" aria-labelledby="cr-h">
    <p>CURRENT OPENINGS</p><h2 id="cr-h">Scale new career heights with us.</h2>
    <p>Send us your résumé and tell us where you would like to grow. Many of our senior people joined as freshers.</p>
    <a href="/cdn-cgi/l/email-protection#opaque">Email your résumé</a><a href="/cdn-cgi/l/email-protection">[email protected]</a>
  </section>`)

function response(url, body, status = 200) {
  const result = new Response(body, { status, headers: { 'content-type': 'text/html; charset=UTF-8' } })
  Object.defineProperty(result, 'url', { value: url })
  return result
}

function currentTransport(calls, careersHtml = currentCareers, homepageHtml = home) {
  return async (url, init) => {
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    calls.push(url)
    if (url === homepageUrl) return response(url, homepageHtml)
    assert.equal(url, companyCareerPage)
    return response(url, careersHtml)
  }
}

test('Amnet treats protected general résumé intake as a vacancy coverage hold', async () => {
  const calls = []
  const jobs = await run({ fetchImpl: currentTransport(calls) })
  assert.deepEqual(calls, [homepageUrl, companyCareerPage])
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.genericResumeIntake, true)
  assert.equal(jobs.nativeCollectionEvidence.contactAddressVerified, false)
  assert.equal(readInventoryEvidence(jobs)?.status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs)?.indiaFacetCount, null)
  assert.equal(readInventoryEvidence(jobs)?.lifecycleCleanupAllowed, false)
})

test('Amnet requires the actual current homepage declaration before reading careers', async () => {
  const calls = []
  const wrongLink = home.replace('href="/life-at-amnet"', 'href="https://unreviewed.example/jobs/"')
  await assert.rejects(run({ fetchImpl: currentTransport(calls, currentCareers, wrongLink) }),
    error => error.abortRetries === true && /no longer declares its canonical careers page/.test(error.message))
  assert.deepEqual(calls, [homepageUrl])
})

test('Amnet does not read a newly declared recruiting surface', async () => {
  const calls = []
  const withJobBoard = currentCareers.replace('</body>', '<a href="https://jobs.lever.co/example">Open jobs</a></body>')
  await assert.rejects(run({ fetchImpl: currentTransport(calls, withJobBoard) }),
    error => error.softFailure === true && /now declares a public job/.test(error.message))
  assert.deepEqual(calls, [homepageUrl, companyCareerPage])
})

test('Amnet holds on a terminal denial without requesting adjacent routes', async () => {
  const calls = []
  const jobs = await run({ fetchImpl: async (url) => {
    calls.push(url)
    assert.equal(url, homepageUrl)
    return response(url, '<title>Attention Required! | Cloudflare</title>', 403)
  } })
  assert.deepEqual(calls, [homepageUrl])
  assert.equal(jobs.nativeCollectionEvidence.publisherVerified, false)
  assert.equal(jobs.nativeCollectionEvidence.failureKind, 'blocked_or_access_denied')
  assert.equal(readInventoryEvidence(jobs)?.reason, 'amnet-corporate-access-challenge-http-403')
  assert.equal(readInventoryEvidence(jobs)?.lifecycleCleanupAllowed, false)
})

test('Amnet preserves the historical parsed callback with a scoped hold', async () => {
  const calls = []
  const jobs = await run({ fetchPage: async (url) => {
    calls.push(url)
    if (url === historicalCareersUrl) {
      return { status: 200, html: '<h1>Life at Amnet</h1><h2>Current Openings</h2><p>Email your resume to careers@amnet.com</p>' }
    }
    assert.equal(url, LEGACY_CURRENT_OPENINGS_URL)
    return { status: 404, html: '<title>Page not found - Amnet</title>' }
  } })
  assert.deepEqual(calls, [historicalCareersUrl, LEGACY_CURRENT_OPENINGS_URL])
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs)?.reason, 'amnet-historical-resume-intake-vacancy-inventory-unverified')
  assert.equal(readInventoryEvidence(jobs)?.lifecycleCleanupAllowed, false)
})
