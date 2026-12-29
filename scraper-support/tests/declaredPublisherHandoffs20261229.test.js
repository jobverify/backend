import assert from 'node:assert/strict'
import test from 'node:test'
import * as hanu from '../../scraper/hanu/script.js'
import * as nektar from '../../scraper/nektarai/script.js'
import * as suyati from '../../scraper/suyatitechnologies/script.js'
import { buildScrapers } from '../providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

function response(url, status, options = {}) {
  const { html = null, location, headers = {} } = options
  const reply = new Response(html, { status, headers: {
    'content-type': 'text/html', ...(location ? { location } : {}), ...headers,
  } })
  return Object.defineProperty(reply, 'url', { value: url })
}

function transport(routes) {
  const calls = []
  return { calls, async fetchImpl(url, init) {
    calls.push(url)
    assert.deepEqual([init.method, init.redirect, init.credentials], ['GET', 'manual', 'omit'])
    const reply = routes.get(url)
    assert(reply, 'Unexpected public publisher route ' + url)
    return reply
  } }
}

test('Hanu records the current declared Insight publisher with unknown Hanu vacancy counts', async () => {
  const urls = [hanu.HOMEPAGE_URL, hanu.HOMEPAGE_REDIRECT_URL, hanu.INSIGHT_CAREERS_URL, hanu.INSIGHT_INDIA_CAREERS_URL, hanu.INSIGHT_BOARD_URL]
  const mock = transport(new Map([
    [urls[0], response(urls[0], 301, { location: urls[1] })],
    [urls[1], response(urls[1], 200, { html: '<title>Insight | Insight Enterprises | Insight</title><a href="' + urls[2] + '">Build your career at Insight</a>' })],
    [urls[2], response(urls[2], 200, { html: '<title>Insight Careers &amp; Job Search | Jobs at Insight | Insight</title><a href="' + urls[3] + '">India</a>' })],
    [urls[3], response(urls[3], 200, { html: '<title>Insight India | Insight Jobs In India | India Jobs | Jobs at Insight in India | Insight</title><a href="' + urls[4] + '">View all jobs</a>' })],
    [urls[4], response(urls[4], 200, { html: '<title>Careers at Insight</title><script type="application/ld+json">{"@type":"JobPosting","hiringOrganization":{"name":"Insight"},"validThrough":"2023-04-30"}</script>' })],
  ]))
  const jobs = await hanu.run(mock)
  assert.deepEqual(mock.calls, urls)
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.hanuEmployerScopeVerified, false)
  assert.equal(jobs.nativeCollectionEvidence.observedPublisherPostingMetadata[0].employer, 'Insight')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Nektar current Open Roles validation stops without reading application intake', async () => {
  const urls = [nektar.CAREERS_URL, nektar.OPEN_ROLES_URL, nektar.CURRENT_OPEN_ROLES_URL]
  const mock = transport(new Map([
    [urls[0], response(urls[0], 301, { location: urls[1] })],
    [urls[1], response(urls[1], 307, { location: urls[2] })],
    [urls[2], response(urls[2], 200, { html: '<title>Open Roles @ Nektar.ai</title><body><h1>Open Roles</h1>'
      + '<h2>What\u2019s it like to work at Nektar?</h2><h2>Need to get in touch?</h2>'
      + '<a href="mailto:careers@nektar.ai">Careers</a><a href="' + nektar.APPLY_FORM_URL + '">General application</a></body>' })],
  ]))
  const jobs = await nektar.run(mock)
  assert.deepEqual(mock.calls, urls)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('changing a known public redirect to include an unreviewed query stops at the original response', async () => {
  const url = nektar.CAREERS_URL
  const mock = transport(new Map([[url, response(url, 301, { location: nektar.OPEN_ROLES_URL + '?ref=unreviewed' })]]))
  await assert.rejects(nektar.run(mock), error =>
    error.status === 301 && error.requestedUrl === url && error.nativeCollectionEvidence.originalResponses.length === 1)
  assert.deepEqual(mock.calls, [url])
})

test('a challenge header on the exact expected redirect prevents the declared second read', async () => {
  const url = hanu.HOMEPAGE_URL
  const mock = transport(new Map([[url, response(url, 301, { location: hanu.HOMEPAGE_REDIRECT_URL,
    headers: { 'cf-mitigated': 'challenge' } })]]))
  await assert.rejects(hanu.run(mock), error =>
    error.failureKind === 'blocked_or_access_denied' && error.accessChallenge === true && error.status === 301)
  assert.deepEqual(mock.calls, [url])
})

test('Nektar retains the original Careers HTTP identity and retry delay on a terminal response', async () => {
  const url = nektar.CAREERS_URL
  const mock = transport(new Map([[url, response(url, 503, { headers: { 'retry-after': '9' } })]]))
  await assert.rejects(nektar.run(mock), error => error.status === 503 && error.httpStatus === 503
    && error.requestedUrl === url && error.responseUrl === url && error.retryDelayMs === 9000
    && error.lifecycleCleanupAllowed === false && error.sourceScopeComplete === false)
  assert.deepEqual(mock.calls, [url])
})

test('the registered Suyati reader stops at the declared Milestone access challenge', async () => {
  const urls = [suyati.HOMEPAGE_URL, suyati.HOMEPAGE_REDIRECT_URL]
  const mock = transport(new Map([
    [urls[0], response(urls[0], 301, { location: urls[1] })],
    [urls[1], response(urls[1], 200, { html: '<title>Milestone Technologies</title><script>window._cf_chl_opt = {}</script>' })],
  ]))
  const registered = buildScrapers().find(entry => entry.name === suyati.SOURCE)
  assert.equal(registered.provider.authoritativeCurrentPublication, true)
  await assert.rejects(registered.run(mock), error => error.status === 200 && error.responseUrl === urls[1]
    && error.failureKind === 'blocked_or_access_denied' && error.accessChallenge === true
    && error.lifecycleCleanupAllowed === false && error.nativeCollectionEvidence.originalResponses.length === 2)
  assert.deepEqual(mock.calls, urls)
})
