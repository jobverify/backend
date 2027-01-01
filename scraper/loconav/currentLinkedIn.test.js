import assert from 'node:assert/strict'
import test from 'node:test'

import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { LOCONAV_CATALOG, LOCONAV_LINKEDIN_SEARCH as search } from './catalog.js'

const careers = LOCONAV_CATALOG.companyCareerPage
const profile = 'https://www.linkedin.com/company/loconav.com'
const role = 'https://in.linkedin.com/jobs/view/backend-engineer-at-loconav-4500001234'
const foreign = 'https://www.linkedin.com/jobs/view/field-engineer-at-loconav-4500001235'
const otherEmployer = 'https://in.linkedin.com/jobs/view/engineer-at-another-company-4500001236'
const now = () => '2026-12-30T13:00:00.000Z'

const publisher = `<title>Careers | LocoNav</title><link rel="canonical" href="${careers}">
  <h1>Build Your Career with LocoNav</h1><a href="${search.replace('&', '&amp;')}">See Job Openings</a>`

function card(url, title, location, company = 'LocoNav', employerProfile = profile) {
  const id = url.split('-').at(-1)
  return `<li><div class="base-card job-search-card" data-entity-urn="urn:li:jobPosting:${id}">
    <a class="base-card__full-link" href="${url}?trk=public_jobs_jserp-result_search-card"></a>
    <h3 class="base-search-card__title">${title}</h3>
    <h4 class="base-search-card__subtitle"><a href="${employerProfile}?trk=public_jobs_jserp-result_job-search-card-subtitle">${company}</a></h4>
    <span class="job-search-card__location">${location}</span><time datetime="2026-12-29">1 day ago</time>
  </div></li>`
}

const india = card(role, 'Backend Engineer', 'Bengaluru, Karnataka, India')
const usa = card(foreign, 'Field Engineer', 'Austin, Texas, United States')
const unrelated = card(otherEmployer, 'Engineer', 'Pune, India', 'Other Employer', 'https://in.linkedin.com/company/other-employer')
const searchPage = (...cards) => `<title>Jobs | LinkedIn</title><ul class="jobs-search__results-list">${cards.join('')}</ul>`

function detail(url, title, city, state, country, countryCode) {
  const description = '<p>Build reliable freight tracking services and investigate data quality issues with the platform team.</p>'
  const schema = { '@type': 'JobPosting', title, description,
    hiringOrganization: { name: 'LocoNav', sameAs: profile },
    jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressCountry: countryCode,
      addressLocality: city, addressRegion: state } },
    datePosted: '2026-12-29', validThrough: '2027-01-29', employmentType: 'FULL_TIME' }
  const signup = `https://www.linkedin.com/signup/cold-join?session_redirect=${encodeURIComponent(url)}`
  return `<link rel="canonical" href="${url}"><h1 class="top-card-layout__title">${title}</h1>
    <a class="topcard__org-name-link" href="${profile}">LocoNav</a>
    <span class="topcard__flavor topcard__flavor--bullet">${city}, ${state}, ${country}</span>
    <div class="show-more-less-html__markup">${description}</div>
    <button id="topbar-apply" data-modal="apply-modal">Apply</button>
    <div id="apply-modal"><a data-tracking-control-name="public_jobs_apply-link-offsite_contextual-sign-in-modal_join-link" href="${signup}">Join now</a></div>
    <script type="application/ld+json">${JSON.stringify(schema)}</script>`
}

function fixture({ careerHtml = publisher, opening = searchPage(india, usa, unrelated), closing = opening,
  searchStatus = 200, roleStatus = 200, foreignStatus = 200,
  roleHtml = detail(role, 'Backend Engineer', 'Bengaluru', 'Karnataka', 'India', 'IN') } = {}) {
  const calls = []
  const bodies = new Map([[careers, careerHtml], [role, roleHtml],
    [foreign, detail(foreign, 'Field Engineer', 'Austin', 'Texas', 'United States', 'US')]])
  const fetchImpl = async (url, request) => {
    assert.equal(request.method, 'GET')
    assert.equal(request.credentials, 'omit')
    assert.equal(request.redirect, 'manual')
    const body = url === search ? (calls.includes(search) ? closing : opening) : bodies.get(url)
    assert.equal(typeof body, 'string', `Unexpected public request ${url}`)
    calls.push(url)
    const status = url === search ? searchStatus : url === role ? roleStatus : url === foreign ? foreignStatus : 200
    const response = new Response(body, { status, headers: { 'content-type': 'text/html' } })
    return Object.defineProperty(response, 'url', { value: url })
  }
  return { calls, options: { fetchImpl, now } }
}

