import assert from 'node:assert/strict'
import test from 'node:test'

const loadDsqSoftwareModule = async () => {
  try {
    return await import('../../scraper/dsqsoftware/script.js')
  } catch {
    assert.fail('Expected DSQ Software scraper module at ../../scraper/dsqsoftware/script.js')
  }
}

test('DSQ Software retains the historical candidate list alongside the verified configured origin', async () => {
  const dsq = await loadDsqSoftwareModule()

  assert.equal(dsq.SOURCE, 'dsqsoftware')
  assert.equal(dsq.COMPANY, 'DSQ Software')
  assert.equal(dsq.VERIFIED_AT, '2026-12-29')
  assert.match(dsq.VERIFIED_SURFACE_SUMMARY, /https:\/\/dsqsoftware\.com\/ HTTPS request and separate A and AAAA lookups returned ENOTFOUND/)
  assert.match(dsq.VERIFIED_SURFACE_SUMMARY, /India and company-wide vacancy totals are unknown/)
  assert.deepEqual(dsq.CANDIDATE_FIRST_PARTY_URLS, [
    'https://dsqsoftware.com/',
    'https://www.dsqsoftware.com/',
    'https://dsqsoftware.com/careers',
    'https://www.dsqsoftware.com/careers',
    'https://dsqsoftware.com/jobs',
    'https://www.dsqsoftware.com/jobs',
    'https://dsqsoftware.co.in/',
    'https://www.dsqsoftware.co.in/',
    'https://dsqsoftware.co.in/careers',
    'https://www.dsqsoftware.co.in/careers',
    'https://dsqworld.com/',
    'https://www.dsqworld.com/',
    'https://dsqworld.com/careers',
    'https://www.dsqworld.com/careers',
  ])
  assert.deepEqual(dsq.CANDIDATE_FIRST_PARTY_HOSTS, [
    'dsqsoftware.com',
    'www.dsqsoftware.com',
    'careers.dsqsoftware.com',
    'jobs.dsqsoftware.com',
    'dsqsoftware.co.in',
    'www.dsqsoftware.co.in',
    'careers.dsqsoftware.co.in',
    'jobs.dsqsoftware.co.in',
    'dsqworld.com',
    'www.dsqworld.com',
    'careers.dsqworld.com',
    'jobs.dsqworld.com',
  ])
  assert.equal(dsq.hasResolvableFirstPartyHost([]), false)
  assert.equal(dsq.hasResolvableFirstPartyHost(['104.21.0.1']), true)
})

const configuredUrl = 'https://dsqsoftware.com/'

function exactOrigin(handle) {
  let count = 0
  return {
    fetchImpl(url, options) {
      assert.equal(++count, 1)
      assert.equal(url, configuredUrl)
      assert.equal(options.method, 'GET')
      assert.equal(options.redirect, 'manual')
      assert.equal(options.credentials, 'omit')
      assert.equal(options.body, undefined)
      return handle()
    },
    assertCount(expected = 1) { assert.equal(count, expected) },
  }
}

function document(body, status = 200, headers = {}) {
  const response = new Response(body, { status, headers: { 'content-type': 'text/html', ...headers } })
  Object.defineProperty(response, 'url', { value: configuredUrl })
  return response
}

test('DSQ Software exact origin DNS failure preserves the physical cause and unknown quantities', async () => {
  const dsq = await loadDsqSoftwareModule()
  const cause = Object.assign(new Error('getaddrinfo ENOTFOUND dsqsoftware.com'), { code: 'ENOTFOUND' })
  const transport = exactOrigin(() => { throw new TypeError('fetch failed', { cause }) })
  await assert.rejects(dsq.run({ fetchImpl: transport.fetchImpl }), error => error.code === 'DSQ_SOFTWARE_DNS_UNAVAILABLE'
    && error.cause.cause === cause && error.failureKind === 'network_or_timeout' && error.abortRetries === true
    && error.companyIndiaTotal === null && error.companyGlobalTotal === null && error.lifecycleCleanupAllowed === false)
  transport.assertCount()
})

test('DSQ Software holds newly reachable pages until employer and India authority are verified', async () => {
  const dsq = await loadDsqSoftwareModule()
  const transport = exactOrigin(() => document('<title>Jobs in India</title><a href="/jobs">Current openings</a>'))
  await assert.rejects(dsq.run({ fetchImpl: transport.fetchImpl }), error => error.failureKind === 'coverage_gap'
    && error.companyIndiaTotal === null && error.companyGlobalTotal === null && error.lifecycleCleanupAllowed === false)
  transport.assertCount()
})

test('DSQ Software retains an unfamiliar redirect without reading the destination', async () => {
  const dsq = await loadDsqSoftwareModule()
  const transport = exactOrigin(() => document('', 301, { location: 'https://dsqworld.com/' }))
  await assert.rejects(dsq.run({ fetchImpl: transport.fetchImpl }), error => error.status === 301 && error.abortRetries
    && error.lifecycleCleanupAllowed === false)
  transport.assertCount()
})

test('DSQ Software stops at a real origin denial or challenge', async () => {
  const dsq = await loadDsqSoftwareModule()
  const denied = exactOrigin(() => document('<title>Access denied</title>', 403))
  await assert.rejects(dsq.run({ fetchImpl: denied.fetchImpl }), error => error.status === 403
    && error.failureKind === 'blocked_or_access_denied' && error.abortRetries === true)
  denied.assertCount()

  const gate = exactOrigin(() => document('<title>Just a moment</title>'))
  await assert.rejects(dsq.run({ fetchImpl: gate.fetchImpl }), error => error.status === 200
    && error.accessChallenge === true && error.lifecycleCleanupAllowed === false)
  gate.assertCount()
})

test('DSQ Software does not start a configured origin read after caller cancellation', async () => {
  const dsq = await loadDsqSoftwareModule()
  const transport = exactOrigin(() => assert.fail('Cancelled source unexpectedly performed a read'))
  const reason = new Error('cancelled by caller')
  await assert.rejects(dsq.run({ fetchImpl: transport.fetchImpl, signal: AbortSignal.abort(reason) }), error => error === reason)
  transport.assertCount(0)
})

test('DSQ Software unresolved hosts cannot establish an empty vacancy inventory', async () => {
  const dsq = await loadDsqSoftwareModule()
  const calls = []

  await assert.rejects(dsq.createDsqSoftwareScraper().run({
    resolveHosts: async (hosts) => {
      calls.push([...hosts])
      return []
    },
  }), error => error.code === 'DSQ_SOFTWARE_DNS_UNAVAILABLE' && error.lifecycleCleanupAllowed === false)

  assert.deepEqual(calls, [dsq.CANDIDATE_FIRST_PARTY_HOSTS])
})

test('DSQ Software sentinel fails closed when any verified first-party host starts resolving', async () => {
  const dsq = await loadDsqSoftwareModule()

  await assert.rejects(
    dsq.createDsqSoftwareScraper().run({
      resolveHosts: async () => ['104.21.0.1'],
    }),
    /DSQ Software verified unresolved first-party surface changed|first-party hosts now resolve/i,
  )
})
