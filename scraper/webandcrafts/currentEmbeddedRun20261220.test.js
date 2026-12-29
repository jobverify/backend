import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {mutateEmbeddedFlight} from './testSupport/embeddedFlightMutation20261220.js'

const api = await import('./currentEmbeddedRun20261220.js').catch(error => error.code === 'ERR_MODULE_NOT_FOUND' ? {} : Promise.reject(error))
const listingBytes = readFileSync(new URL('./fixtures/current-listing20261220.html', import.meta.url))
const roleBytes = readFileSync(new URL('./fixtures/current-role20261220.html', import.meta.url))
assert.equal(createHash('sha256').update(listingBytes).digest('hex'), '6bee6443d7b7910c8ed52bfd96539d14a988d48165dfa78eacb4cb0cf3acdd85')
assert.equal(createHash('sha256').update(roleBytes).digest('hex'), '0c33249bfa2928d18ed50ce098b1a702839cdfa6bd74155898e5b679132f99d9')
const listing = listingBytes.toString('utf8'), role = roleBytes.toString('utf8')
const INDEX = 'https://webandcrafts.com/careers/job-openings'
const ROLE = INDEX + '/business-development-manager'
const HTTP = ROLE.replace('https:', 'http:') + '?job_id=60&dept=10'
const HTTPS = ROLE + '?job_id=60&dept=10'
const at = '2026-12-20T20:21:17.000Z'
const packet = (url, body, status = 200, extra = {}) => Object.defineProperties(new Response(body, {status, headers: {'content-type': 'text/html', ...extra}}), {url: {value: url}, redirected: {value: false}})
function transport({openingRole = role, closingRole = role, closingListing = listing, roleStatus = 200} = {}) {
  const calls = []
  let listingReads = 0, roleReads = 0
  return {calls, fetchImpl: async (url, init) => {
    calls.push(url)
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    if (url === INDEX) return packet(url, ++listingReads === 1 ? listing : closingListing)
    if (url === ROLE) return roleStatus === 200 ? packet(url, null, 301, {location: HTTP}) : packet(url, null, roleStatus)
    if (url === HTTP) return packet(url, null, 301, {location: HTTPS})
    if (url === HTTPS) return packet(url, ++roleReads === 1 ? openingRole : closingRole)
    throw new Error('Unexpected unadmitted test request ' + url)
  }}
}
const run = async (native, options = {}) => {
  assert.equal(typeof api.runEmbeddedCurrent, 'function', 'current embedded native collection runner required')
  return api.runEmbeddedCurrent({fetchImpl: native.fetchImpl, requestIntervalMs: 0, now: () => at, maxJobs: 1, ...options})
}

test('genuine paired native role retains full criteria while all 35 observations remain distinct from 49 advertised openings', async () => {
  const native = transport(), jobs = await run(native), audit = jobs.nativeCollectionEvidence
  assert.equal(jobs.length, 0)
  assert.deepEqual(native.calls, [INDEX, ROLE, HTTP, HTTPS, HTTPS, INDEX])
  assert.equal(audit.observedRecordCount, 35)
  assert.equal(audit.observedVacancyCount, 35)
  assert.equal(audit.openingListing.advertisedOpenings, 49)
  assert.equal(audit.observations.length, 35)
  const observation = audit.observations.find(value => value.nativePublicJobId === '60')
  assert.equal(observation.job.sourceDetailComplete, true)
  assert.equal(observation.job.detailClosingQualified, true)
  assert.equal(observation.job.country, null)
  assert.match(observation.holds.join(' '), /country.*unknown|country.*unresolved/i)
  assert.equal(audit.observations.filter(value => value.job).length, 1)
  assert.equal(audit.observations.filter(value => value.holds.includes('native-detail-not-read-caller-cap')).length, 34)
  assert.equal(audit.companyIndiaTotal, null); assert.equal(audit.companyGlobalTotal, null)
  assert.equal(audit.sourceListingComplete, false); assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(audit.originalResponses.length, 6)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readSourceObservationEvidence(jobs, 'webandcrafts').observedVacancyCount, 35)
})

