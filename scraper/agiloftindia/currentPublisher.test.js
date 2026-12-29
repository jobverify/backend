import assert from 'node:assert/strict'
import test from 'node:test'
import { buildScrapers } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { CURRENT_CAREERS_URL, GERMAN_CAREERS_URL, LEVER_API_URL, LEVER_BOARD_URL } from './native.js'

const readFeed = `<script>const API_URL = '${LEVER_API_URL}'; fetch(API_URL).then(response => response.hostedUrl);</script>`
const english = `<title>Agiloft Careers</title><h1>Level up with us</h1><a href="${GERMAN_CAREERS_URL}">Deutsch</a>${readFeed}`
const german = `<title>Agiloft Careers</title><link rel="canonical" href="${GERMAN_CAREERS_URL}">
  <h2>Warum Agiloft?</h2><a href="${CURRENT_CAREERS_URL}">English</a>${readFeed}`
const logo = '<a class="main-header-logo"><img alt="Agiloft"></a>'
const emptyBoard = logo + '<p>No current openings</p>'
const jobId = '9967cb15-fcda-4c86-8c3c-062b1f037711'
const roleUrl = `${LEVER_BOARD_URL}/${jobId}`
const paths = [CURRENT_CAREERS_URL, GERMAN_CAREERS_URL, LEVER_BOARD_URL, LEVER_API_URL,
  LEVER_API_URL, LEVER_BOARD_URL, CURRENT_CAREERS_URL, GERMAN_CAREERS_URL]

function response(url, body) {
  const page = new Response(body, { headers: { 'content-type': url === LEVER_API_URL ? 'application/json' : 'text/html' } })
  Object.defineProperty(page, 'url', { value: url })
  return page
}

async function registered(variants = {}, calls = []) {
  const pages = { [CURRENT_CAREERS_URL]: english, [GERMAN_CAREERS_URL]: german, [LEVER_BOARD_URL]: emptyBoard,
    [LEVER_API_URL]: '[]', ...variants }
  const entry = buildScrapers().find(row => row.name === 'agiloftindia')
  return entry.run({ async fetchImpl(url, init) {
    calls.push(url)
    assert.deepEqual([init.method, init.redirect, init.credentials], ['GET', 'manual', 'omit'])
    assert(Object.hasOwn(pages, url))
    return response(url, pages[url])
  } })
}

test('registered Agiloft reconciles an exact same-feed locale and keeps the configured zero scoped', async () => {
  const calls = []
  const jobs = await registered({}, calls)
  assert.deepEqual(calls, paths)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 0)
  assert.equal(jobs.nativeCollectionEvidence.reconciledLocale, GERMAN_CAREERS_URL)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('registered Agiloft holds a locale that declares a different recruiting account', async () => {
  const calls = []
  const jobs = await registered({ [GERMAN_CAREERS_URL]: german.replaceAll('/agiloft?mode=json', '/different?mode=json') }, calls)
  assert.deepEqual(calls, paths)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(jobs.nativeCollectionEvidence.reconciledLocale, null)
})

test('registered Agiloft stops on an active HTTP 200 role access interstitial', async () => {
  const calls = []
  const job = { id: jobId, title: 'Data Engineer', text: 'Data Engineer', country: 'US',
    categories: { location: 'United States', allLocations: ['United States'] }, hostedUrl: roleUrl, applyUrl: roleUrl + '/apply' }
  await assert.rejects(registered({ [LEVER_BOARD_URL]: `${logo}<a href="${roleUrl}">Data Engineer</a>`,
    [LEVER_API_URL]: JSON.stringify([job]), [roleUrl]: '<title>Access denied</title>' }, calls),
  error => error.failureKind === 'blocked_or_access_denied' && error.httpStatus === 200 && error.responseUrl === roleUrl)
  assert.deepEqual(calls, paths.slice(0, 4).concat(roleUrl))
})
