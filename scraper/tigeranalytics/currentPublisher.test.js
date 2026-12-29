import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CAREER_PAGE_URL, COMPANY_CONFIG_URL, INDIA_LISTING_URL, PORTAL_ENTRY, PORTAL_URL, ROLE_DATA_URL,
  readCurrentPublisher, readIndiaListingPage, runCurrentTigerAnalytics } from './currentPublisher.js'

const title = '<title>Current Job Openings at Tiger Analytics | Careers in Data &amp; AI</title>'
const job = { title: 'Analytics Engineer', slug: 'analytics-engineer-chennai-2026120811234871' }
const closed = { title: 'Platform Engineer', slug: 'platform-engineer-chennai-2026120811234872' }
const link = slug => PORTAL_ENTRY + '#!/job-view/' + slug
const row = (title, href, country = 'India') => `<div class="row all-jobs-list-wrap">
  <div class="jobs-title">${title}</div><div class="jobs-location">${country}</div><a href="${href}">Apply now</a></div>`
const rows = row(job.title, link(job.slug)) + row(closed.title, link(closed.slug))
  + row('Test placement', PORTAL_ENTRY + '#!/job-view/https://outside.example/x')
const pages = `<div id="career_in_pagination" class="career_pagination"><span class="career_pagination_sec">01 of 01</span></div>`
const listing = rows + pages
const publisher = `<html><head>${title}<link rel="canonical" href="${CAREER_PAGE_URL}"></head><body>
  <h1>About Tiger Analytics</h1><div id="india">${rows}</div>
  <script id="custom-js-js-extra">var tigerAjax = {"ajax_url":"${INDIA_LISTING_URL}"};</script>
  <script>function fetchTigerIndiaJobs(page = 1, searchVal = '') {
    $.ajax({url: tigerAjax.ajax_url, type: 'POST', data: {action: 'get_tiger_india_jobs', page: page, title: searchVal},
      success: function(response) { $('#india .results').html(response); }})
  }</script></body></html>`
const program = PORTAL_URL + 'main.abcdef.js'
const app = `<html><head>${title}<base href="/tigeranalytics/"></head>
  <body><script src="main.abcdef.js" type="module"></script></body></html>`
const bundle = `const Qs={COMPANYID:"MTYyMDE=",COMPANYURL:"eA==",DOMAIN:"careers.tigeranalytics.com",
  APIENDPOINT:"https://public.zwayam.com/",APIENDPOINTNEW:"https://public.zwayam.com/"};`
  .replace(/\s+APIENDPOINT:/, 'APIENDPOINT:') + `
  function protocol() {
    const apis={getCompanyConfigurationDetails:"data-service/v2/company/",getJobData:"jobs-service/v1/jobs/careersite"};
    const route={path:"jobview/:jobUrl"};
    o.replace("#!/job-view","jobview");
    return this.http.post(r,t,{headers:s});
  }`
const config = { responseCode: 200, reponseObject: { company: { id: 16201, companyName: 'Tiger Analytics',
  domainName: 'careers.tigeranalytics.com', careerSiteUrl: 'careers.tigeranalytics.com' } } }
const role = { id: 7346, jobCode: 127, jobTitle: job.title, jobUrl: job.slug, companyId: 16201,
  status: 1, jobVisibiltyLevel: 'N', privateJobShare: 'N', careerSiteUrl: 'careers.tigeranalytics.com',
  location: 'Chennai, Tamil Nadu, India', createdDate: 1796661045000, endtDate: null, lastAppliedOnDate: 1798468351000,
  minYrsOfExperience: '3', maxYrsOfExperience: '6',
  longDescription: '<p>Build reliable analytics tools, review production changes, and work with business partners to evaluate reporting requirements.</p>' }

const response = (url, data, status = 200, type = 'text/html', headers = {}) => {
  const result = new Response(typeof data === 'string' ? data : JSON.stringify(data), {
    status, headers: { 'content-type': type, ...headers },
  })
  Object.defineProperty(result, 'url', { value: url })
  return result
}

