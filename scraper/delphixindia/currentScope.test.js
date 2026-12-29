import assert from 'node:assert/strict'
import test from 'node:test'

import { qualifyDelphixScope } from './currentScope.js'
import { run } from './script.js'

const product = 'https://www.perforce.com/products/delphix'
const brand = { url: product, status: 200, originalText: `<head><title>Test Data Software for AI-Driven Delivery | Perforce Delphix</title>
  <link rel="canonical" href="${product}"></head><body><h1>Perforce Delphix: Trusted Test Data for AI-Driven Software Delivery</h1></body>` }
const publisher = { url: 'https://www.perforce.com/careers', status: 200, originalText: '<head><title>Careers | Perforce Software</title></head><body><a href="/products/delphix">Delphix DevOps Data Platform</a></body>' }
const role = (id, country, jobDescription, scope = false) => ({ jobId: id, country, jobDescription, sourceBrandScopeQualified: scope,
  sourceCountryScopeUnresolved: false, sourceNativeCountryConflict: false, sourceNativeDetailQualified: true,
  sourceCurrentNativePostingIdentityQualified: true })
const snapshot = roles => {
  const phase = { qualified: true, nativePostIds: roles.map(item => item.jobId), observedNativeRecordCount: roles.length,
    originalIdentityPages: [brand], originalPrimaryPages: [publisher] }
  return { opening: { ...phase }, closing: { ...phase }, observations: roles,
    observationHistory: roles.map(item => ({ id: item.jobId, earlier: item, current: item })) }
}

test('verifies the configured India brand subset from positively attributed current Perforce roles', () => {
  const proof = qualifyDelphixScope(snapshot([
    role('us', 'United States', 'Coordinate team releases.'),
    role('qac', 'India', 'Perforce is looking for a developer to join our Static Analysis team in India.'),
    role('alm', 'India', 'As a member of the ALM Engineering team, you will develop Perforce ALM.'),
    role('puppet', 'India', 'As an engineer at Puppet by Perforce, you will maintain services.'),
    role('akana', 'India', 'Provide timely resolution to Perforce’s Akana product.'),
  ]), [])
  assert.equal(proof.delphixIndiaCount, 0)
  assert.equal(proof.companyIndiaTotal, null)
  assert.equal(proof.lifecycleCleanupAllowed, false)
  assert.deepEqual(proof.worksiteProofs.map(item => item.product), [null, 'QAC', 'ALM', 'Puppet', 'Akana'])
})

test('keeps a generic Perforce India role unverified when it lacks a named product scope', () => {
  assert.equal(qualifyDelphixScope(snapshot([role('india', 'India', 'You will expand the engineering programme.')]), []), null)
})

test('verifies the U.S. alternative locations using both Lever country fields and the exact posted addresses', () => {
  const categories = { location: 'Washington, DC', allLocations: ['Washington, DC', 'Maryland', 'Virginia'] }
  const native = { country: 'US', categories }
  const item = { ...role('federal', null, 'Serve public sector customers.'), sourceCountryScopeUnresolved: true,
    sourceNativeRecord: native, sourceNativeListingRecord: native,
    sourceNativeJobPosting: { jobLocation: categories.allLocations.map(addressLocality => ({ address: { addressLocality } })) } }
  assert.deepEqual(qualifyDelphixScope(snapshot([item]), []).worksiteProofs,
    [{ id: 'federal', country: 'United States', product: null }])
  item.sourceNativeJobPosting.jobLocation[1].address.addressCountry = 'IN'
  assert.equal(qualifyDelphixScope(snapshot([item]), []), null)
})

test('keeps a complete configured result only when the selected Delphix India role remains present', () => {
  const audit = snapshot([role('delphix', 'India', 'You will join the Delphix team.', true)])
  assert.equal(qualifyDelphixScope(audit, []), null)
  assert.equal(qualifyDelphixScope(audit, [{ jobId: 'delphix' }]).delphixIndiaCount, 1)
})

test('holds changes in the Perforce-to-Delphix publisher link or closing role identities', () => {
  const audit = snapshot([role('us', 'United States', 'Coordinate team releases.')])
  assert.equal(qualifyDelphixScope({ ...audit, closing: { ...audit.closing, nativePostIds: ['other'] } }, []), null)
  assert.equal(qualifyDelphixScope({ ...audit, opening: { ...audit.opening, originalPrimaryPages: [{ ...publisher, originalText: '<h1>Perforce</h1>' }] } }, []), null)
})

test('stops after a current product-page access boundary and retains its exact status', async () => {
  const calls = []
  const body = new ReadableStream({ pull() { assert.fail('Terminal body was read') } }, { highWaterMark: 0 })
  const response = new Response(body, { status: 429, headers: { 'cf-mitigated': 'challenge' } })
  Object.defineProperty(response, 'url', { value: product })
  await assert.rejects(run({ fetchImpl: async (url, options) => {
    calls.push(url)
    assert.equal(options.credentials, 'omit')
    return response
  } }), error => error.httpStatus === 429 && error.failureKind === 'blocked_or_access_denied' && error.abortRetries)
  assert.deepEqual(calls, [product])
})
