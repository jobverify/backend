import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../providers/index.js'
import { isVerifiedEmptyEvidence, readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../utils/sourceObservationEvidence.js'

const DHIWISE = 'https://www.dhiwise.com/careers'
const ROCKET = 'https://www.rocket.new/careers?source=dhiwise_header'
const ROCKET_CANONICAL = 'https://www.rocket.new/careers'
const scraper = buildScrapers().find(item => item.name === 'dhiwise')

const page = (title, canonical, content) => ({
  html: '<!doctype html><html><head><title>' + title + '</title><link rel="canonical" href="'
    + canonical + '"></head><body>' + content + '</body></html>',
})
const publisher = (body = '<a href="' + ROCKET + '">Careers</a>') =>
  page('Careers at DhiWise', DHIWISE, body)
const rocket = (body = '<h1>Careers at Rocket</h1><p>Meet the team</p>') =>
  page('Careers at Rocket', ROCKET_CANONICAL, body)
const fixture = (responses, requests) => async url => {
  requests.push(url)
  assert.ok(Object.hasOwn(responses, url), 'Unexpected careers request to ' + url)
  return { url, status: 200, ...responses[url] }
}

function checkIncomplete(jobs) {
  assert.equal(jobs.length, 0)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.listingComplete, false)
  assert.equal(isVerifiedEmptyEvidence(evidence), false)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  return evidence
}

test('the registered DhiWise adapter reads its current publisher and declared Rocket page', async () => {
  const provider = getScraperCatalog().find(item => item.source === 'dhiwise')
  assert.equal(provider.companyName, 'DhiWise')
  assert.equal(provider.companyCareerPage, DHIWISE)
  assert.equal(provider.companyDomain, 'dhiwise.com')
  assert.equal(provider.delegatedCareersUrl, ROCKET)
  assert.equal(provider.atsPlatform, 'first-party-rocket-careers-handoff')
  assert.equal(provider.zeroResultPolicy, 'coverage-gap')
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.match(provider.modulePath, /[\\/]dhiwise[\\/]script\.js$/i)
  assert.equal(scraper.provider.modulePath, provider.modulePath)

  const requests = []
  const jobs = await scraper.run({ fetchPage: fixture({ [DHIWISE]: publisher(), [ROCKET]: rocket() }, requests) })
  assert.deepEqual(requests, [DHIWISE, ROCKET])
  const evidence = checkIncomplete(jobs)
  assert.equal(evidence.firstParty, true)
  assert.equal(evidence.pagesFetched, 2)
  assert.equal(evidence.surface, ROCKET)
  assert.equal(jobs.nativeCollectionEvidence.handoff, ROCKET)
  assert.deepEqual(jobs.nativeCollectionEvidence.postingSignals, [])
  assert.equal(readSourceObservationEvidence(jobs, 'dhiwise').observedVacancyCount, 0)
})

test('a missing or inert handoff does not authorize requesting Rocket', async () => {
  const requests = []
  const original = publisher('<template><a href="' + ROCKET + '">Careers</a></template>'
    + '<a href="https://www.rocket.new/">Rocket</a>')
  const jobs = await scraper.run({ fetchPage: fixture({ [DHIWISE]: original }, requests) })
  assert.deepEqual(requests, [DHIWISE])
  assert.equal(checkIncomplete(jobs).surface, DHIWISE)
  assert.equal(jobs.nativeCollectionEvidence.handoff, null)
})

test('a valid Rocket careers redirect resolves only to its canonical careers page', async () => {
  const requests = []
  const jobs = await scraper.run({ fetchPage: fixture({
    [DHIWISE]: publisher(),
    [ROCKET]: { status: 308, headers: { location: '/careers' }, html: '' },
    [ROCKET_CANONICAL]: rocket(),
  }, requests) })
  assert.deepEqual(requests, [DHIWISE, ROCKET, ROCKET_CANONICAL])
  assert.equal(checkIncomplete(jobs).surface, ROCKET_CANONICAL)
  assert.equal(jobs.nativeCollectionEvidence.handoff, ROCKET)
})

test('a foreign redirect cannot validate or replace the declared public surface', async () => {
  const requests = []
  const jobs = await scraper.run({ fetchPage: fixture({
    [DHIWISE]: publisher(),
    [ROCKET]: { status: 302, headers: { location: 'https://example.com/careers' }, html: '' },
  }, requests) })
  assert.deepEqual(requests, [DHIWISE, ROCKET])
  const evidence = checkIncomplete(jobs)
  assert.equal(evidence.firstParty, false)
  assert.equal(evidence.pagesFetched, 1)
  assert.match(evidence.reason, /could not be verified/)
})

test('new posting signals are retained for review without acquiring or publishing roles', async () => {
  const requests = []
  const careers = rocket('<a href="/careers/engineer">Engineer</a><a href="https://jobs.ashbyhq.com/rocket">Jobs</a>'
    + '<script type="application/ld+json">{"@type":"JobPosting","title":"Engineer"}</script>')
  const jobs = await scraper.run({ fetchPage: fixture({ [DHIWISE]: publisher(), [ROCKET]: careers }, requests) })
  assert.deepEqual(requests, [DHIWISE, ROCKET])
  assert.match(checkIncomplete(jobs).reason, /job signals require review/)
  assert.deepEqual(jobs.nativeCollectionEvidence.postingSignals, [
    { kind: 'job-posting-schema', url: ROCKET_CANONICAL },
    { kind: 'job-link', url: ROCKET_CANONICAL + '/engineer' },
    { kind: 'job-link', url: 'https://jobs.ashbyhq.com/rocket' },
  ])
  assert.equal(readSourceObservationEvidence(jobs, 'dhiwise').observedRecordCount, 4)
})

test('the adapter forwards cancellation and stops before following the handoff', async () => {
  const controller = new AbortController()
  const reason = new Error('Stopped DhiWise collection')
  const calls = []
  await assert.rejects(scraper.run({
    signal: controller.signal,
    async fetchPage(url, { signal }) {
      calls.push({ url, signal })
      controller.abort(reason)
      return { url, status: 200, ...publisher() }
    },
  }), error => error === reason)
  assert.deepEqual(calls, [{ url: DHIWISE, signal: controller.signal }])
})
