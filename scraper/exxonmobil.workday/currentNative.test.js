import assert from 'node:assert/strict'
import test from 'node:test'
import { buildScrapers } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { BOARD_URL, CAREERS_URL, INDIA_SEARCH_URL } from './currentNative.js'

const now = () => '2026-12-29T12:00:00.000Z'
const tenant = '<script>window.rmk = {"ssoCompanyId": "exxonmobilP"}</script>'
const rolePath = '/ExxonMobil/job/Bengaluru-Data-Architect-KA/1335515000/'
const ownUrl = new URL(rolePath, BOARD_URL).href
const careers = `<title>Career opportunities | ExxonMobil</title><a href="${BOARD_URL}">Job openings</a>`
const board = `<title>Careers at ExxonMobil</title>${tenant}<form action="/search/" method="get">
  <input name="createNewAlert" type="hidden" value="false"><input name="q" type="text"><input name="locationsearch" type="text"></form>`

const headers = [
  ['hdrTitle', 'Job title'], ['hdrLocation', 'Location'], ['hdrDepartment', 'Career fields'],
  ['hdrShifttype', 'Job type'], ['hdrDate', 'Post date'],
]
const inventory = `${tenant}<span class="paginationLabel">Results 1 - 1 of 1</span><table id="searchresults"><thead><tr>
  ${headers.map(([id, text]) => `<th id="${id}">${text}</th>`).join('')}</tr></thead><tbody>
  <tr class="data-row"><td headers="hdrTitle"><a class="jobTitle-link" href="${rolePath}">Data Architect</a></td>
  <td class="colLocation" headers="hdrLocation"><span class="jobLocation">Bengaluru, KA, IN</span></td>
  <td class="colDepartment" headers="hdrDepartment"><span class="jobDepartment">Information technology</span></td>
  <td headers="hdrShifttype">Experienced professional</td><td headers="hdrDate">Dec 8, 2026</td></tr></tbody></table>`

const posting = `${tenant}<link rel="canonical" href="${ownUrl}">
  <div itemscope itemtype="https://schema.org/JobPosting">
    <h1 itemprop="title">Data Architect</h1><meta itemprop="hiringOrganization" content="ExxonMobil">
    <meta itemprop="datePosted" content="Tue Dec 08 08:00:00 UTC 2026">
    <meta itemprop="industry" content="Information Technology">
    <div><span class="joblayouttoken-label">Company Name:</span>
      <span data-careersite-propertyid="customfield1">ExxonMobil</span></div>
    <div><span class="joblayouttoken-label">Location:</span><div data-careersite-propertyid="location"
      itemprop="jobLocation" itemscope itemtype="https://schema.org/Place">
      <div itemprop="address" itemscope itemtype="https://schema.org/PostalAddress">
        <meta itemprop="addressLocality" content="Bengaluru"><meta itemprop="addressRegion" content="KA">
        <meta itemprop="addressCountry" content="IN"><span class="jobGeoLocation">Bengaluru, KA, IN</span></div></div></div>
    <div itemprop="description" data-careersite-propertyid="description">
      <p>Responsibilities include designing shared data models for engineering and reviewing integrations used across multiple product teams.</p>
      <p>Applicants should have experience designing reliable data pipelines and collaborating with teams that work on long-term software maintenance.</p>
    </div>
    <a href="/talentcommunity/apply/1335515000/" class="dialogApplyBtn">Apply</a>
  </div>`

const pages = new Map([[CAREERS_URL, careers], [BOARD_URL, board], [INDIA_SEARCH_URL, inventory], [ownUrl, posting]])
const scraper = () => buildScrapers().find(item => item.name === 'exxonmobil')
const response = (url, body, status = 200) => {
  const value = new Response(body, { status, headers: { 'content-type': 'text/html' } })
  Object.defineProperty(value, 'url', { value: url })
  return value
}