const registered = () => createCatalogScraper(getScraperCatalog().find(row => row.source === 'loconav'))

test('the registered LocoNav scraper verifies the declared LinkedIn search and returns an India job', async () => {
  const { calls, options } = fixture()
  const jobs = await registered().run(options)

  assert.deepEqual(calls, [careers, search, role, foreign, search])
  assert.deepEqual(jobs.map(job => [job.jobId, job.title, job.country]), [['4500001234', 'Backend Engineer', 'India']])
  assert.equal(jobs[0].sourceUrl, role)
  assert.equal(jobs[0].requisitionId, null)
  assert.equal(jobs[0].applicationRequiresAccount, true)
  assert.match(jobs[0].jobDescription, /Build reliable freight tracking services/)
  assert.equal(jobs.nativeCollectionEvidence.closingRosterMatched, true)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('the declared search rate limit ends the collection with an incomplete inventory', async () => {
  const { calls, options } = fixture({ searchStatus: 429 })
  const jobs = await registered().run(options)

  assert.deepEqual(calls, [careers, search])
  assert.deepEqual(jobs, [])
  assert.deepEqual(jobs.nativeCollectionEvidence.accessDenial, { url: search, status: 429 })
  assert.equal(jobs.nativeCollectionEvidence.openingCards, null)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).pagesFetched, 1)
})

test('a later rate limit preserves a verified role and stops before the closing read', async () => {
  const { calls, options } = fixture({ foreignStatus: 429 })
  const jobs = await registered().run(options)

  assert.deepEqual(calls, [careers, search, role, foreign])
  assert.deepEqual(jobs.map(job => job.jobId), ['4500001234'])
  assert.deepEqual(jobs.nativeCollectionEvidence.accessDenial, { url: foreign, status: 429 })
  assert.equal(jobs.nativeCollectionEvidence.closingRosterMatched, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('LocoNav records an unavailable role and still confirms the remaining search roster', async () => {
  const { calls, options } = fixture({ foreignStatus: 404 })
  const jobs = await registered().run(options)

  assert.deepEqual(calls, [careers, search, role, foreign, search])
  assert.deepEqual(jobs.map(job => job.jobId), ['4500001234'])
  assert.deepEqual(jobs.nativeCollectionEvidence.held, [{ id: '4500001235', reason: 'public-role-unavailable', httpStatus: 404 }])
  assert.equal(jobs.nativeCollectionEvidence.closingRosterMatched, true)
})

test('LocoNav rejects a changed company filter before contacting LinkedIn', async () => {
  const { calls, options } = fixture({ careerHtml: publisher.replace('f_C=13237476', 'f_C=12345678') })
  await assert.rejects(registered().run(options), /official careers page or its declared company search changed/)
  assert.deepEqual(calls, [careers])
})

test('LocoNav withholds a vacancy that disappears during collection', async () => {
  const { options } = fixture({ closing: searchPage(usa) })
  const jobs = await registered().run(options)

  assert.deepEqual(jobs, [])
  assert.equal(jobs.nativeCollectionEvidence.closingRosterMatched, false)
  assert.deepEqual(jobs.nativeCollectionEvidence.held, [{ id: '4500001234', reason: 'role-changed-in-closing-search' }])
})

test('LocoNav holds roles whose detail names a different employer', async () => {
  const mismatched = detail(role, 'Backend Engineer', 'Bengaluru', 'Karnataka', 'India', 'IN').replaceAll(profile, 'https://www.linkedin.com/company/another')
  const jobs = await registered().run(fixture({ roleHtml: mismatched }).options)

  assert.deepEqual(jobs, [])
  assert.match(jobs.nativeCollectionEvidence.held[0].reason, /listing\/detail identity/)
  assert.equal(jobs.nativeCollectionEvidence.closingRosterMatched, true)
})
