import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const loadIndegeneModule = async () => {
  try {
    return await import('../../scraper/indegene/script.js')
  } catch {
    assert.fail('Expected Indegene scraper module at ../../scraper/indegene/script.js')
  }
}

const buildSearchPayload = (...responses) => ({
  totalJobs: responses.length,
  jobSearchResult: responses.map((response) => ({ response })),
})

test('Indegene retains the historical SuccessFactors parser contract for injected responses', async () => {
  const indegene = await loadIndegeneModule()

  assert.equal(indegene.CAREERS_ROOT, 'https://careers.indegene.com/')
  assert.equal(
    indegene.SEARCH_PAGE_URL,
    'https://careers.indegene.com/search/?createNewAlert=false&q=&optionsFacetsDD_country=IN&optionsFacetsDD_customfield1=&locale=en_GB',
  )
  assert.deepEqual(
    indegene.buildSearchRequestPayload(),
    {
      keywords: '',
      locale: 'en_GB',
      pageNumber: 0,
      sortBy: 'recent',
    },
  )
  assert.deepEqual(
    indegene.buildSearchRequestPayload(2),
    {
      keywords: '',
      locale: 'en_GB',
      pageNumber: 2,
      sortBy: 'recent',
    },
  )
  assert.equal(indegene.SEARCH_API_URL, 'https://careers.indegene.com/services/recruiting/v1/jobs')
  assert.equal(
    indegene.buildDetailUrl('Manager-Strategy-&amp;-AI-Solutions', '13373'),
    'https://careers.indegene.com/job/Manager-Strategy-&-AI-Solutions/13373/?locale=en_GB',
  )
})

test('extractSearchResults parses SuccessFactors fixtures, retains India roles, and maps available state codes', async () => {
  const indegene = await loadIndegeneModule()

  const jobs = indegene.extractSearchResults(buildSearchPayload(
    {
      unifiedStandardTitle: 'Manager \u2013 Strategy & AI Solutions',
      id: '13373',
      filter1: ['India'],
      unifiedStandardStart: '10/07/2026',
      unifiedStandardEnd: '17/07/2026',
      urlTitle: 'Manager-Strategy-&amp;-AI-Solutions',
    },
    {
      unifiedStandardTitle: 'Lead - Data Science',
      id: '13875',
      filter1: ['United States'],
      Cust_Joblocation: ['New Jersey'],
      unifiedStandardStart: '19/05/2026',
      unifiedStandardEnd: '01/08/2026',
      urlTitle: 'Lead-Data-Science',
    },
    {
      unifiedStandardTitle: 'Senior Project Associate',
      id: '12984',
      filter1: ['India'],
      jobLocationShort: ['KA, IND, '],
      unifiedStandardStart: '13/07/2026',
      unifiedStandardEnd: '13/08/2026',
      urlTitle: 'Senior-Project-Associate',
    },
  ))

  assert.equal(jobs.length, 2)
  assert.deepEqual(jobs[0], {
    title: 'Manager \u2013 Strategy & AI Solutions',
    company: 'Indegene',
    department: null,
    location: 'India',
    city: null,
    state: null,
    country: 'India',
    jobId: '13373',
    requisitionId: '13373',
    sourceUrl: 'https://careers.indegene.com/job/Manager-Strategy-&-AI-Solutions/13373/?locale=en_GB',
    applyUrl: 'https://careers.indegene.com/job/Manager-Strategy-&-AI-Solutions/13373/?locale=en_GB',
    employmentType: null,
    experienceRequired: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: [],
    postingDate: '10/07/2026',
    closingDate: '17/07/2026',
    jobDescription: null,
    publicExperienceChecked: true,
  })
  assert.deepEqual(jobs[1], {
    title: 'Senior Project Associate',
    company: 'Indegene',
    department: null,
    location: 'Karnataka, India',
    city: null,
    state: 'Karnataka',
    country: 'India',
    jobId: '12984',
    requisitionId: '12984',
    sourceUrl: 'https://careers.indegene.com/job/Senior-Project-Associate/12984/?locale=en_GB',
    applyUrl: 'https://careers.indegene.com/job/Senior-Project-Associate/12984/?locale=en_GB',
    employmentType: null,
    experienceRequired: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: [],
    postingDate: '13/07/2026',
    closingDate: '13/08/2026',
    jobDescription: null,
    publicExperienceChecked: true,
  })
})