test('registered ExxonMobil joins India search, native posting, and repeated search without opening applications', async () => {
  const calls = []
  const jobs = await scraper().run({ now, async fetchImpl(url, init) {
    calls.push(url)
    assert.deepEqual([init.method, init.redirect, init.credentials], ['GET', 'manual', 'omit'])
    assert(pages.has(url))
    return response(url, pages.get(url))
  } })
  assert.deepEqual(calls, [CAREERS_URL, BOARD_URL, INDIA_SEARCH_URL, ownUrl, INDIA_SEARCH_URL, CAREERS_URL, BOARD_URL])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].company, 'ExxonMobil')
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].sourceNativeIndustry, 'Information Technology')
  assert.equal(jobs[0].sourceNativeCareerField, 'Information technology')
  assert.equal(jobs[0].postingDate, '2026-12-08T08:00:00.000Z')
  assert.equal(jobs.nativeCollectionEvidence.qualifiedIndiaCount, 1)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('registered ExxonMobil refuses a pagination link that changes the declared location search', async () => {
  const calls = []
  await assert.rejects(scraper().run({ now, async fetchImpl(url) {
    calls.push(url)
    if (url !== INDIA_SEARCH_URL) return response(url, pages.get(url))
    return response(url, inventory.replace('1 of 1', '1 of 2')
      + '<a href="/search/?q=&amp;locationsearch=Canada&amp;startrow=1">Next</a>')
  } }), /changed selected native query parameter/)
  assert.deepEqual(calls, [CAREERS_URL, BOARD_URL, INDIA_SEARCH_URL])
})

test('registered ExxonMobil preserves a native detail denial and makes no further reads', async () => {
  const calls = []
  await assert.rejects(scraper().run({ now, async fetchImpl(url) {
    calls.push(url)
    return url === ownUrl ? response(url, null, 429) : response(url, pages.get(url))
  } }), error => error.httpStatus === 429 && error.failureKind === 'blocked_or_access_denied'
    && error.nativeCollectionEvidence.originalResponses.at(-1).status === 429)
  assert.deepEqual(calls, [CAREERS_URL, BOARD_URL, INDIA_SEARCH_URL, ownUrl])
})

test('registered ExxonMobil retries one pre-response timeout at the same declared URL', async () => {
  const calls = []
  const jobs = await scraper().run({ now, async fetchImpl(url) {
    calls.push(url)
    if (calls.length === 1) throw new DOMException('Pre-response request deadline', 'TimeoutError')
    return response(url, pages.get(url))
  } })
  assert.deepEqual(calls.slice(0, 3), [CAREERS_URL, CAREERS_URL, BOARD_URL])
  assert.equal(jobs.length, 1)
  assert.equal(jobs.nativeCollectionEvidence.retriedPreResponseTimeout, true)
  assert.equal(jobs.nativeCollectionEvidence.originalResponses[0].status, null)
})

test('registered ExxonMobil matches roles by identity after publisher ordering changes', async () => {
  const row = /<tr class="data-row">[\s\S]*?<\/tr>/.exec(inventory)[0]
  const extra = row.replaceAll('1335515000', '1335515011').replaceAll('Data Architect', 'Data Engineer')
  const opening = inventory.replace('1 - 1 of 1', '1 - 2 of 2').replace(row, row + extra)
  const closing = opening.replace(row + extra, extra + row)
  let searchReads = 0
  const jobs = await scraper().run({ now, maxDetails: 1, async fetchImpl(url) {
    if (url === INDIA_SEARCH_URL) return response(url, ++searchReads === 1 ? opening : closing)
    assert(pages.has(url))
    return response(url, pages.get(url))
  } })
  assert.equal(jobs[0].jobId, '1335515000')
  assert.equal(jobs.nativeCollectionEvidence.reconciledSearchRecordCount, 2)
  assert.equal(jobs.nativeCollectionEvidence.uninspectedDetailCount, 1)
})