const route = (requests, { nativeRole = role, deniedConfiguration = false } = {}) => (url, options) => {
  assert.equal(options.credentials, 'omit')
  assert.equal(options.redirect, 'manual')
  requests.push({ url, method: options.method, body: options.body })
  if (url === CAREER_PAGE_URL) return response(url, publisher)
  if (url === INDIA_LISTING_URL) {
    assert.equal(options.method, 'POST')
    assert.equal(options.body, 'action=get_tiger_india_jobs&page=1&title=')
    return response(url, listing)
  }
  if (url === PORTAL_ENTRY) return response(url, '', 301, 'text/html', { location: PORTAL_URL })
  if (url === PORTAL_URL) return response(url, app)
  if (url === program) return response(url, bundle, 200, 'application/javascript')
  if (url === COMPANY_CONFIG_URL) return deniedConfiguration
    ? response(url, '', 429, 'application/json', { 'retry-after': '30' })
    : response(url, config, 200, 'application/json')
  assert.equal(url, ROLE_DATA_URL)
  const request = JSON.parse(options.body)
  assert.deepEqual(request, { jobUrl: request.jobUrl, externalSource: 'CareerSite', campusUrl: 'empty', companyId: '16201' })
  if (request.jobUrl === closed.slug) return response(url, { message: 'This job is no longer accepting applications.' }, 404, 'application/json')
  assert.equal(request.jobUrl, job.slug)
  return response(url, nativeRole, 200, 'application/json')
}

const acquire = (requests, options) => runCurrentTigerAnalytics({
  maxPages: 2, maxJobs: null, detailIntervalMs: 0, fetchImpl: route(requests, options),
})

test('Tiger Analytics reads its declared India cards and only matching public native details', async () => {
  const requests = []
  const jobs = await acquire(requests)
  assert.deepEqual(requests.map(request => request.url), [CAREER_PAGE_URL, INDIA_LISTING_URL, PORTAL_ENTRY,
    PORTAL_URL, program, COMPANY_CONFIG_URL, ROLE_DATA_URL, ROLE_DATA_URL])
  assert.equal(jobs.length, 1)
  assert.deepEqual([jobs[0].title, jobs[0].nativeJobId, jobs[0].country, jobs[0].location],
    [job.title, '7346', 'India', 'Chennai, Tamil Nadu, India'])
  assert.equal(jobs[0].postingDate, '2026-12-07T16:30:45.000Z')
  assert.equal(jobs[0].closingDate, null)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.match(jobs[0].sourceDescription, /Build reliable analytics tools/)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.match(evidence.reason, /1 native roles were closed/)
})

test('Tiger Analytics rejects changed site authority and ambiguous page controls', () => {
  assert.throws(() => readCurrentPublisher(publisher.replace('get_tiger_india_jobs', 'submit_application')), /listing read changed/)
  assert.throws(() => readCurrentPublisher(publisher.replace('>About Tiger Analytics<', '>Other Employer<')), /publisher/)
  assert.throws(() => readIndiaListingPage(listing.replace('01 of 01', '01 of 02'), 1), /pagination/)
  assert.throws(() => readIndiaListingPage(listing, 2), /pagination/)
  assert.deepEqual(readIndiaListingPage(listing, 1).cards, [job, closed, null])
})

test('Tiger Analytics preserves listing evidence while stopping native reads after an actual denial', async () => {
  const requests = []
  const jobs = await acquire(requests, { deniedConfiguration: true })
  assert.equal(requests.at(-1).url, COMPANY_CONFIG_URL)
  assert(requests.every(request => request.url !== ROLE_DATA_URL))
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.match(readInventoryEvidence(jobs).reason, /HTTP 429/)
  assert.match(readInventoryEvidence(jobs).reason, /2 roles have incomplete native details/)
})

test('Tiger Analytics holds native content when the detail identity differs from the exact listing', async () => {
  for (const change of [{ jobTitle: 'Different role' }, { careerSiteUrl: 'outside.example' }, { companyId: 16202 }]) {
    const jobs = await acquire([], { nativeRole: { ...role, ...change } })
    assert.equal(jobs.length, 0)
    assert.match(readInventoryEvidence(jobs).reason, /1 roles have incomplete native details/)
  }
})

test('Tiger Analytics accepts an exact tenant and role match when the detail omits its redundant site field', async () => {
  const jobs = await acquire([], { nativeRole: { ...role, careerSiteUrl: null } })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceDetailComplete, true)
})

test('Tiger Analytics qualifies exact Indian city tokens on older current role details', async () => {
  const jobs = await acquire([], { nativeRole: { ...role, location: 'Chennai.Bengaluru/Hyderabad',
    longDescription: '', jobConfigurationData: { 'Job Description': role.longDescription } } })
  assert.equal(jobs.length, 1)
  assert.deepEqual(jobs[0].locations, ['Chennai, India', 'Bangalore, India', 'Hyderabad, India'])
  assert.equal(jobs[0].city, 'Chennai')
  const unknownScope = await acquire([], { nativeRole: { ...role, location: 'Chennai.London' } })
  assert.equal(unknownScope.length, 0)
})
