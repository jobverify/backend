import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'
import {
  BRANDED_HOMEPAGE_URL, CAREERS_HANDOFF_URL, COMPANY, GENERIC_AIRTEL_CAREERS_URL, SOURCE,
  createAirtelXLabsScraper, hasBrandedHomepageSignal, hasGenericAirtelCareersSignal,
} from '../../scraper/airtelxlabs/script.js'

const brandedHomepageHtml = '<html><head><title>airtelxlabs</title></head><frameset><frame src="' + CAREERS_HANDOFF_URL + '"></frameset></html>'
const genericParentHtml = '<html><head><title>Airtel Careers</title></head><body><noscript>You need to enable JavaScript to run this app.</noscript></body></html>'
const completeParentHtml = '<title>Airtel Careers</title><h1>Careers at Airtel</h1><script>window.config = { darwinboxURL: "https://airtel.darwinbox.in/ms/candidatev2/main/careers/allJobs", apiUrl: "https://careersapi.airtel.com/" }</script>'

const response = (url, status, html, headers = {}) => {
  const result = new Response(html, { status, headers: { 'content-type': 'text/html', ...headers } })
  Object.defineProperty(result, 'url', { value: url })
  return result
}

test('Airtel X Labs binds the active branded frame and recognizes the separate Airtel publisher', () => {
  assert.equal(SOURCE, 'airtelxlabs')
  assert.equal(COMPANY, 'Airtel X Labs')
  assert.equal(BRANDED_HOMEPAGE_URL, 'https://www.airtelxlabs.com/')
  assert.equal(CAREERS_HANDOFF_URL, 'https://www.airtel.in/careers/airtelxlabs/')
  assert.equal(GENERIC_AIRTEL_CAREERS_URL, 'https://careers.airtel.com/')
  assert.equal(hasBrandedHomepageSignal(brandedHomepageHtml), true)
  assert.equal(hasBrandedHomepageSignal('<template>' + brandedHomepageHtml + '</template>'), false)
  assert.equal(hasBrandedHomepageSignal(brandedHomepageHtml.replace('</frameset>', '<frame src="https://elsewhere.invalid/"></frameset>')), false)
  assert.equal(hasGenericAirtelCareersSignal(genericParentHtml), true)
  assert.equal(hasGenericAirtelCareersSignal(completeParentHtml), true)
  assert.equal(hasGenericAirtelCareersSignal(completeParentHtml + '<p>Airtel X Labs</p>'), false)
})

test('Airtel X Labs verifies both chains through the exact declared redirect and holds inventory scope', async () => {
  const requests = []
  const jobs = await createAirtelXLabsScraper().run({ fetchImpl: async (url, options) => {
    requests.push(url)
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    if (url === BRANDED_HOMEPAGE_URL) return response(url, 200, brandedHomepageHtml)
    if (url === CAREERS_HANDOFF_URL) return response(url, 301, null, { location: 'https://careers.airtel.com' })
    assert.equal(url, GENERIC_AIRTEL_CAREERS_URL)
    return response(url, 200, genericParentHtml)
  } })

  const chain = [BRANDED_HOMEPAGE_URL, CAREERS_HANDOFF_URL, GENERIC_AIRTEL_CAREERS_URL]
  assert.deepEqual(requests, [...chain, ...chain])
  assert.deepEqual(jobs, [])
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.firstParty, false)
  assert.equal(inventory.reportedTotal, null)
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(jobs.nativeCollectionEvidence.openingClosingMatched, true)
})

test('Airtel X Labs keeps compatibility with an injected final-page callback without probing sibling routes', async () => {
  const requests = []
  const jobs = await createAirtelXLabsScraper().run({ fetchPage: async url => {
    requests.push(url)
    if (url === BRANDED_HOMEPAGE_URL) return { status: 200, url, html: brandedHomepageHtml }
    assert.equal(url, CAREERS_HANDOFF_URL)
    return { status: 200, url: GENERIC_AIRTEL_CAREERS_URL, html: completeParentHtml }
  } })
  assert.deepEqual(requests, [BRANDED_HOMEPAGE_URL, CAREERS_HANDOFF_URL])
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs).firstParty, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

for (const status of [403, 429]) {
  test('Airtel X Labs stops after the exact public HTTP ' + status + ' boundary', async () => {
    const requests = []
    let canceled = 0
    await assert.rejects(createAirtelXLabsScraper().run({
      fetchBrowserPage: async () => assert.fail('The access boundary must stay terminal'),
      fetchImpl: async url => {
        requests.push(url)
        if (url === BRANDED_HOMEPAGE_URL) return response(url, 200, brandedHomepageHtml)
        if (url === CAREERS_HANDOFF_URL) return response(url, 301, null, { location: GENERIC_AIRTEL_CAREERS_URL })
        assert.equal(url, GENERIC_AIRTEL_CAREERS_URL)
        return { url, status, headers: new Headers(),
          body: { cancel: async () => { canceled++ }, getReader() { assert.fail('The denied entity must stay unread') } } }
      },
    }), error => error.status === status && error.failureKind === 'blocked_or_access_denied')
    assert.deepEqual(requests, [BRANDED_HOMEPAGE_URL, CAREERS_HANDOFF_URL, GENERIC_AIRTEL_CAREERS_URL])
    assert.equal(canceled, 1)
  })
}

test('Airtel X Labs never follows a different careers redirect', async () => {
  const requests = []
  await assert.rejects(createAirtelXLabsScraper().run({ fetchImpl: async url => {
    requests.push(url)
    if (url === BRANDED_HOMEPAGE_URL) return response(url, 200, brandedHomepageHtml)
    assert.equal(url, CAREERS_HANDOFF_URL)
    return response(url, 301, null, { location: 'https://unbound.invalid/' })
  } }), /declared careers redirect changed/i)
  assert.deepEqual(requests, [BRANDED_HOMEPAGE_URL, CAREERS_HANDOFF_URL])
})
