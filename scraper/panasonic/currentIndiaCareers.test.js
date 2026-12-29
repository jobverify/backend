import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { INDIA_CAREERS_URL, INDIA_CORPORATE_URL } from './currentIndiaCareers.js'
import { createPanasonicScraper } from './script.js'

const FIXED_TIME = '2026-12-28T00:00:00.000Z'
const DOMESTIC_LINK = `<a href="${INDIA_CAREERS_URL}">Careers</a>`
const publisher = links => `<!doctype html><html><head><title>About Us - Panasonic India</title>
  <link rel="canonical" href="${INDIA_CORPORATE_URL}"></head><body>${links}
  <a href="https://holdings.panasonic/global/corporate/careers.html">Careers [Global site]</a></body></html>`

const reply = (url, body, status = 200, headers = {}) => {
  const response = new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...headers } })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

test('Panasonic stops at the exact India handoff when its certificate has expired', async () => {
  const calls = []
  const jobs = await createPanasonicScraper({ now: () => FIXED_TIME }).run({ fetchImpl: async (url, options) => {
    calls.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    if (url === INDIA_CORPORATE_URL) return reply(url, publisher(DOMESTIC_LINK))
    assert.equal(url, INDIA_CAREERS_URL)
    const certificate = Object.assign(new Error('certificate has expired'), { code: 'CERT_HAS_EXPIRED' })
    throw new TypeError('fetch failed', { cause: certificate })
  } })

  assert.deepEqual(calls, [INDIA_CORPORATE_URL, INDIA_CAREERS_URL])
  assert.equal(jobs.length, 0)
  assert.deepEqual(readInventoryEvidence(jobs), {
    status: 'coverage-gap', surface: INDIA_CAREERS_URL, firstParty: true, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: 1, reportedTotal: null, indiaFacetCount: null,
    verifiedAt: FIXED_TIME, reason: 'panasonic-india-handoff-tls-cert-has-expired',
  })
  assert.equal(jobs.nativeCollectionEvidence.surfaceStatus, null)
  assert.equal(jobs.nativeCollectionEvidence.tlsFailureCode, 'CERT_HAS_EXPIRED')
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.readsAttempted, 2)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Panasonic requires the exact active domestic declaration before a handoff read', async () => {
  const changes = [
    publisher(`<template>${DOMESTIC_LINK}</template>`),
    publisher(`${DOMESTIC_LINK}<a href="https://example.test/">Careers</a>`),
    publisher(DOMESTIC_LINK).replace('About Us - Panasonic India', 'Careers'),
  ]
  for (const html of changes) {
    const calls = []
    await assert.rejects(createPanasonicScraper().run({ fetchImpl: async url => {
      calls.push(url)
      return reply(url, html)
    } }), /Panasonic India canonical corporate page or active domestic careers link changed/)
    assert.deepEqual(calls, [INDIA_CORPORATE_URL])
  }
})

test('Panasonic holds a careers challenge and an unverified available listing', async () => {
  const results = [
    { status: 403, headers: { 'cf-mitigated': 'challenge' }, reason: 'panasonic-india-access-challenge-http-403' },
    { status: 200, headers: {}, reason: 'panasonic-india-vacancy-inventory-unverified' },
  ]
  for (const { status, headers, reason } of results) {
    const calls = []
    const jobs = await createPanasonicScraper().run({ fetchImpl: async url => {
      calls.push(url)
      if (url === INDIA_CORPORATE_URL) return reply(url, publisher(DOMESTIC_LINK))
      return reply(url, '<title>Panasonic Careers</title>', status, headers)
    } })
    assert.deepEqual(calls, [INDIA_CORPORATE_URL, INDIA_CAREERS_URL])
    assert.equal(jobs.length, 0)
    assert.equal(readInventoryEvidence(jobs).reason, reason)
    assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
    assert.equal(jobs.nativeCollectionEvidence.surfaceStatus, status)
    assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  }
})
