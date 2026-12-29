import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'

import { createCurrentPlivoScraper } from './currentHandoff.js'

const careers = 'https://www.plivo.com/jobs/'
const componentPath = '/_astro/JobsPage.test.js'
const component = new URL(componentPath, careers).href
const feed = 'https://api.lever.co/v0/postings/plivo?mode=json'
const code = `fetch(${JSON.stringify(feed)})`
const profile = { source: 'plivo', primaryURL: careers, primaryPages: [careers], declaration: {
  kind: 'active-declared-astro-component', scriptSpecifier: componentPath, scriptURL: component,
  scriptSHA256: createHash('sha256').update(code).digest('hex'), reviewedAlternates: [{
    scriptSpecifier: '/_astro/JobsPage.earlier.js', scriptURL: 'https://www.plivo.com/_astro/JobsPage.earlier.js',
    scriptSHA256: createHash('sha256').update('earlier').digest('hex'),
  }],
} }

function reply(url, status, body, type) {
  const response = new Response(body, { status, headers: { 'content-type': type } })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

function current({ bytes = code, feedStatus = 404 } = {}) {
  const calls = []
  const scraper = createCurrentPlivoScraper(profile, feed, { fetchImpl: async (url, options) => {
    calls.push(url)
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    if (url === careers) return reply(url, 200,
      `<head><title>Jobs | Plivo</title></head><body><astro-island component-url="${componentPath}"></astro-island></body>`, 'text/html')
    if (url === component) return reply(url, 200, bytes, 'application/javascript')
    assert.equal(url, feed)
    return reply(url, feedStatus, feedStatus === 200 ? '{}' : null, 'application/json')
  } })
  return { calls, scraper }
}

test('preserves a declared feed’s exact 404 without opening the fallback board', async () => {
  const { calls, scraper } = current()
  await assert.rejects(scraper.run(), error => error.httpStatus === 404 && error.requestedUrl === feed
    && error.failureKind === 'upstream_unavailable' && error.lifecycleCleanupAllowed === false)
  assert.deepEqual(calls, [careers, component, feed])
})

test('holds a changed renderer before acquiring the feed', async () => {
  const { calls, scraper } = current({ bytes: `${code};` })
  await assert.rejects(scraper.run(), { failureKind: 'coverage_gap', abortRetries: true })
  assert.deepEqual(calls, [careers, component])
})

test('holds a successful HTTP response with an invalid vacancy list', async () => {
  const { calls, scraper } = current({ feedStatus: 200 })
  await assert.rejects(scraper.run(), { failureKind: 'coverage_gap', sourceScopeComplete: false })
  assert.deepEqual(calls, [careers, component, feed])
})
