import assert from 'node:assert/strict'
import test from 'node:test'

import { run as runDagster } from '../dagster/script.js'
import { run as runPrefect } from './script.js'

const dagster = 'https://dagster.io/company/careers'
const careers = 'https://www.prefect.io/careers'
const current = '/_next/static/immutable/chunks/3jxud2ukjtza6.js'
const earlier = '/_next/static/immutable/chunks/2f4cex8lqruic.js'

const response = (url, status, body, headers = {}) => {
  const reply = new Response(body, { status, headers })
  Object.defineProperty(reply, 'url', { value: url })
  return reply
}

test('a changed Dagster redirect cannot authorize a Prefect read', async () => {
  const calls = []
  await assert.rejects(runDagster({ fetchImpl: async (url, options) => {
    calls.push(url)
    assert.equal(options.redirect, 'manual')
    return response(url, 308, null, { location: 'https://www.prefect.io/' })
  } }), { code: 'PREFECT_PUBLISHER_HANDOFF_CHANGED', failureKind: 'coverage_gap', lifecycleCleanupAllowed: false })
  assert.deepEqual(calls, [dagster])
})

test('an exact Dagster redirect allows the confirmed Prefect route and stops on its access boundary', async () => {
  const calls = []
  let canceled = false
  const body = new ReadableStream({ pull: () => assert.fail('Access response was read'), cancel: () => { canceled = true } }, { highWaterMark: 0 })
  await assert.rejects(runDagster({ fetchImpl: async (url, options) => {
    calls.push(url)
    assert.equal(options.credentials, 'omit')
    if (url === dagster) return response(url, 308, null, { location: careers })
    return response(url, 403, body, { 'cf-mitigated': 'challenge' })
  } }), error => error.httpStatus === 403 && error.failureKind === 'blocked_or_access_denied' && error.abortRetries === true)
  assert.deepEqual(calls, [dagster, careers])
  assert.equal(canceled, true)
})

test('active old and current Prefect declarations together leave the publisher unqualified', async () => {
  const calls = []
  await assert.rejects(runPrefect({ fetchImpl: async url => {
    calls.push(url)
    const html = `<script src="${current}"></script><script src="${earlier}"></script>`
    return response(url, 200, html, { 'content-type': 'text/html' })
  } }), { code: 'PREFECT_NATIVE_DECLARATION_CHANGED', abortRetries: true })
  assert.deepEqual(calls, [careers])
})
