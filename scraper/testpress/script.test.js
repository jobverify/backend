import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import {
  ABOUT_URL, CAREERS_URL, COMPANY, HOMEPAGE_URL, SOURCE, createTestpressScraper,
  extractOutboundApplyUrl, hasOfficialAboutSignal, hasOfficialCareersSignal, hasOfficialHomepageSignal, hasPublicJobListingSignal,
} from './script.js'

const formUrl = 'https://zfrmz.com/TestpressFixture'
const employerCareersLink = '<a href="/careers/">Join us as Software Developer</a>'
const brandDocument = (url, title, content) => [
  '<!doctype html><html lang="en"><head><title>' + title + '</title>',
  '<link rel="canonical" href="' + url + '">',
  '<meta property="og:site_name" content="Testpress">',
  '</head><body><main>', content, '</main>',
  '<footer id="colophon"><p>Testpress Tech Labs</p><p>Corporate office, Chennai, India</p></footer></body></html>',
].join('')

const homepageHtml = brandDocument(HOMEPAGE_URL, 'Best LMS Software | Testpress',
  '<a href="/about-us/">About Us</a>' + employerCareersLink)
const aboutHtml = brandDocument(ABOUT_URL, 'About Us - Testpress',
  '<h2>Journey of Testpress</h2><h2>Birth of Testpress Online Exam Software (2014)</h2>' + employerCareersLink)
const careersHtml = brandDocument(CAREERS_URL, 'Careers - Testpress',
  '<article id="post-1070"><h2>Apply for Software Developer</h2><h2>Skills we expect</h2>'
  + '<p>Write maintainable software and communicate your design choices.</p>'
  + '<h2>Who should join us?</h2><a href="' + formUrl + '">Join us now</a></article>')
const originals = new Map([[HOMEPAGE_URL, homepageHtml], [ABOUT_URL, aboutHtml], [CAREERS_URL, careersHtml]])

const reply = (url, html, status = 200) => {
  const response = new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8' } })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

test('Testpress validates canonical employer identity and the active developer intake', () => {
  assert.equal(SOURCE, 'testpress')
  assert.equal(COMPANY, 'Testpress Tech Labs')
  assert.equal(hasOfficialHomepageSignal(homepageHtml), true)
  assert.equal(hasOfficialAboutSignal(aboutHtml), true)
  assert.equal(hasOfficialCareersSignal(careersHtml), true)
  assert.equal(extractOutboundApplyUrl(careersHtml), formUrl)
  assert.equal(hasPublicJobListingSignal(careersHtml), false)
  assert.equal(hasPublicJobListingSignal(careersHtml.replace('</footer>', '<h2>Current openings</h2></footer>')), false)
})

test('Testpress records a scoped intake hold and leaves the outbound form unread', async () => {
  const calls = []
  const jobs = await createTestpressScraper().run({ fetchImpl: async (url, init) => {
    calls.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    assert(originals.has(url))
    return reply(url, originals.get(url))
  } })

  assert.deepEqual(calls, [HOMEPAGE_URL, ABOUT_URL, CAREERS_URL])
  assert.equal(jobs.length, 0)
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.reason, 'testpress-software-developer-intake-vacancy-inventory-unverified')
  assert.equal(inventory.reportedTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.roleLocation, null)
  assert.equal(jobs.nativeCollectionEvidence.rolePostingDate, null)
  assert.equal(jobs.nativeCollectionEvidence.applicationAvailabilityVerified, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Testpress holds a changed canonical identity before reading linked employer surfaces', async () => {
  const calls = []
  const jobs = await createTestpressScraper().run({ fetchImpl: async url => {
    calls.push(url)
    return reply(url, homepageHtml.replace('rel="canonical" href="https://testpress.tech/"',
      'rel="canonical" href="https://example.test/"'))
  } })
  assert.deepEqual(calls, [HOMEPAGE_URL])
  assert.equal(readInventoryEvidence(jobs).reason, 'testpress-current-homepage-identity-unverified')
  assert.equal(jobs.nativeCollectionEvidence.publisherVerified, false)
})

test('Testpress distinguishes newly declared vacancy data from the previously verified intake', async () => {
  const newRecord = careersHtml.replace('</article>',
    '<script type="application/ld+json">{"@graph":[{"@type":"JobPosting"}]}</script></article>')
  const jobs = await createTestpressScraper().run({ fetchImpl: async url =>
    reply(url, url === CAREERS_URL ? newRecord : originals.get(url)) })
  assert.equal(hasPublicJobListingSignal(newRecord), true)
  assert.equal(readInventoryEvidence(jobs).reason, 'testpress-new-public-vacancy-data-requires-verification')
  assert.equal(jobs.nativeCollectionEvidence.publicVacancyDataObserved, true)
})

test('Testpress stops at an employer-page rate limit', async () => {
  const calls = []
  const jobs = await createTestpressScraper().run({ fetchImpl: async url => {
    calls.push(url)
    return url === ABOUT_URL ? reply(url, null, 429) : reply(url, homepageHtml)
  } })
  assert.deepEqual(calls, [HOMEPAGE_URL, ABOUT_URL])
  assert.equal(readInventoryEvidence(jobs).reason, 'testpress-public-access-boundary')
  assert.equal(jobs.nativeCollectionEvidence.terminal.status, 429)
})
