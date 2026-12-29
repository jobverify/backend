import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { DARWINBOX_HANDOFF_URL, OFFICIAL_CAREERS_URL, run } from './script.js'

const link = `<a href="${DARWINBOX_HANDOFF_URL}">SEARCH FOR JOB</a>`
const employer = `<html><head><title>Careers - Praj Industries</title></head><body>
  <p>prajhumancapitalconnect@praj.net</p>${link}<h2>Life At Praj</h2></body></html>`
const blank = '<!doctype html><html><head><title></title></head><body><app-root></app-root><noscript>Please enable Javascript!</noscript></body></html>'

function responses(portal, status = 200, company = employer) {
  const seen = []
  const fetchImpl = async (url, init) => {
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    assert.equal(url, [OFFICIAL_CAREERS_URL, DARWINBOX_HANDOFF_URL][seen.length])
    seen.push(url)
    const response = new Response(url === OFFICIAL_CAREERS_URL ? company : portal, {
      status: url === OFFICIAL_CAREERS_URL ? 200 : status, headers: { 'Content-Type': 'text/html' },
    })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
  return { seen, fetchImpl }
}

test('Praj treats an HTTP 200 HTML access challenge as a terminal coverage hold', async () => {
  const transport = responses('<html><head><title>Just a moment</title></head><body>Verification</body></html>')
  const jobs = await run(transport)
  const inventory = readInventoryEvidence(jobs)
  assert.deepEqual(transport.seen, [OFFICIAL_CAREERS_URL, DARWINBOX_HANDOFF_URL])
  assert.equal(jobs.length, 0)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.reportedTotal, null)
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(inventory.listingComplete, false)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.accessChallenge, true)
  assert.match(inventory.reason, /access-challenge-http-200/)
})

test('Praj stops at a denied handoff and retains the exact status', async () => {
  const transport = responses('Too Many Requests', 429)
  const jobs = await run(transport)
  assert.equal(readInventoryEvidence(jobs).reason, 'darwinbox-declared-handoff-access-denied-http-429')
  assert.equal(jobs.nativeCollectionEvidence.surfaceStatus, 429)
  assert.deepEqual(transport.seen, [OFFICIAL_CAREERS_URL, DARWINBOX_HANDOFF_URL])
})

test('Praj records unknown vacancy coverage for the declared blank shell', async () => {
  const transport = responses(blank)
  const jobs = await run(transport)
  assert.equal(readInventoryEvidence(jobs).reason, 'darwinbox-declared-handoff-shell-without-verifiable-vacancy-inventory')
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.deepEqual(transport.seen, [OFFICIAL_CAREERS_URL, DARWINBOX_HANDOFF_URL])
})

test('Praj requires a current active handoff and never reads a hidden ATS link', async () => {
  const transport = responses(blank, 200, employer.replace(link, `<div hidden>${link}</div>`))
  await assert.rejects(run(transport), /verified Darwinbox handoff/i)
  assert.deepEqual(transport.seen, [OFFICIAL_CAREERS_URL])
})
