import assert from 'node:assert/strict'
import test from 'node:test'

import { WORKDAY_COUNTRY_INVENTORY_PROOF } from '../../scraper-support/myworkday/countryInventoryProof.js'
import { attachInventoryEvidence, readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { reconcileCurrentDataminrBoard } from './currentBoardWorksites.js'

const careersUrl = 'https://www.dataminr.com/company/careers/'
const offices = 'https://www.dataminr.com/company/contact/'
const board = 'https://dataminr.wd12.myworkdayjobs.com/Dataminr'
const rolePath = '/job/New-York-NY/Senior-Research-Scientist_JR2128-1'
const roleUrl = `${board}${rolePath}`
const nativeRole = new URL(`/wday/cxs/dataminr/Dataminr${rolePath}`, board).href
const locations = ['New York, NY', 'UK', 'IRE', 'London, UK', 'Arlington, VA']
const hold = { url: roleUrl, requisitionId: 'JR2128', locations,
  reason: 'CXS job locations do not establish India or foreign scope: IRE' }

function collected(unresolvedCountryRoles = [hold]) {
  const jobs = attachInventoryEvidence([], { status: 'coverage-gap', surface: board, firstParty: true,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 4 })
  const inventory = { count: 28, sha256: 'a'.repeat(64) }
  Object.defineProperty(jobs, WORKDAY_COUNTRY_INVENTORY_PROOF, { value: {
    scope: 'workday-board-union-country-proof', observedIndiaJobCount: 0, boards: [{
      tenant: 'dataminr', site: 'Dataminr', scope: 'global-unfiltered', observedIndia: 0, stableReportedTotal: true,
      reportedTotal: 28, reconciliation: { initial: inventory, closing: inventory },
      countryScopeComplete: unresolvedCountryRoles.length === 0, unresolvedCountryRoles,
    }],
  } })
  return jobs
}

const responseAt = (url, body, status = 200, mime = 'text/html; charset=utf-8') => Object.defineProperty(
  new Response(body, { status, headers: { 'content-type': mime } }), 'url', { value: url },
)

const options = ({ country = 'Ireland', authoredOffice = 'Dublin', directoryDenied = false } = {}) => {
  const calls = []
  const serverCountry = { descriptor: 'United States of America', id: 'us' }
  const detail = { jobPostingInfo: {
    jobPostingSiteId: 'Dataminr', jobReqId: 'JR2128', externalUrl: roleUrl, title: 'Senior Research Scientist',
    location: locations[0], additionalLocations: locations.slice(1), posted: true, canApply: true, country: serverCountry,
    jobRequisitionLocation: { country: { ...serverCountry, alpha2Code: 'US' } },
    jobDescription: `<p>This is a hybrid role that can be based in any of our global offices including New York City, Arlington, VA, London or ${authoredOffice}.</p>`,
  }, hiringOrganization: { name: 'Dataminr, Inc.' } }
  const publisher = '<main><a href="/company/contact/">Contact</a></main>'
  const directory = `<section><h2>Our locations</h2><div class="location-item"><span class="h6">${country}</span><span class="h3">Dublin</span></div></section>`
  let bodyReads = 0
  let bodyDisposals = 0
  const fetchImpl = async (url, init) => {
    calls.push(url)
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    if (url === careersUrl) return responseAt(url, publisher)
    if (url === offices && directoryDenied) {
      const body = new ReadableStream({ cancel() { bodyDisposals += 1 } })
      Object.defineProperty(body, 'getReader', { value() { bodyReads += 1; throw Error('Denied body was read') } })
      return responseAt(url, body, 403)
    }
    if (url === offices) return responseAt(url, directory)
    assert.equal(url, nativeRole)
    return responseAt(url, JSON.stringify(detail), 200, 'application/json')
  }
  return { fetchImpl, careersUrl, calls, denied: () => ({ bodyReads, bodyDisposals }) }
}

test('verified Dublin office and same current requisition establish configured-board zero without cleanup', async () => {
  const request = options()
  const result = await reconcileCurrentDataminrBoard(collected(), request)
  assert.deepEqual(request.calls, [careersUrl, offices, nativeRole])
  assert.equal(readInventoryEvidence(result).status, 'verified-empty')
  assert.equal(result.nativeCollectionEvidence.verifiedConfiguredBoardIndiaJobCount, 0)
  assert.equal(result.nativeCollectionEvidence.observedBoardRoleCount, 28)
  assert.equal(result.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(result.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.equal(result.nativeCollectionEvidence.worksite.country, 'Ireland')
  assert.equal(sourceLifecycleCleanupForbidden(result), true)
})

test('the current role evidence leaves other requisitions and additional holds unresolved', async () => {
  const other = { ...hold, requisitionId: 'JR2999' }
  for (const holds of [[other], [hold, other]]) {
    const request = options()
    const result = await reconcileCurrentDataminrBoard(collected(holds), request)
    assert.equal(readInventoryEvidence(result).status, 'coverage-gap')
    assert.deepEqual(request.calls, [])
  }
})

test('conflicting offices or changed role criteria keep the original coverage gap', async () => {
  for (const [changes, calls] of [[{ country: 'United States' }, [careersUrl, offices]],
    [{ authoredOffice: 'Paris' }, [careersUrl, offices, nativeRole]]]) {
    const request = options(changes)
    const result = await reconcileCurrentDataminrBoard(collected(), request)
    assert.equal(readInventoryEvidence(result).status, 'coverage-gap')
    assert.deepEqual(request.calls, calls)
  }
})

test('an already qualified current country roster does not need the single-role evidence request', async () => {
  const request = options()
  const result = await reconcileCurrentDataminrBoard(collected([]), request)
  assert.equal(readInventoryEvidence(result).status, 'verified-empty')
  assert.deepEqual(request.calls, [])
  assert.equal(sourceLifecycleCleanupForbidden(result), true)
})

test('a denied company office page stops before body access or a native role follow-up', async () => {
  const request = options({ directoryDenied: true })
  await assert.rejects(reconcileCurrentDataminrBoard(collected(), request), (error) => error.status === 403
    && error.failureKind === 'blocked_or_access_denied' && error.abortRetries === true)
  assert.deepEqual(request.calls, [careersUrl, offices])
  assert.deepEqual(request.denied(), { bodyReads: 0, bodyDisposals: 1 })
})
