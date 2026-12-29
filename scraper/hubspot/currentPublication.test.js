import assert from 'node:assert/strict'
import test from 'node:test'

import { parseHubSpotPage, PUBLIC_CAREERS_URL, qualifyHubSpotRoleCountry, runHubSpotPublication } from './currentPublication.js'

const RENDERER_PATH = '/_next/static/immutable/chunks/1ctfxxbc4fxj0.js'
const HTML_TYPE = 'text/html; charset=utf-8'
const ROLE = { id: '8507397', title: 'Principal, Corporate Development', location: 'Flex - San Francisco, California',
  url: `${PUBLIC_CAREERS_URL}8507397/principal-corporate-development/` }

const document = (url, title, frames) => `<!doctype html><html><head><title>${title}</title><link rel="canonical" href="${url}"></head>`
  + `<body><script>self.__next_f.push(${JSON.stringify([1, frames])});</script></body></html>`

const listing = ({ currentPage = 1, totalJobs = 1, pageSize = 1, totalPages = 1, url = ROLE.url,
  location = 'Flex - Dublin, Ireland', imported = RENDERER_PATH } = {}) => document(PUBLIC_CAREERS_URL, 'Grow better with HubSpot. | HubSpot Careers',
  `48:${JSON.stringify(imported)}\n`
  + 'b3:I[293515,["$48"],"JobResults"]\n'
  + '60:' + JSON.stringify(['$', '$Lb3', null, { currentPage, totalJobs, totalPages, pageSize, locale: 'en',
    jobs: [{ id: ROLE.id, title: ROLE.title, url, locations: location, displayDate: '2026-12-21T21:12:21Z', workPattern: 'Hybrid' }],
    filterMetadata: { mappings: { countryToCity: { Ireland: ['Flex - Dublin, Ireland'], 'United States': ['Cambridge, MA, USA'] } } },
  }]) + '\n')

const detail = ({ city = ROLE.location, explicitCountry, url = ROLE.url } = {}) => document(url,
  `${ROLE.title}, ${ROLE.location} | HubSpot Careers`, '21:X\n21:C\n21:X\n21:C\n' + 'b4:'
  + JSON.stringify({ jobId: ROLE.id, jobData: { id: ROLE.id, title: ROLE.title,
    locations: [{ identifier: city, city, countryCode: explicitCountry }],
  } }) + '\n')

function publicResponse(url, status, body, mime = HTML_TYPE) {
  return Object.defineProperty(new Response(body, { status, headers: { 'content-type': mime } }), 'url', { value: url })
}

test('the configured board verifies the requested page, role URL, and explicit countries', () => {
  assert.deepEqual(parseHubSpotPage(listing(), 1).rows[0].countries, ['IE'])
  assert.deepEqual(parseHubSpotPage(listing({ location: 'Dublin, Ireland | Bengaluru, India' }), 1).rows[0].countries, ['IE', 'IN'])
  assert.deepEqual(parseHubSpotPage(listing({ location: 'India, USA' }), 1).rows[0].countries, [])
  assert.throws(() => parseHubSpotPage(listing(), 2), /page controls/)
  assert.throws(() => parseHubSpotPage(listing({ url: ROLE.url.replace('8507397', '8507398') }), 1), /role identity/)
  assert.throws(() => parseHubSpotPage(listing({ imported: '/resembled.js' }), 1), /renderer declaration changed/)
})

test('an individually corroborated city and state survives unrelated repeated stream controls', () => {
  const proof = qualifyHubSpotRoleCountry(detail(), ROLE)
  assert.equal(proof.country, 'US')
  assert.equal(proof.evidence, 'published-role-city-and-state')
  assert.equal(proof.nativeCountryCode, null)
  assert.throws(() => qualifyHubSpotRoleCountry(detail({ explicitCountry: 'IN' }), ROLE), /country remains unresolved/)
  assert.throws(() => qualifyHubSpotRoleCountry(detail({ city: 'Cambridge, Massachusetts' }), ROLE), /location disagrees/)
  assert.throws(() => qualifyHubSpotRoleCountry(detail({ url: PUBLIC_CAREERS_URL }), ROLE), /canonical changed/)
})

test('an exact HTTP 429 is terminal and leaves the response body unread', async () => {
  const calls = []
  let readBody = false
  await assert.rejects(runHubSpotPublication({ fetchImpl: async (url, init) => {
    calls.push(url)
    assert.deepEqual([init.method, init.redirect, init.credentials], ['GET', 'manual', 'omit'])
    const response = publicResponse(url, 429, null)
    return Object.defineProperty(response, 'body', { value: {
      getReader() { readBody = true; throw Error('Terminal body read') }, cancel() { return Promise.resolve() },
    } })
  } }), error => error.status === 429 && error.failureKind === 'blocked_or_access_denied' && error.abortRetries === true
    && error.inventoryEvidence.lifecycleCleanupAllowed === false && error.inventoryEvidence.indiaFacetCount === null)
  assert.deepEqual(calls, [PUBLIC_CAREERS_URL])
  assert.equal(readBody, false)
})

test('a changed renderer stops before public pagination', async () => {
  const calls = []
  await assert.rejects(runHubSpotPublication({ fetchImpl: async url => {
    calls.push(url)
    return calls.length === 1 ? publicResponse(url, 200, listing({ totalJobs: 2, totalPages: 2 }))
      : publicResponse(url, 200, 'Changed module', 'application/javascript')
  } }), /reviewed pagination renderer changed/)
  assert.deepEqual(calls, [PUBLIC_CAREERS_URL, new URL(RENDERER_PATH, PUBLIC_CAREERS_URL).href])
})
