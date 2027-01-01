import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { HOME, BOARD } from './parser.js'
import { INDIA_SEARCH } from './indiaSearch.js'
import { run } from './script.js'

const detailsBase = BOARD + 'jobs/job/Engineer/'
const page2 = BOARD + 'jobs/search/-1/2'
const anonymousSession = 'ci_session=public-search-test'
const description = '<p>Design building infrastructure and review project drawings with the local engineering team.</p>'
  + '<p>Work with civil engineers and support technical reviews through project delivery.</p>'

const form = country => '<form id="search" method="post" action="' + INDIA_SEARCH + '">'
  + '<select name="country"><option value="-1"' + (country === 'all' ? ' selected' : '') + '>All countries</option>'
  + '<option value="102"' + (country === 'India' ? ' selected' : '') + '>India</option></select>'
  + '<select name="category"><option value="-1">All categories</option></select>'
  + '<input type="hidden" name="location_geo" value=""></form>'

const card = id => '<a class="in-app" itemprop="url" href="' + detailsBase + id + '"><div class="job-list-details">'
  + '<span class="job-list-title">Engineer ' + id + '</span><div itemprop="jobLocation"><span itemprop="address">Pune, India</span></div>'
  + '<span itemprop="employmentType">Permanent</span></div></a>'

function listing(page, country = 'India') {
  const ids = page === 1 ? Array.from({ length: 10 }, (_, i) => 101 + i) : [111]
  return '<h1>Jobs and careers with Buro Happold</h1>' + form(country) + ids.map(card).join('')
    + '<div class="pagination" role="navigation"><strong>' + page + '</strong>'
    + (page === 1 ? '<a href="' + page2 + '">Next results page</a><a href="' + page2 + '">Last</a>' : '') + '</div>'
}

function detail(id, watchlistID = id, applyID = id) {
  const model = {
    '@type': 'JobPosting', title: 'Engineer ' + id, description, datePosted: '2026-12-28',
    hiringOrganization: { name: 'Buro Happold Limited' },
    jobLocation: { address: { addressLocality: 'Pune', addressCountry: 'IN' } },
  }
  return '<h1>Engineer ' + id + '</h1><div id="job_main"><div class="feature-text">' + description + '</div></div>'
    + '<ul><li><strong class="label">Job Reference</strong> burohappold/TP/12/' + (id === '101' ? '99' : id) + '</li>'
    + '<li><strong class="label">Location</strong> Pune, India</li><li><strong class="label">Closing Date</strong> No expiry date</li></ul>'
    + '<a href="https://careershub.burohappold.com/members/?j=' + applyID + '&amp;lang=en">Apply</a>'
    + '<a href="https://careershub.burohappold.com/members/?w=' + watchlistID + '">Add to watchlist</a>'
    + '<script type="application/ld+json">' + JSON.stringify(model) + '</script>'
}

const reply = (url, html, session) => {
  const headers = { 'content-type': 'text/html' }
  if (session) headers['set-cookie'] = anonymousSession + '; Path=/; Secure'
  const response = new Response(html, { headers })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

function fixture({ wrongWatchlist = false, wrongApplication = false, closingCountry = 'India' } = {}) {
  const calls = []
  let searches = 0
  return {
    calls,
    fetchImpl: async (url, options) => {
      const cookie = options.headers.get('cookie')
      calls.push([url, options.method, options.cache])
      if (url === HOME) {
        assert.equal(cookie, null)
        return reply(url, '<a href="' + BOARD + '">Jobs</a>')
      }
      if (url === BOARD) {
        assert.equal(cookie, null)
        return reply(url, form('all'), true)
      }
      if (url === INDIA_SEARCH) {
        assert.equal(options.method, 'POST')
        assert.equal(cookie, anonymousSession)
        assert.deepEqual(Object.fromEntries(options.body), { keywords: '', country: '102', location_geo: '', location: '', category: '-1' })
        searches += 1
        return reply(url, listing(1))
      }
      if (url === page2) {
        assert.equal(options.method, 'GET')
        assert.equal(cookie, anonymousSession)
        return reply(url, listing(2, searches > 1 ? closingCountry : 'India'))
      }
      assert.ok(url.startsWith(detailsBase), url)
      assert.equal(options.method, 'GET')
      assert.equal(cookie, null)
      const id = url.split('/').at(-1)
      return reply(url, detail(id, wrongWatchlist && id === '101' ? '102' : id, wrongApplication && id === '101' ? '102' : id))
    },
  }
}

test('Buro Happold verifies the session-backed India pages and their public posting identities', async () => {
  const source = fixture()
  const jobs = await run(source)
  assert.equal(jobs.length, 11)
  assert.ok(jobs.every(job => job.sourceListingComplete && job.sourceDetailComplete && job.country === 'India'))
  const [job] = jobs
  assert.equal(job.jobId, '101')
  assert.equal(job.nativeFacts.nativeJobReference, 'burohappold/TP/12/99')
  assert.equal(job.nativeFacts.nativeJobReferenceMatchesPublicID, false)
  assert.equal(job.requisitionId, null)
  assert.deepEqual(source.calls.filter(([url]) => url === INDIA_SEARCH || url === page2), [
    [INDIA_SEARCH, 'POST', undefined], [page2, 'GET', undefined],
    [INDIA_SEARCH, 'POST', 'no-store'], [page2, 'GET', 'no-store'],
  ])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.indiaFacetCount, 11)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.ok(job.nativeCollectionEvidence.retainedResponses.every(response => !Object.hasOwn(response.headers, 'set-cookie')))
})

test('Buro Happold holds a conflicting reference when either action identifies a different job', async () => {
  for (const mutation of [{ wrongWatchlist: true }, { wrongApplication: true }]) {
    const jobs = await run(fixture(mutation))
    assert.equal(jobs.length, 10)
    assert.ok(jobs.every(job => job.jobId !== '101' && job.sourceListingComplete === false))
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
    assert.equal(jobs[0].nativeCollectionEvidence.failures[0].stage, 'native-detail')
  }
})

test('Buro Happold keeps verified details if the closing pages lose the India filter', async () => {
  const jobs = await run(fixture({ closingCountry: 'all' }))
  assert.equal(jobs.length, 11)
  assert.ok(jobs.every(job => job.sourceDetailComplete && job.sourceListingComplete === false))
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(jobs[0].nativeCollectionEvidence.closingInventoryMatches, false)
})
