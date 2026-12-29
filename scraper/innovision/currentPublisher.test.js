import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { APPLICATION_URL, CAREERS_PAGE_URL, run, SOURCE } from './script.js'

const html = `<!doctype html>
  <title>Careers | Innovision Security | Innovision Limited</title>
  <h1>Careers at Innovision</h1><h2>Current Openings</h2>
  <div class="opening-card"><h3>Facility Manager</h3><span>Pan India</span><span>Full-time</span><span>Operations</span>
    <button type="button">Apply Now</button>
  </div>
  <h2>Culture in Motion</h2><a href="${APPLICATION_URL}">Send a resume</a>`

const reply = (url, body) => Object.defineProperty(new Response(body, { headers: { 'content-type': 'text/html' } }),
  'url', { value: url })

test('Innovision retries a connection timeout on the exact publisher and confirms matched observations', async () => {
  const calls = []
  const jobs = await run({
    fetchImpl: async (url, options) => {
      calls.push(url)
      assert.equal(options.method, 'GET')
      assert.equal(options.redirect, 'manual')
      assert.equal(options.credentials, 'omit')
      if (calls.length === 1) throw Object.assign(Error('Connection timed out'), { code: 'UND_ERR_CONNECT_TIMEOUT' })
      return reply(url, html)
    },
    now: () => new Date('2026-12-29T05:00:18Z'),
  })
  assert.deepEqual(calls, [CAREERS_PAGE_URL, CAREERS_PAGE_URL, CAREERS_PAGE_URL])
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].jobDescription, null)
  assert.equal(jobs[0].sourceDetailComplete, false)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
  assert.equal(readSourceObservationEvidence(jobs, SOURCE).observedVacancyCount, 1)
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.pagesFetched, 2)
  assert.equal(inventory.firstParty, true)
  assert.equal(inventory.verifiedAt, '2026-12-29T05:00:18.000Z')
})

test('Innovision rejects an opening whose publisher metadata changes during the closing read', async () => {
  let calls = 0
  await assert.rejects(run({ fetchImpl: async url => {
    calls += 1
    return reply(url, calls === 1 ? html : html.replace('Pan India', 'Multiple Locations'))
  } }), { failureKind: 'surface_drift_or_fail_closed', sourceScopeComplete: false })
  assert.equal(calls, 2)
})

test('Innovision stops a declared HTTP 406 before reading the body or retrying', async () => {
  let calls = 0
  let pulls = 0
  let canceled = false
  await assert.rejects(run({ fetchImpl: async url => {
    calls += 1
    const body = new ReadableStream({
      pull() { pulls += 1 },
      cancel() { canceled = true },
    }, { highWaterMark: 0 })
    return Object.defineProperty(new Response(body, { status: 406 }), 'url', { value: url })
  } }), { status: 406, failureKind: 'blocked_or_access_denied', abortRetries: true })
  assert.equal(calls, 1)
  assert.equal(pulls, 0)
  assert.equal(canceled, true)
})

test('Innovision preserves legacy text injection while leaving transport and country unverified', async () => {
  const calls = []
  const jobs = await run({ fetchText: async url => {
    calls.push(url)
    return html.replace('Pan India', 'Multiple Locations')
  } })
  assert.deepEqual(calls, [CAREERS_PAGE_URL])
  assert.equal(jobs[0].country, null)
  assert.equal(jobs[0].sourceCountryScopeUnresolved, true)
  assert.equal(readInventoryEvidence(jobs).firstParty, false)
  assert.equal(readInventoryEvidence(jobs).verifiedAt, null)
})