test('new unreviewed criterion only on closing detail holds the role and retains both complete original observations', async () => {
  const closingRole = mutateEmbeddedFlight(role, 'jobData', owner => { owner.jobData.additionalMandatoryEligibility = 'Professional certification required' })
  const jobs = await run(transport({closingRole})), observed = jobs.nativeCollectionEvidence.observations[0]
  assert.equal(observed.opening.sourceDetailComplete, true)
  assert.equal(observed.closing.sourceNativeRoleModel.additionalMandatoryEligibility, 'Professional certification required')
  assert.equal(observed.job.sourceDetailComplete, false)
  assert.equal(observed.job.detailClosingQualified, false)
  assert.match(observed.holds.join(' '), /additionalMandatoryEligibility/)
  assert.equal(observed.opening.sourceNativeResponseHtml, role)
  assert.equal(observed.closing.sourceNativeResponseHtml, closingRole)
})

test('unreviewed criterion only on closing census holds its affected role without contaminating 34 other summary identities', async () => {
  const closingListing = mutateEmbeddedFlight(listing, 'jobOpenings', owner => { owner.jobOpenings[0].job_post[0].additionalMandatoryEligibility = 'Professional certification required' })
  const jobs = await run(transport({closingListing})), audit = jobs.nativeCollectionEvidence
  assert.equal(audit.observations.length, 35)
  assert.match(audit.observations[0].holds.join(' '), /additionalMandatoryEligibility/)
  assert.equal(audit.observations[0].job.sourceDetailComplete, false)
  assert.equal(audit.observations.slice(1).every(value => !value.holds.some(hold => /additionalMandatoryEligibility/.test(hold))), true)
  assert.equal(audit.closingListing.rows[0].originalRecord.additionalMandatoryEligibility, 'Professional certification required')
})

test('a role absent from final census is retained as held rather than inferred closed or deleted', async () => {
  const closingListing = mutateEmbeddedFlight(listing, 'jobOpenings', owner => { owner.jobOpenings[0].job_post.shift() })
  const jobs = await run(transport({closingListing})), audit = jobs.nativeCollectionEvidence
  assert.equal(audit.observations.length, 35)
  assert.match(audit.observations[0].holds.join(' '), /closing.*missing|missing.*closing/i)
  assert.equal(audit.observations[0].job.sourceDetailComplete, false)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(audit.companyIndiaTotal, null)
})

test('a native role 404 retains its unverified hold and still permits the closing listing', async () => {
  const native = transport({roleStatus: 404}), jobs = await run(native), audit = jobs.nativeCollectionEvidence
  assert.deepEqual(native.calls, [INDEX, ROLE, INDEX])
  assert.equal(audit.observations.length, 35)
  assert.equal(audit.observations[0].job, null)
  assert.match(audit.observations[0].holds.join(' '), /404/)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.notEqual(readInventoryEvidence(jobs).status, 'verified-empty')
})

test('native access denial remains a terminal failure with the earlier original listing evidence attached', async () => {
  const native = transport({roleStatus: 403})
  await assert.rejects(run(native), error => {
    assert.equal(error.failureKind, 'blocked_or_access_denied')
    assert.equal(error.partial, true)
    assert.equal(error.nativeEvidence.observations.length, 35)
    assert.equal(error.nativeEvidence.originalResponses.length, 2)
    assert.equal(error.nativeEvidence.lifecycleCleanupAllowed, false)
    return true
  })
  assert.deepEqual(native.calls, [INDEX, ROLE])
})

test('explicit zero caller cap performs no read and never invents verified empty inventory', async () => {
  const native = transport(), jobs = await run(native, {maxJobs: 0})
  assert.equal(native.calls.length, 0)
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount, 0)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(readInventoryEvidence(jobs).firstParty, false)
  assert.notEqual(readInventoryEvidence(jobs).status, 'verified-empty')
})
