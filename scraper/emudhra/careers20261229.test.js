import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import {
  CAREER_PAGE_URL, CHECKED_BROKEN_OPENINGS_URLS, EMPLOYEE_ENGAGEMENT_URL, GLOBAL_CAREER_PAGE_URL,
  HOMEPAGE_URL, PUBLISHED_OPENINGS_URL, SITEMAP_URL, run,
} from './script.js'

// Deliberately small synthetic publisher controls. The December 29 originals are replayed separately.
const htmlPage = (url, title, body, metadata = '') => `<!doctype html><html lang="en-IN"><head><title>${title}</title>
<link rel="canonical" href="${url}">${metadata}</head><body>${body}</body></html>`
const home = htmlPage(HOMEPAGE_URL, 'eMudhra | Digital Signature &amp; PKI Services in India', `<main>
<h1>Your Digital Trust and Cybersecurity, Powered by eMudhra</h1><p>Sign, Secure, Succeed.</p>
<a href="/en-in/employee-engagement">Employee Engagement</a></main>`)
const engagement = htmlPage(EMPLOYEE_ENGAGEMENT_URL, 'Employee Engagement &amp; Life at eMudhra - India', `<main>
<a href="/en-in/" class="qx-brandlogo">eMudhra</a><h1>Where People Come First</h1>
<h2>Employee Engagement Pillars</h2><h3>Skills that grow careers, not just resumes</h3></main>`,
'<meta property="og:site_name" content="eMudhra">')
const htmlHeaders = { 'content-type': 'text/html; charset=utf-8' }
const redirect = '/en-in/employee-engagement'
const urls = [HOMEPAGE_URL, CAREER_PAGE_URL, EMPLOYEE_ENGAGEMENT_URL]

function currentReplay(mutate = page => page) {
  const pages = [
    { status: 200, headers: htmlHeaders, html: home },
    { status: 301, headers: { ...htmlHeaders, location: redirect }, html: '' },
    { status: 200, headers: htmlHeaders, html: engagement },
  ]
  const calls = []
  const jobs = run({ fetchImpl: async (url, init) => {
    const index = calls.length
    assert.equal(url, urls[index])
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    calls.push(url)
    const page = mutate({ ...pages[index], url }, index)
    return Object.defineProperty(new Response(page.html, { status: page.status, headers: page.headers }), 'url', { value: page.url })
  }, fetchBrowserPage: async () => assert.fail('No alternate transport expected') })
  return { jobs, calls }
}

test('current careers redirect qualifies the employee engagement publisher with unknown vacancy scope', async () => {
  const replay = currentReplay()
  const jobs = await replay.jobs
  const evidence = readInventoryEvidence(jobs)
  assert.deepEqual(replay.calls, urls)
  assert.equal(jobs.length, 0)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.surface, EMPLOYEE_ENGAGEMENT_URL)
  assert.equal(evidence.firstParty, true)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.listingComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

for (const [name, target] of [
  ['external', 'https://another.example/employee-engagement'],
  ['other market', '/en/employee-engagement'],
  ['query changed', `${redirect}?board=other`],
]) {
  test(`current careers rejects a redirect to ${name} before any destination read`, async () => {
    const replay = currentReplay((page, index) => index === 1 ? { ...page, headers: { ...htmlHeaders, location: target } } : page)
    await assert.rejects(replay.jobs, /verified India careers page/)
    assert.deepEqual(replay.calls, urls.slice(0, 2))
  })
}

for (const [name, index, edit] of [
  ['an unrelated publisher canonical', 2, html => html.replace(EMPLOYEE_ENGAGEMENT_URL, 'https://another.example/careers')],
  ['a different employee engagement title', 2, html => html.replace('Life at eMudhra', 'Life at Other Employer')],
  ['a missing reciprocal corporate declaration', 0, html => html.replace('/en-in/employee-engagement', '/en-in/other-page')],
  ['a new active hiring link', 2, html => html.replace('</main>', '<a href="/en-in/jobs">Current Openings</a></main>')],
  ['a new native vacancy heading', 2, html => html.replace('</main>', '<h2>Current Openings in India</h2></main>')],
]) {
  test(`current employee engagement refuses ${name}`, async () => {
    const replay = currentReplay((page, offset) => offset === index ? { ...page, html: edit(page.html) } : page)
    await assert.rejects(replay.jobs, /employee engagement publisher or public recruitment surface changed/)
    assert.deepEqual(replay.calls, urls)
  })
}

for (const [name, status, headers] of [
  ['HTTP 429', 429, htmlHeaders],
  ['an HTTP 200 challenge', 200, { ...htmlHeaders, 'cf-mitigated': 'challenge' }],
  ['a login redirect', 301, { ...htmlHeaders, location: '/en-in/login' }],
]) {
  test(`current careers stops at ${name}`, async () => {
    const replay = currentReplay((page, index) => index === 1 ? { ...page, status, headers } : page)
    await assert.rejects(replay.jobs, { status, abortRetries: true, failureKind: 'blocked_or_access_denied' })
    assert.deepEqual(replay.calls, urls.slice(0, 2))
  })
}

test('historical authored careers and first-party 404s still take their original qualified branch', async () => {
  const historicalCareers = market => `<title>Careers at eMudhra - Join Our Innovative Team - ${market}</title>
<div id="footer-india">Current Openings Open Positions Explore Opportunities
<a href="${PUBLISHED_OPENINGS_URL}">See all openings</a></div>`
  const broken = '<title>Page Not Found | eMudhra</title><p>The page you\'re looking for doesn\'t exist or has been moved.</p><a>Go to Homepage</a>'
  const sitemap = `<urlset><url><loc>${GLOBAL_CAREER_PAGE_URL}</loc><xhtml:link href="${CAREER_PAGE_URL}"/></url></urlset>`
  const pages = new Map([
    [HOMEPAGE_URL, [200, home]], [CAREER_PAGE_URL, [200, historicalCareers('India')]],
    [GLOBAL_CAREER_PAGE_URL, [200, historicalCareers('USA')]],
    ...CHECKED_BROKEN_OPENINGS_URLS.map(url => [url, [404, broken]]), [SITEMAP_URL, [200, sitemap]],
  ])
  const calls = []
  const jobs = await run({ fetchPage: async url => {
    calls.push(url)
    assert.ok(pages.has(url))
    const [status, html] = pages.get(url)
    return { status, url, html }
  } })
  assert.deepEqual(calls, [...pages.keys()])
  assert.equal(jobs.length, 0)
})

test('caller cancellation stops the source before any network read', async () => {
  const reason = new DOMException('The overall run timed out', 'TimeoutError')
  await assert.rejects(run({ signal: AbortSignal.abort(reason), fetchImpl: async () => assert.fail('Unexpected network read') }),
    error => error === reason)
})
