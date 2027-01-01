import test from 'node:test'
import assert from 'node:assert/strict'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { BOARD_URL, HOMEPAGE_URL } from './currentBoard.js'
import { createSimpleEnergyScraper } from './script.js'

const company = 'Simple Energy Private Limited'
const companySlug = 'simple-energy-private-limited'
const address = '9th floor, Wing A, No. 2/2, North Gate Phase-2, Venkatala, Yelahanka, Bengaluru, 560064'
const list = `https://api.pyjamahr.com/api/career/jobs/?company_slug=${companySlug}`
const page1 = `${list}&page=1`, page2 = `${list}&page=2`
const boardScript = '/_next/static/chunks/pages/%5Bcompany%5D-aaaa.js'
const apiScript = '/_next/static/chunks/pages/_app-bbbb.js'
const jobScript = '/_next/static/chunks/pages/%5Bcompany%5D/%5BjobId%5D-cccc.js'
const applyScript = '/_next/static/chunks/3923-dddd.js'
const tenant = { name: company, id: 5705, uuid: '4FDD8A6CE4', url: HOMEPAGE_URL, slug: companySlug,
  address: { address_line_1: address } }
const first = { id: 10, slug: 'engineer', title: 'Firmware Engineer', country: 'India',
  location: 'Bengaluru, Karnataka, India', other_locations: [], published_internally: false }
const second = { ...first, id: 11, slug: 'field-engineer', title: 'Field Engineer',
  location: 'Chennai, Tamil Nadu, India', other_locations: ['Pune District, Maharashtra, India', 'Odisha, India'] }
const created_at = '2026-12-29T11:28:53.327191+05:30'
const valid_through = '2027-02-27T11:28:53.327191+05:30'
const description = '<p>Maintain and test firmware for fleet diagnostics.</p><p>Document validation results.</p>'
const jobURL = row => `${BOARD_URL}/${row.slug}`
const applicationURL = row => `${jobURL(row)}/apply`

const script = src => `<script src="${src}"></script>`
const canonical = url => `<link rel="canonical" href="${url}">`

function next(page, row, fields = {}) {
  const query = { company: companySlug, ...(row ? { jobId: row.slug } : {}) }
  const data = { page, query, props: { pageProps: { companyDetails: tenant, companySlug, ...fields } } }
  return `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`
}

function details(row) {
  return { id: row.id, uuid: `A0000000${row.id}`, title: row.title, email_domain: 'simpleenergy.in',
    description, country: row.country, location: row.location, other_locations: row.other_locations,
    published_internally: false, created_at, valid_through }
}

function role(row) {
  const posting = { '@type': 'JobPosting', identifier: { value: row.id }, title: row.title,
    hiringOrganization: { name: company, sameAs: HOMEPAGE_URL }, description, datePosted: created_at,
    validThrough: valid_through, jobLocation: { address: { addressCountry: 'India', addressLocality: row.location } } }
  const legacy = `/careers?company=${encodeURIComponent(company)}&amp;job_id=${row.id}&amp;company_uuid=undefined&amp;apply_now=true`
  return canonical(jobURL(row)) + next('/[company]/[jobId]', row, { jobDetails: details(row) }) +
    script(jobScript) + script(applyScript) + `<script type="application/ld+json">${JSON.stringify(posting)}</script>` +
    `<a href="${legacy}">Apply</a>`
}

function application(row, id = row.id) {
  return next('/[company]/[jobId]/apply', row, { jobDetails: { ...details(row), id },
    applicationFormFields: [{ name: 'name' }], jobApplicationFormFields: [] }) +
    '<form><input type="text" name="name"></form>'
}

function transport({ nextPage = page2, wrongClosingApplication = false } = {}) {
  const calls = [], responses = new Map([
    [HOMEPAGE_URL, `<title>Simple Energy</title>${canonical(HOMEPAGE_URL)}<footer>${address} CIN U29309KA2019PTC127859</footer>`],
    [BOARD_URL, canonical(BOARD_URL) + next('/[company]') + script(boardScript) + script(apiScript)],
    [new URL(boardScript, BOARD_URL).href, 'e.append("company_slug",o);e.append("page",k);x.get("/api/career/jobs/?".concat(e))'],
    [new URL(apiScript, BOARD_URL).href, 'create({baseURL:"https://api.pyjamahr.com"})'],
    [new URL(jobScript, BOARD_URL).href, 'card({isNewJobDetailsPage:!0})'],
    [new URL(applyScript, BOARD_URL).href, 'S=e.isNewJobDetailsPage,t.pathname.replace(/\\/$/,""),"/apply/",href:ge,'],
    [page1, JSON.stringify({ count: 2, previous: null, next: nextPage, results: [first] })],
    [page2, JSON.stringify({ count: 2, previous: list, next: null, results: [second] })],
    [jobURL(first), role(first)], [jobURL(second), role(second)],
    [applicationURL(first), application(first)], [applicationURL(second), application(second)],
  ])
  const now = '2026-12-30T10:00:00Z'
  const fetchPage = async (url, request) => {
    assert.equal(request.method, 'GET')
    const closingForm = url === applicationURL(second) && calls.includes(url)
    calls.push(url)
    assert.ok(responses.has(url), `Unexpected public read ${url}`)
    const type = url.startsWith(list) ? 'application/json' : url.endsWith('.js') ? 'application/javascript' : 'text/html'
    return { url, status: 200, headers: { 'content-type': type },
      body: closingForm && wrongClosingApplication ? application(second, first.id) : responses.get(url) }
  }
  return { calls, options: { fetchPage, now } }
}

test('collects both public pages and qualifies each native role-specific application form', async () => {
  const { calls, options } = transport()
  const jobs = await createSimpleEnergyScraper().run(options)

  assert.deepEqual(jobs.map(job => job.jobId), ['10', '11'])
  assert.equal(jobs[0].city, 'Bengaluru')
  assert.equal(jobs[1].city, null)
  assert.deepEqual(jobs[1].locations, [second.location, ...second.other_locations])
  assert.equal(jobs[0].postingDate, created_at)
  assert.match(jobs[1].jobDescription, /Document validation results/)
  assert.deepEqual(jobs.map(job => job.applyUrl), [applicationURL(first), applicationURL(second)])
  assert.equal(calls.filter(url => url === page2).length, 2)
  assert.equal(calls.filter(url => url === applicationURL(second)).length, 2)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('holds a role when the closing application form returns a different job ID', async () => {
  const { options } = transport({ wrongClosingApplication: true })
  const jobs = await createSimpleEnergyScraper().run(options)

  assert.deepEqual(jobs.map(job => job.jobId), ['10'])
  assert.deepEqual(jobs.nativeCollectionEvidence.holds.map(hold => hold.id), [11])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('rejects a next page for a different tenant before fetching it', async () => {
  const nextPage = page2.replace(companySlug, 'another-employer')
  const { calls, options } = transport({ nextPage })

  await assert.rejects(createSimpleEnergyScraper().run(options), /unqualified next page/)
  assert.equal(calls.includes(nextPage), false)
  assert.equal(calls.includes(jobURL(first)), false)
})
