import assert from 'node:assert/strict'
import test from 'node:test'

import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { readMarquisContinuation, readMarquisRole } from './currentOpenings.js'

const source = 'marquistechnologies'
const home = 'https://www.marquistech.com/'
const board = home + 'job-openings/'
const applicationList = home + 'apply-for-job/'
const assets = home + 'wp-content/plugins/wp-job-openings/assets/js/script.min.js?ver=4.3.3'
const ajax = home + 'wp-admin/admin-ajax.php'
const posted = '2026-10-28T15:09:20+05:30'
const criteria = 'Own the quality of network testing and write regression procedures. Coordinate releases with engineering and document the results.'
const india = { id: '12', slug: 'network-tester', title: 'Network Tester', location: 'Noida(IND)' }
const foreign = { id: '32', slug: 'radio-tester', title: 'Radio Tester', location: 'Poland (Warsaw)' }
const jobUrl = row => home + 'openings/' + row.slug + '/'
const canonical = url => `<link rel="canonical" href="${url}">`

const card = row => `<div class="awsm-job-listing-item awsm-grid-item" id="awsm-grid-item-${row.id}">
  <a class="awsm-job-item" href="${jobUrl(row)}"><h2 class="awsm-job-post-title">${row.title}</h2>
    <div class="awsm-job-specification-job-location">${row.location}</div>
  </a></div>`
const next = page => `<div class="awsm-jobs-pagination"><a href="#" class="awsm-load-more-btn" data-page="${page}">Load more</a></div>`
const clientDeclaration = `<script src="${assets}"></script><script>var awsmJobsPublic = {"ajaxurl":"${ajax}","job_id":"0","is_tax_archive":"","is_search":""};</script>
  <form action="${ajax}" method="POST"><input name="action" type="hidden" value="jobfilter">
    <select name="country"><option value="">All locations</option><option value="noida">Noida</option></select>
  </form>`

function roster(url, { pager = '', rows = [india, foreign], extra = '' } = {}) {
  return `${canonical(url)}<div class="awsm-job-listings" data-listings="2">${rows.map(card).join('')}</div>${pager}${extra}`
}
function detail(row, { nativeLocation = row.location, formId = row.id, visible = criteria } = {}) {
  const schema = {
    '@context': 'https://schema.org', '@type': 'JobPosting', title: row.title, datePosted: posted,
    hiringOrganization: { name: 'Marquistech Pvt. Ltd.', sameAs: 'https://www.marquistech.com' },
    jobLocation: { '@type': 'Place', address: nativeLocation }, employmentType: 'FULL_TIME', description: '<p>' + criteria + '</p>',
  }
  return `<!doctype html><html><head>${canonical(jobUrl(row))}
    <script type="application/ld+json">${JSON.stringify(schema)}</script>
    </head><body class="postid-${row.id}"><h1>${row.title}</h1>
      <div class="awsm-job-content">
        <a href="${home}job-location/test-office/">${row.location}</a>
        <div class="awsm-job-entry-content">${visible}</div>
      </div><form id="awsm-application-form" method="post"><input type="hidden" name="awsm_job_id" value="${formId}"></form>
    </body></html>`
}
const provider = getScraperCatalog().find(entry => entry.source === source)
const run = fetchImpl => createCatalogScraper(provider).run({ fetchImpl, requestIntervalMs: 0 })
function replay({ listing = {}, script = 'unreviewed widget fixture' } = {}) {
  const history = []
  const pages = new Map([
    [home, `${canonical(home)}<a href="${applicationList}">Apply for Job</a>`],
    [applicationList, roster(applicationList, listing)],
    [board, roster(board, listing)],
    [assets, script],
    [jobUrl(india), detail(india)],
    [jobUrl(foreign), detail(foreign)],
  ])
  return {
    history,
    fetchImpl: async (url, init) => {
      assert.ok(pages.has(url), 'unexpected request ' + url)
      history.push([url, init.method])
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.credentials, 'omit')
      const response = new Response(pages.get(url), {
        headers: { 'content-type': url === assets ? 'text/javascript' : 'text/html' },
      })
      Object.defineProperty(response, 'url', { value: url })
      return response
    },
  }
}

test('Marquis reads a native terminal continuation and validates the advertised next page', () => {
  const terminal = readMarquisContinuation(card(foreign), 1, 2)
  assert.equal(terminal.next, null)
  assert.deepEqual(terminal.cards.map(row => [row.id, row.url]), [[foreign.id, jobUrl(foreign)]])
  const continued = readMarquisContinuation(card(india) + card(foreign) + next(2), 1, 2)
  assert.equal(continued.next, 2)
  assert.throws(() => readMarquisContinuation(card(india) + card(foreign) + next(4), 1, 2), /unexpected continuation/)
  assert.throws(() => readMarquisContinuation(card(india) + '<iframe src="https://other.example/jobs"></iframe>', 1, 2), /unreviewed continuation/)
})

test('Marquis compares native worksite labels and the role application ID before admitting India roles', () => {
  const now = '2026-12-30T02:29:00Z'
  const input = { ...india, url: jobUrl(india) }
  const role = readMarquisRole(detail(india), input, now)
  assert.equal(role.job.country, 'India')
  assert.equal(role.job.postingDate, posted)
  assert.equal(role.job.sourcePostingDateIsExact, true)
  assert.equal(role.job.nativeApplicationURL, jobUrl(india) + '#awsm-application-form')
  assert.equal(readMarquisRole(detail(foreign), { ...foreign, url: jobUrl(foreign) }, now).job, null)
  assert.throws(() => readMarquisRole(detail(india, { nativeLocation: foreign.location }), input, now), /worksites disagree/)
  assert.throws(() => readMarquisRole(detail(india, { formId: foreign.id }), input, now), /application identities disagree/)
  assert.throws(() => readMarquisRole(detail(india, { visible: 'A generic employer overview only' }), input, now), /descriptions disagree/)
})

test('Marquis registered entry reconciles publisher rosters and retains only India postings', async () => {
  const { fetchImpl, history } = replay()
  const jobs = await run(fetchImpl)
  assert.deepEqual(history.map(([url]) => url), [home, applicationList, board, jobUrl(india), jobUrl(foreign), applicationList, board])
  assert.deepEqual(jobs.map(job => job.jobId), [india.slug])
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
  assert.equal(readSourceObservationEvidence(jobs, source).observedVacancyCount, 2)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Marquis requires the reviewed client before sending a public continuation request', async () => {
  const { fetchImpl, history } = replay({ listing: { extra: clientDeclaration, pager: next(1) } })
  await assert.rejects(run(fetchImpl), /unreviewed public pagination client/)
  assert.deepEqual(history.map(([url]) => url), [home, applicationList, board, assets])
})
