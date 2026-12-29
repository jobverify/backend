import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { roleDetailUrl, rolePageUrl } from './currentSanity.js'
import { COMPANY, createYanmarScraper, hasOfficialHomepageSignal, hasOfficialJobsSignal, HOMEPAGE_URL, JOBS_URL, SOURCE } from './script.js'

const publisher = (url, title, content) => [
  '<!doctype html><html lang="en"><head><title>' + title + '</title>',
  '<link rel="canonical" href="' + url + '"><meta property="og:site_name" content="YANMAR">',
  '</head><body>', content,
  '<footer class="Footer"><p>Copyright YANMAR HOLDINGS CO., LTD.</p></footer></body></html>',
].join('')

const homepage = publisher(HOMEPAGE_URL, 'YANMAR', '<a href="/global/career/jobs/">Search Jobs</a>')
const mount = '<div class="partial-components:jobs"></div>'
const jobsShell = publisher(JOBS_URL, 'Search Jobs｜Career｜YANMAR', '<main id="content-container">'
  + mount + '</main><script src="/ltc/assets-v2/js/c320600ef3/partial-components.js"></script>')

const reply = (url, html, status = 200) => {
  const response = new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8' } })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

test('YANMAR qualifies the current canonical homepage and exact JobsApp declaration', () => {
  assert.equal(SOURCE, 'yanmar')
  assert.equal(COMPANY, 'YANMAR')
  assert.equal(hasOfficialHomepageSignal(homepage), true)
  assert.equal(hasOfficialHomepageSignal(homepage.replace('/global/career/jobs/', 'https://example.test/jobs/')), false)
  assert.equal(hasOfficialJobsSignal(jobsShell), true)
  assert.equal(hasOfficialJobsSignal(jobsShell.replace(mount, '<template>' + mount + '</template>')), false)
})

test('YANMAR requires its canonical global publisher before reading the job search', async () => {
  const seen = []
  const jobs = await createYanmarScraper().run({ fetchImpl: async url => {
    seen.push(url)
    return reply(url, homepage.replace('YANMAR HOLDINGS CO., LTD.', 'Unknown employer'))
  } })
  assert.deepEqual(seen, [HOMEPAGE_URL])
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).reason, 'yanmar-canonical-publisher-or-jobs-component-unverified')
  assert.equal(jobs.nativeCollectionEvidence.publisherVerified, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('YANMAR stops at a terminal Search Jobs access response before reading client or application URLs', async () => {
  const seen = []
  const jobs = await createYanmarScraper().run({ fetchImpl: async (url, init) => {
    seen.push(url)
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    return url === JOBS_URL ? reply(url, null, 429) : reply(url, homepage)
  } })
  assert.deepEqual(seen, [HOMEPAGE_URL, JOBS_URL])
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).reason, 'yanmar-public-access-boundary')
  assert.equal(jobs.nativeCollectionEvidence.terminal.status, 429)
  assert.equal(jobs.nativeCollectionEvidence.boardIndiaTotal, null)
})

test('YANMAR preserves a literal nested role path and rejects synthetic article query aliases', () => {
  const slug = 'engineer/sr-engineer-transmission-design'
  assert.equal(rolePageUrl(slug), JOBS_URL + slug + '/')
  assert.throws(() => rolePageUrl('../about'), /Invalid YANMAR native role slug/)
  assert.throws(() => roleDetailUrl(['_id'], slug), /cannot bind this exact native slug/)
  assert.throws(() => roleDetailUrl(['_id'], 'detail'), /cannot bind this exact native slug/)
})
