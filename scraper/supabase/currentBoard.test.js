import assert from 'node:assert/strict'
import test from 'node:test'

import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { ASHBY_JOB_BOARD_URL, CAREERS_PAGE_URL } from './currentBoard.js'

const provider = getScraperCatalog().find(entry => entry.source === 'supabase')
const id = '4857bb69-da99-4027-87f1-a6a4d03699b3'
const jobUrl = `https://jobs.ashbyhq.com/supabase/${id}`
const title = 'Support Engineer'
const location = 'Remote, APAC'
const description = 'Support customers across APAC. We are primarily looking for someone in Southeast Asia or India time zones for this shift.'

const html = `<title>Careers | Supabase</title><link rel="canonical" href="${CAREERS_PAGE_URL}">
  <h2>Open positions</h2><a href="${jobUrl}"><h4>${title}</h4><span class="truncate">${location}</span></a>
  <a href="https://jobs.ashbyhq.com/supabase/form/talent-community-form">Join community</a>`
const feed = (worksite = location) => ({ apiVersion: '1', jobs: [{ id, title, location: worksite, jobUrl, applyUrl: jobUrl + '/application',
  isListed: true, isRemote: true, workplaceType: 'Remote', employmentType: 'FullTime', address: null, secondaryLocations: [],
  publishedAt: '2026-12-28T12:00:00.000Z', descriptionHtml: `<p>${description}</p>`, descriptionPlain: description }] })

function transport({ closingWorksite = location, firstStatus = 200 } = {}) {
  const calls = []
  return { calls, fetchImpl: async (url, options) => {
    assert.equal(options.method, 'GET')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    calls.push(url)
    assert([CAREERS_PAGE_URL, ASHBY_JOB_BOARD_URL].includes(url))
    const status = calls.length === 1 ? firstStatus : 200
    const type = url === CAREERS_PAGE_URL ? 'text/html' : 'application/json'
    const body = url === CAREERS_PAGE_URL ? html : JSON.stringify(feed(calls.length === 4 ? closingWorksite : location))
    const reply = new Response(status === 200 ? body : null, { status, headers: { 'content-type': type } })
    Object.defineProperty(reply, 'url', { value: url })
    return reply
  } }
}

test('the registered Supabase reader reconciles the vacancy and keeps its preferred time zone separate from a country', async () => {
  const input = transport()
  let audit
  const jobs = await createCatalogScraper(provider).run({ ...input, onAudit: value => { audit = value } })
  assert.deepEqual(input.calls, [CAREERS_PAGE_URL, ASHBY_JOB_BOARD_URL, CAREERS_PAGE_URL, ASHBY_JOB_BOARD_URL])
  assert.equal(audit.currentPublisherRoleCount, 1)
  assert.equal(audit.currentPublisherRosterReconciled, true)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 1)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('a changed closing Ashby worksite invalidates the current roster reconciliation', async () => {
  let audit
  const jobs = await createCatalogScraper(provider).run({ ...transport({ closingWorksite: 'Remote, EMEA' }), onAudit: value => { audit = value } })
  assert.equal(audit.currentPublisherRosterReconciled, false)
  assert.deepEqual(audit.unmatchedNativePostingIds, [id])
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
})

test('a terminal Supabase publisher response stops before the Ashby feed', async () => {
  const input = transport({ firstStatus: 403 })
  await assert.rejects(createCatalogScraper(provider).run(input), { httpStatus: 403, failureKind: 'blocked_or_access_denied' })
  assert.deepEqual(input.calls, [CAREERS_PAGE_URL])
})
