import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {getScraperCatalog, createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence, sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'

const INDEX = 'https://webandcrafts.com/careers/job-openings'
const ROLE = INDEX + '/business-development-manager'
const HTTP = ROLE.replace('https:', 'http:') + '?job_id=60&dept=10'
const HTTPS = ROLE + '?job_id=60&dept=10'
const listing = readFileSync(new URL('./fixtures/current-listing20261220.html', import.meta.url))
const role = readFileSync(new URL('./fixtures/current-role20261220.html', import.meta.url))
assert.equal(createHash('sha256').update(listing).digest('hex'), '6bee6443d7b7910c8ed52bfd96539d14a988d48165dfa78eacb4cb0cf3acdd85')
assert.equal(createHash('sha256').update(role).digest('hex'), '0c33249bfa2928d18ed50ce098b1a702839cdfa6bd74155898e5b679132f99d9')
const provider = () => {
  const matches = getScraperCatalog().filter(value => value.source === 'webandcrafts')
  assert.equal(matches.length, 1)
  return matches[0]
}
const response = (url, body, status = 200, headers = {}) => Object.defineProperties(new Response(body, {
  status, headers: {'content-type': 'text/html', ...headers},
}), {url: {value: url}, redirected: {value: false}})

test('actual registered Webandcrafts default preserves full native collection evidence from a one-role fixture run', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push(url)
    assert.equal(init.method, 'GET'); assert.equal(init.credentials, 'omit'); assert.equal(init.redirect, 'manual')
    if (url === INDEX) return response(url, listing)
    if (url === ROLE) return response(url, null, 301, {location: HTTP})
    if (url === HTTP) return response(url, null, 301, {location: HTTPS})
    if (url === HTTPS) return response(url, role)
    throw new Error('No unproved or generic fallback in registered fixture transport: ' + url)
  }
  // Opening/closing bodies are fixture-derived repetitions, not new acquisition.
  const selected = provider(), jobs = await createCatalogScraper(selected).run({fetchImpl,
    requestIntervalMs: 0, maxJobs: 1, now: () => '2026-12-20T20:21:17.000Z'})
  assert.deepEqual(calls, [INDEX, ROLE, HTTP, HTTPS, HTTPS, INDEX])
  assert.equal(jobs.length, 0)
  const native = jobs.nativeCollectionEvidence
  assert.equal(native.observations.length, 35)
  assert.equal(native.openingListing.advertisedOpenings, 49)
  assert.equal(native.observations[0].job.sourceDetailComplete, true)
  assert.equal(native.observations[0].job.detailClosingQualified, true)
  assert.equal(native.observations[0].job.country, null)
  assert.equal(native.observations[0].job.sourceNativeResponseHtml, role.toString('utf8'))
  assert.match(native.observations[0].holds.join(' '), /country-unresolved/)
  assert.equal(native.observations.filter(row => row.holds.includes('native-detail-not-read-caller-cap')).length, 34)
  assert.equal(readSourceObservationEvidence(jobs, 'webandcrafts').observedVacancyCount, 35)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  const assessment = assessSoftFailureAcquisition(selected, jobs)
  assert.equal(assessment.eligibleJobs, 0)
  assert.equal(assessment.cleanupOptions.replaceExisting, false)
  assert.equal(assessment.runnerOutcome.failureKind, 'coverage_gap')
  assert.equal(assessment.runnerOutcome.success, false)
})

test('actual registered Webandcrafts denial preserves native HTTP metadata and cannot fall back', async () => {
  const calls = []
  const fetchImpl = async url => { calls.push(url); return response(url, null, 403) }
  await assert.rejects(createCatalogScraper(provider()).run({fetchImpl, requestIntervalMs: 0, maxJobs: 1}), error => {
    assert.equal(error.status, 403); assert.equal(error.httpStatus, 403)
    assert.equal(error.requestedUrl, INDEX); assert.equal(error.responseUrl, INDEX)
    assert.equal(error.failureKind, 'blocked_or_access_denied')
    assert.equal(error.abortRetries, true)
    assert.equal(error.nativeEvidence.originalResponses.length, 1)
    return true
  })
  assert.deepEqual(calls, [INDEX])
})
