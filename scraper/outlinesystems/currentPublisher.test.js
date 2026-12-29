import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { EMPLOYER_URL, INDIA_LISTING_URL, run } from './script.js'

const employer = (jobsLink = '') => `<html><head><title>Outline Systems | LinkedIn</title>
  <link rel="canonical" href="${EMPLOYER_URL}"></head>
  <body><main data-semaphore-content-urn="urn:li:organization:70391"><h1>Outline Systems</h1>
  <a data-tracking-control-name="about_website"
    href="https://www.linkedin.com/redir/redirect?url=http%3A%2F%2Fwww.outlinesys.com%2F">Outline Systems website</a>
  <a href="https://www.linkedin.com/jobs/search">Jobs</a>${jobsLink}</main></body></html>`

function replay(pages) {
  const calls = []
  return { calls, run: () => run({ fetchImpl: async (url, options) => {
    assert.equal(url, EMPLOYER_URL)
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    const packet = pages[calls.length]
    assert(packet)
    calls.push(url)
    const response = new Response(packet.body, { status: packet.status ?? 200, headers: packet.headers })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }) }
}

test('the exact employer profile without a company-specific hiring handoff preserves vacancy scope', async () => {
  const current = replay([{ body: employer() }, { body: employer() }])
  const jobs = await current.run()
  const inventory = readInventoryEvidence(jobs)
  assert.deepEqual(current.calls, [EMPLOYER_URL, EMPLOYER_URL])
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.reportedTotal, null)
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
})

test('a newly declared company-specific jobs link during closing requires a refreshed scope review', async () => {
  const current = replay([{ body: employer() }, { body: employer(`<a href="${INDIA_LISTING_URL}">See jobs</a>`) }])
  await assert.rejects(current.run(), /recruiting declaration changed during closing/)
  assert.deepEqual(current.calls, [EMPLOYER_URL, EMPLOYER_URL])
})

test('an HTTP access interstitial is a terminal registered read', async () => {
  const current = replay([{ status: 429, body: null, headers: { 'cf-mitigated': 'challenge' } }])
  await assert.rejects(current.run(), error => {
    assert.equal(error.httpStatus, 429)
    assert.equal(error.failureKind, 'blocked_or_access_denied')
    assert.equal(error.abortRetries, true)
    return true
  })
  assert.deepEqual(current.calls, [EMPLOYER_URL])
})
