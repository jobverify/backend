import assert from 'node:assert/strict'
import test from 'node:test'

const verifiedLoginShellHtml = '<title>ProvenTech</title><p>Powered by ProvenTech</p>'
  + '<p>ProvenTech Human Resource Management System allows employees to access HR-related information.</p>'
  + '<button>Login</button><a href="/forgot-password">Forgot Password?</a>'
const missingCareersHtml = '<title>Page not found at /careers</title><h1>Page not found</h1>'
const missingJobsHtml = '<title>Page not found at /jobs</title><h1>Page not found</h1>'

const loadModule = () => import('../../scraper/proventech/script.js')
const response = (url, body, status = 200, headers = {}) => Object.defineProperty(new Response(body, {
  status, headers: { 'content-type': 'text/html', ...headers },
}), 'url', { value: url })

test('Proventech bounds response-body reads and propagates their timeout', async (t) => {
  const proventech = await loadModule()
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.ok(options.signal, 'Each request needs an abort signal, including its body read')
    const body = new ReadableStream({
      pull() { return new Promise(() => {}) },
    }, { highWaterMark: 0 })
    return response(url, body)
  })
  await assert.rejects(proventech.run({ requestTimeoutMs: 20 }), { name: 'TimeoutError' })
})

test('Proventech propagates caller cancellation without requesting later routes', async (t) => {
  const proventech = await loadModule()
  const controller = new AbortController()
  const cancellation = new Error('Source cancelled')
  let requests = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests += 1
    assert.equal(url, proventech.HOMEPAGE_URL)
    assert.ok(options.signal, 'The source cancellation signal must reach fetch')
    controller.abort(cancellation)
    options.signal.throwIfAborted()
  })
  await assert.rejects(proventech.run({ signal: controller.signal }), error => error === cancellation)
  assert.equal(requests, 1)
})

test('Proventech rejects an already cancelled source before making a request', async (t) => {
  const proventech = await loadModule()
  const cancellation = new Error('Source cancelled before start')
  let requests = 0
  t.mock.method(globalThis, 'fetch', async () => {
    requests += 1
    throw new Error('Unexpected request after cancellation')
  })
  await assert.rejects(proventech.run({ signal: AbortSignal.abort(cancellation) }), error => error === cancellation)
  assert.equal(requests, 0)
})

test('Proventech preserves upstream HTTP status instead of reporting page drift', async () => {
  const proventech = await loadModule()
  await assert.rejects(proventech.run({
    fetchPage: async url => ({ status: 503, url, html: 'Service unavailable' }),
  }), { status: 503, failureKind: 'network_or_timeout' })
})

test('Proventech distinguishes its historical HRMS and missing-route evidence from the current registration', async () => {
  const proventech = await loadModule()
  assert.equal(proventech.SOURCE, 'proventech')
  assert.equal(proventech.COMPANY, 'Proventech')
  assert.equal(proventech.HOMEPAGE_URL, 'https://proventech.in/')
  assert.deepEqual(proventech.CAREERS_ROUTE_URLS, ['https://proventech.in/index?temp=career'])
  assert.equal(proventech.PROVIDER_METADATA.companyCareerPage, 'https://proventech.in/index?temp=career')
  assert.equal(proventech.PROVIDER_METADATA.verifiedOn, '2026-12-29')
  assert.equal(proventech.hasVerifiedLoginShellSignal(verifiedLoginShellHtml), true)
  assert.equal(proventech.hasPublicJobsSignal(verifiedLoginShellHtml), false)
  assert.equal(proventech.isExpectedMissingCareerRoute({ status: 404, html: missingCareersHtml }), true)
  assert.equal(proventech.isExpectedMissingCareerRoute({ status: 404, html: missingJobsHtml }), true)
})

test('Proventech cancels a response that redirects to its employee HRMS before following it', async () => {
  const proventech = await loadModule()
  const requests = []
  let read = false
  let canceled = false
  await assert.rejects(proventech.run({ fetchImpl: async url => {
    requests.push(url)
    const body = new ReadableStream({
      pull() { read = true },
      cancel() { canceled = true },
    }, { highWaterMark: 0 })
    return response(url, body, 302, { location: 'https://hr.proventech.in/' })
  } }), { status: 302, failureKind: 'blocked_or_access_denied', abortRetries: true })
  assert.deepEqual(requests, [proventech.HOMEPAGE_URL])
  assert.equal(read, false)
  assert.equal(canceled, true)
})

test('Proventech stops a returned employee login page without probing its paths', async () => {
  const proventech = await loadModule()
  const requests = []
  await assert.rejects(proventech.createProventechScraper().run({ fetchPage: async url => {
    requests.push(url)
    return { status: 200, url, html: verifiedLoginShellHtml }
  } }), { status: 200, failureKind: 'blocked_or_access_denied', abortRetries: true })
  assert.deepEqual(requests, [proventech.HOMEPAGE_URL])
})