test('run pages through injected historical search responses, dedupes India requisitions, and preserves timestamps', async () => {
  const indegene = await loadIndegeneModule()
  const requestedPayloads = []
  const scrapedAt = new Date('2026-07-09T12:34:56.000Z')

  const jobs = await indegene.createIndegeneScraper({
    now: () => scrapedAt,
  }).run({
    fetchSearchPageSession: async () => ({
      csrfToken: 'csrf-token',
      cookieHeader: 'SESSION=abc123',
    }),
    fetchJson: async (url, options = {}) => {
      requestedPayloads.push({
        url,
        body: JSON.parse(options.body),
        headers: options.headers,
      })

      if (requestedPayloads.length === 1) {
        return {
          totalJobs: 4,
          jobSearchResult: [
            {
              response: {
                unifiedStandardTitle: 'Manager \u2013 Strategy & AI Solutions',
                id: '13373',
                filter1: ['India'],
                unifiedStandardStart: '10/07/2026',
                unifiedStandardEnd: '17/07/2026',
                urlTitle: 'Manager-Strategy-&amp;-AI-Solutions',
              },
            },
            {
              response: {
                unifiedStandardTitle: 'Lead - Data Science',
                id: '13875',
                filter1: ['United States'],
                Cust_Joblocation: ['New Jersey'],
                unifiedStandardStart: '19/05/2026',
                unifiedStandardEnd: '01/08/2026',
                urlTitle: 'Lead-Data-Science',
              },
            },
          ],
        }
      }

      if (requestedPayloads.length === 2) {
        return {
          totalJobs: 4,
          jobSearchResult: [
            {
              response: {
                unifiedStandardTitle: 'Senior Project Associate',
                id: '12984',
                filter1: ['India'],
                jobLocationShort: ['KA, IND, '],
                unifiedStandardStart: '13/07/2026',
                unifiedStandardEnd: '13/08/2026',
                urlTitle: 'Senior-Project-Associate',
              },
            },
            {
              response: {
                unifiedStandardTitle: 'Manager \u2013 Strategy & AI Solutions',
                id: '13373',
                filter1: ['India'],
                unifiedStandardStart: '10/07/2026',
                unifiedStandardEnd: '17/07/2026',
                urlTitle: 'Manager-Strategy-&amp;-AI-Solutions',
              },
            },
          ],
        }
      }

      throw new Error(`Unexpected Indegene page request: ${requestedPayloads.length}`)
    },
  })

  assert.deepEqual(
    requestedPayloads.map((request) => ({ url: request.url, body: request.body })),
    [
      {
        url: indegene.SEARCH_API_URL,
        body: {
          keywords: '',
          locale: 'en_GB',
          pageNumber: 0,
          sortBy: 'recent',
        },
      },
      {
        url: indegene.SEARCH_API_URL,
        body: {
          keywords: '',
          locale: 'en_GB',
          pageNumber: 1,
          sortBy: 'recent',
        },
      },
    ],
  )
  assert.equal(requestedPayloads[0].headers['X-CSRF-Token'], 'csrf-token')
  assert.equal(requestedPayloads[0].headers.Cookie, 'SESSION=abc123')
  assert.equal(jobs.length, 2)
  assert.equal(jobs[0].company, 'Indegene')
  assert.equal(jobs[0].source, 'indegene')
  assert.equal(jobs[0].link, jobs[0].applyUrl)
  assert.equal(jobs[0].scrapedAt, '2026-07-09T12:34:56.000Z')
  assert.equal(jobs[0].publicExperienceChecked, true)
  assert.equal(jobs[1].state, 'Karnataka')
  assert.equal(jobs[1].jobId, '12984')
  assert.equal(jobs[1].publicExperienceChecked, true)
})

test('default Indegene reads the four declared public views and leaves vacancy totals unknown', async () => {
  const indegene = await loadIndegeneModule()
  const home = indegene.CAREERS_ROOT
  const search = `${home}search/`
  const corporate = 'https://www.indegene.com/careers'
  const openRoles = `${search}?q=&locationsearch=&`
  const navigation = `<a href="${corporate}">Careers</a>`
  const pages = new Map([
    [home, `<title>Indegene | Careers</title><body>${navigation}<a href="/search/">Accessible Job Search</a>
      <a href="https://career44.sapsf.com/career?company=indegenepr&amp;requestParams=fixture">Click for Future Jobs</a></body>`],
    [search, `<title>Indegene Private limited Jobs</title><link rel="canonical" href="${search}"><body>${navigation}</body>`],
    [corporate, `<title>Careers | Indegene</title><link rel="canonical" href="${corporate}"><meta property="og:site_name" content="Indegene"><body>${navigation}
      <a href="${openRoles.replaceAll('&', '&amp;')}">Explore Open Roles</a></body>`],
    [openRoles, `<title>Indegene Private limited Jobs</title><link rel="canonical" href="${search}"><body>${navigation}</body>`],
  ])
  const calls = []
  const jobs = await indegene.run({
    async fetchImpl(url, init) {
      calls.push(url)
      assert(pages.has(url))
      assert.deepEqual([init.method, init.credentials, init.redirect, init.body], ['GET', 'omit', 'manual', undefined])
      const headers = new Headers(init.headers)
      assert.equal(headers.has('cookie') || headers.has('x-csrf-token') || headers.has('authorization'), false)
      return Object.defineProperty(new Response(`<html>${pages.get(url)}</html>`, { headers: { 'content-type': 'text/html' } }), 'url', { value: url })
    },
  })

  assert.deepEqual(calls, [home, search, corporate, openRoles])
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.publishers.length, 4)
  assert.equal(jobs.nativeCollectionEvidence.publishers[0].futureInterestDeclared, true)
  assert.equal(jobs.nativeCollectionEvidence.publishers[2].openRolesDeclared, true)
})

test('historical parsing requires both injected callbacks and never falls back to a live session', async () => {
  const indegene = await loadIndegeneModule()
  let requested = false
  await assert.rejects(indegene.run({
    async fetchSearchPageSession() { requested = true },
    async fetchImpl() { requested = true },
  }), /both injected callbacks/)
  assert.equal(requested, false)
})
