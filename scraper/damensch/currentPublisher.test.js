import assert from 'node:assert/strict'
import test from 'node:test'
import { buildScrapers } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { ABOUT_URL, HOMEPAGE_URL } from './currentPublisher.js'

const runner = () => buildScrapers().find(item => item.name === 'damensch')
const storefront = (url, { organization = 'Damensch', extra = '' } = {}) => {
  const about = url === ABOUT_URL
  return [
    '<title>' + (about ? 'DaMENSCH About us' : 'DaMENSCH | Everyday Essentials') + '</title>',
    '<link rel="canonical" href="' + (about ? ABOUT_URL : HOMEPAGE_URL.slice(0, -1)) + '">',
    '<script type="application/ld+json">' + JSON.stringify({
      '@type': 'Organization', name: organization, url: HOMEPAGE_URL,
    }) + '</script>',
    '<script type="application/ld+json">' + JSON.stringify({
      '@type': 'LocalBusiness', name: 'Damensch', url: HOMEPAGE_URL, '@id': HOMEPAGE_URL,
    }) + '</script>',
    about ? '<h2>Fashion That Thinks</h2>' : '<h1>Everyday essentials</h1>',
    extra,
  ].join('')
}
const expose = (url, body, status = 200, headers = {}) => {
  const response = new Response(body, { status, headers: { 'content-type': 'text/html', ...headers } })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

test('registered DaMENSCH reads the two current publishers and holds unknown totals', async () => {
  const calls = []
  const jobs = await runner().run({
    async fetchImpl(url, init) {
      calls.push([url, init.method, init.redirect, init.credentials])
      return expose(url, storefront(url))
    },
  })
  assert.deepEqual(calls, [[HOMEPAGE_URL, 'GET', 'manual', 'omit'], [ABOUT_URL, 'GET', 'manual', 'omit']])
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('registered DaMENSCH stops at a changed publisher, published jobs or explicit access challenge', async () => {
  const variants = [
    [() => expose(HOMEPAGE_URL, storefront(HOMEPAGE_URL, { organization: 'Different employer' })), /identity changed/],
    [() => expose(HOMEPAGE_URL, storefront(HOMEPAGE_URL, { extra: '<a href="/jobs">Jobs</a>' })), /declares public recruiting/],
    [() => expose(HOMEPAGE_URL, null, 200, { 'cf-mitigated': 'challenge' }),
      error => error.httpStatus === 200 && error.accessChallenge === true
        && error.nativeCollectionEvidence.originalResponses[0].bodyComplete === false],
  ]
  for (const [reply, expectError] of variants) {
    const calls = []
    await assert.rejects(runner().run({
      async fetchImpl(url) {
        calls.push(url)
        return reply()
      },
    }), expectError)
    assert.deepEqual(calls, [HOMEPAGE_URL])
  }
})
