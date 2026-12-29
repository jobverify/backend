import assert from 'node:assert/strict'
import test from 'node:test'

import { CONTACT_PAGE_URL, HOMEPAGE_URL, run } from '../../scraper/ivtlinfoviewtechnologies/script.js'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../utils/sourceObservationEvidence.js'

const wrap = (page, url, body) => `<html><head>
  <title>${page} - Works Applications India</title>
  <link rel="canonical" href="${url}">
  <meta property="og:site_name" content="Works Applications India">
</head><body>${body}</body></html>`
const home = wrap('Home', HOMEPAGE_URL, `<header><a href="${CONTACT_PAGE_URL}">Contact</a></header>
  <main id="main">
    <h2>Works Applications (India)</h2>
    <p>Formerly known as Infoview</p>
    <p>Talk to our experts right away!</p>
  </main>`)
const contact = wrap('Contact', CONTACT_PAGE_URL, `<main id="main">
  <h1>Contact us</h1>
  <h2>Works Application (India)</h2>
  <a href="mailto:hr-office@ivtlinfoview.co.jp">wai-hr@worksap.co.jp</a>
</main>`)

function recordedRequests(pages) {
  const calls = []
  const canceled = []
  return { calls, canceled, fetchImpl: async (url, options) => {
    calls.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    assert.ok(Object.hasOwn(pages, url), `Unrecorded request: ${url}`)
    const { body, status = 200, headers = {}, terminal = false } = pages[url]
    const response = new Response(body, { status, headers: { 'content-type': 'text/html', ...headers } })
    if (terminal) Object.defineProperty(response, 'body', { value: {
      getReader: () => assert.fail('Read a terminal response body'), cancel: () => canceled.push(url),
    } })
    return Object.defineProperty(response, 'url', { value: url })
  } }
}

test('current IVTL contact observation preserves the discrepant address pair and unknown vacancy counts', async () => {
  const { calls, fetchImpl } = recordedRequests({ [HOMEPAGE_URL]: { body: home }, [CONTACT_PAGE_URL]: { body: contact } })
  const jobs = await run({ fetchImpl })
  assert.deepEqual(calls, [HOMEPAGE_URL, CONTACT_PAGE_URL])
  assert.deepEqual(jobs, [])
  assert.deepEqual(jobs.nativeCollectionEvidence.hrContact, {
    displayedAddress: 'wai-hr@worksap.co.jp', declaredMailto: 'mailto:hr-office@ivtlinfoview.co.jp', addressesAgree: false,
  })
  assert.equal(readSourceObservationEvidence(jobs), null)
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.reportedTotal, null)
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
})

test('current IVTL homepage holds changed contact or recruiting declarations without following them', async () => {
  const changed = [
    home.replace(CONTACT_PAGE_URL, 'https://unrelated.example/contact/'),
    home.replace('</header>', '<a href="https://unrelated.example/#entry" aria-label="Careers">Learn more</a></header>'),
  ]
  for (const body of changed) {
    const { calls, fetchImpl } = recordedRequests({ [HOMEPAGE_URL]: { body } })
    await assert.rejects(run({ fetchImpl }), { failureKind: 'coverage_gap', lifecycleCleanupAllowed: false })
    assert.deepEqual(calls, [HOMEPAGE_URL])
  }
})

test('current IVTL contact retains a terminal denial or challenge without interpreting the body', async () => {
  for (const packet of [{ status: 403 }, { status: 200, headers: { 'cf-mitigated': 'challenge' } }]) {
    const { calls, canceled, fetchImpl } = recordedRequests({
      [HOMEPAGE_URL]: { body: home }, [CONTACT_PAGE_URL]: { ...packet, terminal: true },
    })
    await assert.rejects(run({ fetchImpl }), {
      status: packet.status, failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false,
    })
    assert.deepEqual(calls, [HOMEPAGE_URL, CONTACT_PAGE_URL])
    assert.deepEqual(canceled, [CONTACT_PAGE_URL])
  }
})
