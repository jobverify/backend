import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'
import {
  CAREERS_URL, COMPANY, OFFICIAL_BRAND_NAME, SHARED_CAREERS_API_URL, SHARED_DARWINBOX_URL, SOURCE, VERIFIED_AT,
  createAirtelDigitalScraper, extractMainBundleUrl, hasDistinctAirtelDigitalSignal, hasOfficialCareersShellSignal,
  hasSharedDarwinboxShellSignal, hasVerifiedBundleSignal,
} from '../../scraper/airteldigital/script.js'

const BUNDLE_URL = 'https://careers.airtel.com/static/js/main.57023176.js'
const careersShellHtml = '<html><head><meta name="description" content="Airtel Careers"><title>Airtel Careers</title>'
  + '<script defer src="/static/js/main.57023176.js"></script></head><body>'
  + '<noscript>You need to enable JavaScript to run this app.</noscript><div id="root"></div></body></html>'
const verifiedBundleText = '{"darwinboxURL":"' + SHARED_DARWINBOX_URL + '","apiUrl":"' + SHARED_CAREERS_API_URL + '"}'
const distinctBundleText = verifiedBundleText + ' window.companyLabel = "Airtel Digital";'

test('Airtel Digital distinguishes the reviewed Airtel shell and generic client from its own role authority', () => {
  assert.equal(SOURCE, 'airteldigital')
  assert.equal(COMPANY, 'Airtel Digital')
  assert.equal(OFFICIAL_BRAND_NAME, 'Airtel')
  assert.equal(VERIFIED_AT, '2026-12-29')
  assert.equal(CAREERS_URL, 'https://careers.airtel.com/')
  assert.equal(SHARED_DARWINBOX_URL, 'https://airtel.darwinbox.in/ms/candidatev2/main/careers/allJobs')
  assert.equal(SHARED_CAREERS_API_URL, 'https://careersapi.airtel.com/')
  assert.equal(extractMainBundleUrl(careersShellHtml), BUNDLE_URL)
  assert.equal(hasOfficialCareersShellSignal(careersShellHtml), true)
  assert.equal(hasOfficialCareersShellSignal(careersShellHtml.replace('/static', 'https://foreign.invalid/static')), false)
  assert.equal(hasVerifiedBundleSignal(verifiedBundleText), true)
  assert.equal(hasDistinctAirtelDigitalSignal(verifiedBundleText), false)
  assert.equal(hasDistinctAirtelDigitalSignal(distinctBundleText), true)
  assert.equal(hasSharedDarwinboxShellSignal('<base href="/ms/candidatev2/"><script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"></script><script src="/db-components.esm.js"></script>'), true)
})

test('Airtel Digital preserves the role inventory hold without reading shared recruiting services', async () => {
  const requests = []
  const jobs = await createAirtelDigitalScraper().run({ fetchText: async url => {
    requests.push(url)
    if (url === CAREERS_URL) return careersShellHtml
    assert.equal(url, BUNDLE_URL)
    return verifiedBundleText
  } })
  assert.deepEqual(requests, [CAREERS_URL, BUNDLE_URL])
  assert.deepEqual(jobs, [])
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.firstParty, false)
  assert.equal(inventory.reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Airtel Digital stops on HTTP 403 before reading the body or opening a browser', async () => {
  const requests = []
  let canceled = 0
  await assert.rejects(createAirtelDigitalScraper().run({
    fetchBrowserText: async () => assert.fail('A denied route must not be retried through the browser'),
    fetchImpl: async url => {
      requests.push(url)
      return { url, status: 403, headers: new Headers({ 'cf-mitigated': 'challenge' }),
        body: { cancel: async () => { canceled++ }, getReader() { assert.fail('The denied body must stay unread') } } }
    },
  }), error => error.status === 403 && error.failureKind === 'blocked_or_access_denied')
  assert.deepEqual(requests, [CAREERS_URL])
  assert.equal(canceled, 1)
})

test('Airtel Digital preserves the caller’s original text transport failure', async () => {
  const failure = new TypeError('fetch failed')
  await assert.rejects(createAirtelDigitalScraper().run({
    fetchText: async () => { throw failure },
    fetchBrowserText: async () => assert.fail('Transport failure must retain its original cause'),
  }), error => error === failure)
})

test('Airtel Digital holds a changed group bundle or a new Airtel Digital declaration for verification', async () => {
  await assert.rejects(createAirtelDigitalScraper().run({
    fetchText: async url => url === CAREERS_URL ? careersShellHtml : verifiedBundleText.replace(SHARED_DARWINBOX_URL, 'https://foreign.invalid/jobs'),
  }), /verified Airtel careers bundle/i)
  await assert.rejects(createAirtelDigitalScraper().run({
    fetchText: async url => url === CAREERS_URL ? careersShellHtml : distinctBundleText,
  }), /distinct Airtel Digital public surface/i)
})
