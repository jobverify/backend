import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { ASHBY_JOBS_URL, hasCurrentAshbyPublisher } from './ashbyCareers.js'
import { CAREERS_URL, run } from './script.js'

const APP = 'https://d2gjrq7hs8he14.cloudfront.net/webpack5/app.85afae0dd1adbf1becc2.js'
const RUNTIME = 'https://d2gjrq7hs8he14.cloudfront.net/webpack5/runtime~app.20d384616b0d8f8ac880.js'
const LANDING = `<html><head><script>window.__INITIAL_STATE__ = {"routeName":"careers","$_careers":{"jobs":[]},
  "common":{"featureSettings":{"featureSettingsV3":{"web_ashby_jobs":{"enabled":true}}}}};</script>
  <script src="${RUNTIME}" defer></script><script src="${APP}" defer></script></head>
  <body><h1>Join us as we reimagine the future of shopping</h1><button>See Current Openings</button></body></html>`
const ID = '11111111-2222-3333-4444-555555555555'
const TITLE = 'Software Engineer'
const LOCATION = 'IN Tamil Nadu (Chennai) - Office'
const ROLE_URL = `https://jobs.ashbyhq.com/poshmark/${ID}`
const CRITERIA = '<p>Build and operate reliable application services.</p><p>Experience with distributed systems is required.</p>'

const listing = rows => [{ name: 'All Cost Centers', jobs: rows }]
const row = (id, location, title = TITLE) => ({ id, title, location: { name: location },
  absolute_url: `https://jobs.ashbyhq.com/poshmark/${id}` })

function detail(addressCountry = 'India') {
  const schema = { '@type': 'JobPosting', title: TITLE, identifier: { name: 'Poshmark', value: ID },
    hiringOrganization: { name: 'Poshmark', sameAs: 'https://poshmark.com/' },
    jobLocation: { address: { addressLocality: 'Chennai', addressCountry } }, description: CRITERIA, datePosted: '2026-12-01' }
  const model = { organization: { name: 'Poshmark', hostedJobsPageSlug: 'poshmark', publicWebsite: 'https://poshmark.com/',
    organizationId: '212b8bb8-5671-4d24-a23d-efae9088cba8', isDemoOrg: false }, posting: { id: ID, title: TITLE,
    locationName: LOCATION, secondaryLocationNames: [], isListed: true, isConfidential: false, descriptionHtml: CRITERIA } }
  return `<html><head><meta property="og:url" content="${ROLE_URL}">
    <script type="application/ld+json">${JSON.stringify(schema)}</script>
    <script>window.__appData = ${JSON.stringify(model)};</script></head></html>`
}

const response = (url, body, status = 200) => {
  const json = typeof body !== 'string'
  const reply = new Response(json ? JSON.stringify(body) : body, { status,
    headers: { 'Content-Type': json ? 'application/json' : 'text/html' } })
  Object.defineProperty(reply, 'url', { value: url })
  return reply
}

const replay = (packets) => {
  const urls = []
  return { urls, fetchImpl: async (url, init) => {
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    const packet = packets[urls.length]
    urls.push(url)
    assert.equal(url, packet?.[0])
    return response(url, packet[1], packet[2])
  } }
}

test('Poshmark qualifies the one active Ashby client and enabled employer route', () => {
  assert.equal(hasCurrentAshbyPublisher(LANDING), true)
  assert.equal(hasCurrentAshbyPublisher(LANDING.replace('"enabled":true', '"enabled":false')), false)
  assert.equal(hasCurrentAshbyPublisher(LANDING.replace(`src="${APP}"`, `nomodule src="${APP}"`)), false)
  assert.equal(hasCurrentAshbyPublisher(LANDING.replace('</head>', `<script src="${APP}" defer></script></head>`)), false)
})

test('Poshmark verifies the published role and explicit geography without inferring unknown rows', async () => {
  const data = listing([row(ID, LOCATION), row('22222222-2222-3333-4444-555555555555', 'US California (Redwood City) - Office'),
    row('33333333-2222-3333-4444-555555555555', 'Remote')])
  const transport = replay([[CAREERS_URL, LANDING], [ASHBY_JOBS_URL, data], [ROLE_URL, detail()], [ASHBY_JOBS_URL, data]])
  const jobs = await run(transport)
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].city, 'Chennai')
  assert.match(jobs[0].jobDescription, /Experience with distributed systems is required/)
  assert.equal(jobs[0].applicationUrlIsGeneric, true)
  assert.equal(jobs.nativeCollectionEvidence.excludedNonIndiaJobs[0].country, 'United States')
  assert.equal(jobs.nativeCollectionEvidence.heldNativeRecords[0].reason, 'Unqualified office geography')
  assert.deepEqual(transport.urls, [CAREERS_URL, ASHBY_JOBS_URL, ROLE_URL, ASHBY_JOBS_URL])
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Poshmark holds a role whose detail contradicts the published country', async () => {
  const data = listing([row(ID, LOCATION)])
  const transport = replay([[CAREERS_URL, LANDING], [ASHBY_JOBS_URL, data], [ROLE_URL, detail('US')], [ASHBY_JOBS_URL, data]])
  const jobs = await run(transport)
  assert.equal(jobs.length, 0)
  assert.match(jobs.nativeCollectionEvidence.heldNativeRecords[0].reason, /country or workplace/i)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

test('Poshmark stops at a native HTTP access denial', async () => {
  const transport = replay([[CAREERS_URL, LANDING], [ASHBY_JOBS_URL, 'Access denied', 403]])
  await assert.rejects(run(transport), error => error.status === 403 && error.abortRetries === true)
  assert.deepEqual(transport.urls, [CAREERS_URL, ASHBY_JOBS_URL])
})
