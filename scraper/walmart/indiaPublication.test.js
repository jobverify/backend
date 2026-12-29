import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { WALMART_INDIA_BOARD_URL, WALMART_INDIA_PUBLISHER_URL } from './catalog.js'
import { createWalmartScraper } from './script.js'

const label = 'Global Tech India Careers Website'
const publisher = (declaration = `<a href="${WALMART_INDIA_BOARD_URL}">${label}</a>`) => `
  <html><head><title>Walmart in India</title>
  <link rel="canonical" href="${WALMART_INDIA_PUBLISHER_URL}"></head>
  <body><h3>Walmart Global Tech in India</h3>${declaration}</body></html>`

function response(url, body, status = 200, headers = {}) {
  const value = new Response(body, { status, headers: { 'content-type': 'text/html', ...headers } })
  Object.defineProperty(value, 'url', { value: url })
  return value
}

for (const status of [200, 429]) {
  test(`stops at an HTTP ${status} Workday access challenge before reading its body`, async () => {
    const calls = []
    let reads = 0
    const body = new ReadableStream({
      pull(controller) {
        reads++
        controller.close()
      },
    }, { highWaterMark: 0 })
    const fetchImpl = async (url, options) => {
      calls.push(url)
      assert.equal(options.redirect, 'manual')
      assert.equal(options.credentials, 'omit')
      if (url === WALMART_INDIA_PUBLISHER_URL) return response(url, publisher())
      assert.equal(url, WALMART_INDIA_BOARD_URL)
      return response(url, body, status, { 'cf-mitigated': 'challenge' })
    }
    await assert.rejects(createWalmartScraper().run({ fetchImpl }), error => {
      assert.equal(error.failureKind, 'blocked_or_access_denied')
      assert.equal(error.httpStatus, status)
      assert.equal(error.abortRetries, true)
      assert.equal(error.lifecycleCleanupAllowed, false)
      return true
    })
    assert.deepEqual(calls, [WALMART_INDIA_PUBLISHER_URL, WALMART_INDIA_BOARD_URL])
    assert.equal(reads, 0)
  })
}

test('holds a changed or hidden India board handoff before contacting a board', async () => {
  for (const declaration of [
    `<a href="https://careers.walmart.com/us/en/results">${label}</a>`,
    `<template><a href="${WALMART_INDIA_BOARD_URL}">${label}</a></template>`,
  ]) {
    const jobs = await createWalmartScraper().run({ fetchImpl: async url => {
      assert.equal(url, WALMART_INDIA_PUBLISHER_URL)
      return response(url, publisher(declaration))
    } })
    const evidence = readInventoryEvidence(jobs)
    assert.equal(evidence.status, 'coverage-gap')
    assert.equal(evidence.pagesFetched, 1)
    assert.equal(evidence.reason, 'walmart-india-publisher-declaration-changed')
  }
})

test('a reachable India board shell still requires a finished native inventory', async () => {
  const calls = []
  const jobs = await createWalmartScraper().run({ fetchImpl: async url => {
    calls.push(url)
    return response(url, url === WALMART_INDIA_PUBLISHER_URL ? publisher() : '<div id="root">0 jobs</div>')
  } })
  const evidence = readInventoryEvidence(jobs)
  assert.deepEqual(calls, [WALMART_INDIA_PUBLISHER_URL, WALMART_INDIA_BOARD_URL])
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
})
