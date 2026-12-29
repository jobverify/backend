import assert from 'node:assert/strict'
import test from 'node:test'
import { createBaserowScraper } from './script.js'

const listingUrl = 'https://baserow.io/jobs'
const rendererUrl = 'https://baserow.io/_nuxt/CThEA9Y2.js'
const references = [['Reactive', 1], { serverRendered: 2, path: 3, data: 4 }, true, '/jobs', { 'cms-page-/jobs': 5 },
  { id: 6, meta: 7, title: 10, intro_title: 10, jobs: 11 }, 402, { type: 8, slug: 9 }, 'saas_cms.JobsListingPage', 'jobs', 'Jobs', []]

function publisher({ site = 'Baserow', canonical = listingUrl, olderDeclaration = false } = {}) {
  const meta = site ? `<meta property="og:site_name" content="${site}">` : ''
  const older = olderDeclaration ? '<link rel="modulepreload" as="script" href="/_nuxt/BcAoa5gf.js">' : ''
  return `<html><head><title>Jobs</title>${meta}<meta property="og:title" content="Jobs">
    <link rel="canonical" href="${canonical}"><link rel="modulepreload" as="script" href="${rendererUrl}">${older}</head>
    <body><h1>Jobs</h1><div class="job-listing__jobs"></div>
    <script id="__NUXT_DATA__" type="application/json" data-ssr="true">${JSON.stringify(references)}</script></body></html>`
}

function replay(opening, publisherHeaders = {}) {
  const calls = []
  const result = createBaserowScraper().run({ fetchImpl: async (url, options) => {
    const expected = [listingUrl, rendererUrl][calls.length]
    assert.equal(url, expected)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'error')
    assert.equal(options.credentials, 'omit')
    calls.push(url)
    const starts = url === listingUrl
    const response = new Response(starts ? opening : 'Renderer access denied', { status: starts ? 200 : 403,
      headers: { 'content-type': 'text/html', ...(starts ? publisherHeaders : {}) } })
    return Object.defineProperty(response, 'url', { value: url })
  } })
  return { result, calls }
}

test('Baserow qualifies a route title with matching site, canonical and native membership before the declared renderer', async () => {
  const { result, calls } = replay(publisher())
  await assert.rejects(result, { status: 403, requestedUrl: rendererUrl, abortRetries: true })
  assert.deepEqual(calls, [listingUrl, rendererUrl])
})

test('Baserow holds a route title with missing or conflicting publisher identity and ambiguous renderer declarations', async () => {
  const pages = [publisher({ site: '' }), publisher({ site: 'Another company' }),
    publisher({ canonical: 'https://baserow.io/careers' }), publisher({ olderDeclaration: true })]
  for (const html of pages) {
    const { result, calls } = replay(html)
    await assert.rejects(result, { failureKind: 'parser_or_contract_error', abortRetries: true, lifecycleCleanupAllowed: false })
    assert.deepEqual(calls, [listingUrl])
  }
})

test('Baserow retains a publisher access challenge even with an otherwise qualifying title and renderer', async () => {
  const { result, calls } = replay(publisher(), { 'cf-mitigated': 'challenge' })
  await assert.rejects(result, { status: 200, failureKind: 'blocked_or_access_denied', accessChallenge: true, abortRetries: true })
  assert.deepEqual(calls, [listingUrl])
})
