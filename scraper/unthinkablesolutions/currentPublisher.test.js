import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CURRENT_CAREERS_URL, HOMEPAGE_URL, JOBS_URL, runCurrentPublisher } from './currentPublisher.js'

const homepage = `<html><head><link rel="canonical" href="${HOMEPAGE_URL}"></head>
  <body><script type="application/ld+json">{"@type":"Organization","name":"Unthinkable Solutions","url":"${HOMEPAGE_URL}"}</script>
  <a href="/careers">Careers</a></body></html>`
const site = new URL('/assets/site.js?v=1234', HOMEPAGE_URL).href
const careers = `<html><head><title>Careers at Unthinkable | Unthinkable</title>
  <link rel="canonical" href="${CURRENT_CAREERS_URL}">
  </head><body data-page="careers"><a href="/">Home</a>
  <section hidden><ul data-jobs></ul></section><script src="assets/site.js?v=1234"></script></body></html>`
const javascript = `
  const jobsList = document.querySelector("[data-jobs]");
  if (jobsList) fetch("/api/jobs");
  a.href = \`/careers/\${encodeURIComponent(j.id)}\`;
  fetch(\`/api/jobs?id=\${encodeURIComponent(id)}\`);
  ({ hiringOrganization: { "@type": "Organization", name: "Unthinkable Solutions", sameAs: location.origin } });
`
const complete = { id: '1234567890abcdef12345678', title: 'Platform Engineer', location: 'Gurgaon', department: 'Engineering', experience: '3-6' }
const pending = { id: '1234567890abcdef12345679', title: 'Associate Engineer', location: 'Gurgaon', department: 'Engineering', experience: '0-2' }
const description = [
  { key: 'role', blocks: [{ t: 'p', parts: [['Develop customer-facing software and improve reliability across production services.']] }] },
  { key: 'do', blocks: [{ t: 'li', parts: [['Review pull requests', 1], [' and maintain observability for core workflows.']] }] },
]
const native = { ...complete, sections: description, posted: '2026-11-30' }
const urlFor = id => JOBS_URL + '?id=' + id

const response = (url, data, media = 'text/html', status = 200, headers = {}) => {
  const result = new Response(typeof data === 'string' ? data : JSON.stringify(data), {
    status, headers: { 'content-type': media, ...headers },
  })
  Object.defineProperty(result, 'url', { value: url })
  return result
}

const mockRoutes = (requests, { activeHome = homepage, activeCareers = careers, publishedJavascript = javascript,
  cards = [complete, pending], role = native, restricted = false } = {}) => async (url, options) => {
  assert.equal(options.method, 'GET')
  assert.equal(options.credentials, 'omit')
  assert.equal(options.redirect, 'manual')
  assert.equal(options.body, undefined)
  requests.push(url)
  if (url === HOMEPAGE_URL) return response(url, activeHome)
  if (url === CURRENT_CAREERS_URL) return response(url, activeCareers)
  if (url === site) return response(url, publishedJavascript, 'text/javascript')
  if (url === JOBS_URL) return response(url, { jobs: cards }, 'application/json')
  if (url === urlFor(complete.id)) return restricted ? response(url, '', 'text/html', 429, { 'retry-after': '45' })
    : response(url, { job: role }, 'application/json')
  assert.equal(url, urlFor(pending.id))
  return response(url, { job: { ...pending, sections: [], posted: '2026-10-09' } }, 'application/json')
}

test('Unthinkable uses the employer-published Locomo reads and returns only roles with complete native details', async () => {
  const requests = []
  const jobs = await runCurrentPublisher({ fetchImpl: mockRoutes(requests) })
  assert.deepEqual(requests, [HOMEPAGE_URL, CURRENT_CAREERS_URL, site, JOBS_URL, urlFor(complete.id), urlFor(pending.id)])
  assert.equal(jobs.length, 1)
  assert.deepEqual([jobs[0].company, jobs[0].country, jobs[0].location], ['Unthinkable Solutions', 'India', 'Gurgaon, India'])
  assert.equal(jobs[0].sourceUrl, CURRENT_CAREERS_URL + '/' + complete.id)
  assert.equal(jobs[0].postingDate, '2026-11-30')
  assert.match(jobs[0].sourceDescription, /Review pull requests and maintain/)
  assert.equal(jobs[0].sourceDetailComplete, true)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.match(evidence.reason, /1 openings held/)
})

test('Unthinkable checks current company, active careers markup, and declared role program before reading vacancies', async () => {
  for (const changed of [
    { activeHome: homepage.replace('Unthinkable Solutions', 'Separate Employer') },
    { activeCareers: careers.replace('<section hidden>', '<template><section hidden>').replace('</section>', '</section></template>') },
    { publishedJavascript: javascript.replace('name: "Unthinkable Solutions"', 'name: "Separate Employer"') },
  ]) {
    const requests = []
    await assert.rejects(runCurrentPublisher({ fetchImpl: mockRoutes(requests, changed) }), /identity|vacancy program|contract/)
    assert(!requests.includes(JOBS_URL))
  }
})

test('Unthinkable keeps ambiguous employer, role or country claims out of the returned inventory', async () => {
  for (const role of [
    { ...native, companyName: 'Separate Employer' },
    { ...native, id: pending.id },
    { ...native, location: 'London, United Kingdom' },
  ]) {
    const jobs = await runCurrentPublisher({ fetchImpl: mockRoutes([], { role }) })
    assert.equal(jobs.length, 0)
    assert.match(readInventoryEvidence(jobs).reason, /2 openings held/)
  }
})

test('Unthinkable stops the role branch when a native detail read is rate limited', async () => {
  const requests = []
  const jobs = await runCurrentPublisher({ fetchImpl: mockRoutes(requests, { restricted: true }) })
  assert.deepEqual(requests, [HOMEPAGE_URL, CURRENT_CAREERS_URL, site, JOBS_URL, urlFor(complete.id)])
  assert.equal(jobs.length, 0)
  assert.match(readInventoryEvidence(jobs).reason, /HTTP 429/)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Unthinkable rejects malformed or duplicate native identifiers before reading any detail', async () => {
  for (const cards of [[complete, complete], [{ ...complete, id: 'https://outside.example/' }]]) {
    const requests = []
    await assert.rejects(runCurrentPublisher({ fetchImpl: mockRoutes(requests, { cards }) }), /listing is malformed or ambiguous/)
    assert.deepEqual(requests, [HOMEPAGE_URL, CURRENT_CAREERS_URL, site, JOBS_URL])
  }
})
