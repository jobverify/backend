import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const loadVestasModule = async () => {
  try {
    return await import('../../scraper/vestas/script.js')
  } catch {
    assert.fail('Expected Vestas scraper module at ../../scraper/vestas/script.js')
  }
}

const fixturesDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'fixtures',
  'vestas',
)

const readFixture = (name) => readFileSync(path.join(fixturesDir, name), 'utf8')

test('Vestas scraper stays on official India SuccessFactors pages and excludes non-India rows', async () => {
  const {
    buildIndiaSearchUrl,
    createVestasScraper,
    extractJobDetail,
    extractSearchResults,
  } = await loadVestasModule()
  const listingHtml = readFixture('india-search.html')
  const detailHtml = readFixture('job-detail-1396320733.html')

  assert.equal(
    buildIndiaSearchUrl(),
    'https://careers.vestas.com/search/?q=&locationsearch=India',
  )

  const listings = extractSearchResults(listingHtml)
  assert.deepEqual(listings, [{
    title: 'Industrial Cybersecurity Expert',
    location: 'Chennai, TN, IN, 600 117',
    city: 'Chennai',
    jobId: '1396320733',
    requisitionId: '1396320733',
    sourceUrl: 'https://careers.vestas.com/job/Chennai-Industrial-Cybersecurity-Expert-TN-600-117/1396320733/',
    postingDate: '2026-06-01',
  }])

  assert.deepEqual(extractJobDetail(detailHtml, listings[0]), {
    title: 'Industrial Cybersecurity Expert',
    location: 'Chennai, TN, IN, 600 117',
    city: 'Chennai',
    jobId: '1396320733',
    requisitionId: '75913',
    employmentType: 'Full-Time',
    experienceRequired: 'Specialist',
    jobDescription: 'Help secure Vestas industrial systems. Qualifications - Cybersecurity experience - SCADA knowledge',
    requiredSkills: ['Cybersecurity experience', 'SCADA knowledge'],
    postingDate: '2026-06-01',
    applyUrl: 'https://careers.vestas.com/talentcommunity/apply/1396320733/?locale=en_US',
    sourceUrl: 'https://careers.vestas.com/job/Chennai-Industrial-Cybersecurity-Expert-TN-600-117/1396320733/',
  })

  const requestedUrls = []
  const jobs = await createVestasScraper().run({
    maxPages: 1,
    fetchText: async (url) => {
      requestedUrls.push(url)
      if (url === buildIndiaSearchUrl()) return listingHtml
      if (url === listings[0].sourceUrl) return detailHtml
      throw new Error(`Unexpected Vestas URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [buildIndiaSearchUrl(), listings[0].sourceUrl])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].company, 'Vestas')
  assert.equal(jobs[0].source, 'vestas')
  assert.equal(jobs[0].requisitionId, '75913')
  assert.equal(jobs[0].applyUrl, 'https://careers.vestas.com/talentcommunity/apply/1396320733/?locale=en_US')
})

test('the current Vestas default verifies the provider-session contract using only public GETs', async () => {
  const { buildIndiaSearchUrl, run } = await loadVestasModule()
  const home = 'https://careers.vestas.com/'
  const category = `${home}viewalljobs/?locale=en_US`
  const india = buildIndiaSearchUrl()
  const manager = `${home}platform/js/j2w/min/j2w.searchManager.min.js?h=c15e5bcb`
  const renderer = `${home}platform/js/j2w/min/j2w.searchResultsUnify.min.js?h=c15e5bcb`
  const pages = new Map([
    [category, ['<html><title>View all jobs - Jobs at Vestas</title><body><h1>Search by Category</h1>'
      + `<a href="${home}">Vestas Careers</a><span class="paginationLabel">Results 1 – 50 of 146</span></body></html>`, 'text/html']],
    [home, ['<html><title>Jobs at Vestas</title><body><form action="/search/" method="GET">'
      + '<input name="q" type="text"><input name="locationsearch" type="text"></form></body></html>', 'text/html']],
    [india, [`<html><title>India - Vestas Jobs</title><body><div id="jobSearch_fixture"></div>
      <script>var resultStyles={companyId:'vestas',currentLocale:'en_GB'};$.ajaxSetup({beforeSend:function(req){req.setRequestHeader('X-CSRF-Token',CSRFToken);}});</script>
      <script src="${manager}"></script><script src="${renderer}"></script></body></html>`, 'text/html']],
    [manager, ["j2w.SearchManager=(function(){ $.ajax({type:'POST',url:'/services/recruiting/v1/jobs',headers:publicPageHeaders}); })();", 'application/javascript']],
    [renderer, ["j2w.SearchResultsUnify=(function(){const route='/job/';const locale=resultStyles.currentLocale;})();", 'application/javascript']],
  ])
  const calls = []
  const jobs = await run({
    async fetchImpl(url, init) {
      calls.push(url)
      assert.deepEqual([init.method, init.redirect, init.credentials, init.body], ['GET', 'manual', 'omit', undefined])
      assert(pages.has(url))
      const [body, contentType] = pages.get(url)
      return Object.defineProperty(new Response(body, { headers: { 'content-type': contentType } }), 'url', { value: url })
    },
  })
  assert.deepEqual(calls, [category, home, india, manager, renderer])
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.categoryRange, 'Results 1 – 50 of 146')
  assert.equal(jobs.nativeCollectionEvidence.nativeSearch.sessionGate, true)
  assert.equal(jobs.nativeCollectionEvidence.nativeSearch.queryAttempted, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})
