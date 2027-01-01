import assert from 'node:assert/strict'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../utils/sourceObservationEvidence.js'
import {
  CAREERS_URL, DEFAULT_COMPANY_QUERY_VALUE, PAGE_SIZE, REDIRECT_CAREERS_URL,
  SEARCH_API_URL, SEARCH_PAGE_URL, inferExperienceFromDescription,
} from '../../scraper/replicon/script.js'

const provider = getScraperCatalog().find(entry => entry.source === 'replicon')
const scraper = createCatalogScraper(provider)
const now = () => '2026-12-30T03:00:00.000Z'
const posted = '2026-12-01'
const testDuties = 'Oversee successful implementation/configuration of Replicon solutions for enterprise customers.'
const portalFilter = 'ats_portalid="Kenexa"'
const countryFilter = 'education="India" AND ' + portalFilter

function nativeRow(id, country = 'IN') {
  return {
    id, ref: id + 'BR', clientid: id + 'BR', company_name: 'Deltek', scout_orgid: 2458, ats_portalid: 'Kenexa',
    title: 'Consultant ' + id, primary_country: country, education: country === 'IN' ? 'India' : 'United States',
    primary_city: 'Bengaluru', primary_state: 'Karnataka', primary_category: 'Consulting',
    google_locations: [{ country }], addtnl_locations: [], open_date: posted + 'T03:00:00',
    url: SEARCH_PAGE_URL + 'job/' + id + '/consultant-' + id + '/',
    seo_url: 'https://sjobs.brassring.com/TGnewUI/Search/home/HomeWithPreLoad?PageType=JobDetails&partnerid=25397&siteid=5259&jobid=' + id,
    description: '<p>Implement accounting software for clients.</p>',
  }
}

function html(url, body, title = 'Current opportunities') {
  return '<!doctype html><html><head><title>' + title + '</title><link rel="canonical" href="' + url
    + '"></head><body>' + body + '</body></html>'
}

function rolePage(row, duties, applyUrl = row.seo_url) {
  const schema = {
    '@type': 'JobPosting', title: row.title, hiringOrganization: { name: 'Deltek' },
    identifier: { name: 'Deltek', value: row.ref }, datePosted: posted,
    jobLocation: { address: { addressLocality: 'Bengaluru', addressRegion: 'Karnataka', addressCountry: 'IN' } },
  }
  return html(row.url, '<script type="application/ld+json">' + JSON.stringify(schema) + '</script><h1>' + row.title
    + '</h1><div data-field="responsibilities" class="jd-responsibilities"><p>' + duties
    + '</p></div><div data-field="qualifications" class="jd-qualifications"><p>At least 3 years of consulting experience.</p></div>'
    + '<a class="apply-btn" href="' + applyUrl.replaceAll('&', '&amp;') + '">Apply</a>')
}

function response(url, body, { status = 200, type = 'text/html', headers = {} } = {}) {
  const result = new Response(body, { status, headers: { 'Content-Type': type, ...headers } })
  Object.defineProperty(result, 'url', { value: url })
  return result
}

function transport({
  replaceOpening, replaceMembership, editClosingRows, corruptFeed, duplicatePage, denySearch, redirectLocation = REDIRECT_CAREERS_URL,
} = {}) {
  const indiaRows = Array.from({ length: PAGE_SIZE + 1 }, (_, index) => nativeRow(index + 1))
  const specialty = indiaRows.at(-1)
  specialty.description = '<p>' + testDuties + '</p>'
  indiaRows[0].description = '<p>Familiarity with Replicon is a plus.</p>'
  const first = indiaRows[0]
  const jobs = [...indiaRows, nativeRow(99, 'US')]
  const requests = []
  const counters = new Map()

  const fetchImpl = async (uri, request) => {
    requests.push(uri)
    assert.equal(request.method, 'GET')
    assert.equal(request.redirect, 'manual')
    assert.equal(request.credentials, 'omit')
    if (uri === CAREERS_URL) return response(uri, null, { status: 301, headers: { Location: redirectLocation } })
    if (uri === REDIRECT_CAREERS_URL) return response(uri, html(uri,
      '<h1>Deltek Careers</h1><a href="' + SEARCH_PAGE_URL + '">Search Jobs</a>', 'Search Jobs | Deltek'))
    if (uri === SEARCH_PAGE_URL) {
      const config = {
        org: DEFAULT_COMPANY_QUERY_VALUE, smartPost_org: '2458',
        api: 'https://jobsapi-google.m-cloud.io/api/', job_detail_path: '/job',
      }
      return response(uri, html(uri, '<h1>Job Search Results</h1>'
        + '<script>var cws_opts = ' + JSON.stringify(config) + ';</script>'
        + '<script>CWS.jobs.set_options({filters:["ats_portalid:Kenexa"]});</script>'
        + '<select name="education" data-param="facet" data-facet="education">'
        + '<option value="India">India (' + indiaRows.length + ')</option></select>'))
    }
    const url = new URL(uri)
    if (url.origin + url.pathname === SEARCH_API_URL) {
      if (denySearch) return response(uri, null, { status: 403, headers: { 'cf-mitigated': 'challenge' } })
      const { searchParams } = url
      assert.equal(searchParams.get('companyName'), DEFAULT_COMPANY_QUERY_VALUE)
      assert.equal(searchParams.get('pageSize'), String(PAGE_SIZE))
      assert.equal(searchParams.get('orderBy'), 'posting_publish_time desc')
      const filter = searchParams.get('customAttributeFilter')
      assert.ok([portalFilter, countryFilter].includes(filter))
      const india = filter === countryFilter
      const all = india ? indiaRows : jobs
      const offset = Number(searchParams.get('offset'))
      const count = (counters.get(uri) ?? 0) + 1
      counters.set(uri, count)
      let current = all.slice(offset, offset + PAGE_SIZE)
      if (india && offset === PAGE_SIZE) {
        if (count === 1 && duplicatePage) current = [indiaRows[0]]
        if (count === 2 && editClosingRows) current = editClosingRows(current)
      }
      const payload = {
        totalHits: all.length, searchResults: current.map(job => ({ job })),
        histogramResults: [{ field: 'count(string_custom_attribute["education"])',
          values: india ? { India: indiaRows.length } : { India: indiaRows.length, 'United States': 1 } }],
      }
      const body = corruptFeed ? corruptFeed(payload) : 'CWS.jobs.jobCallback(' + JSON.stringify(payload) + ');'
      return response(uri, body, { type: 'application/json' })
    }
    if (uri === first.url) return response(uri, rolePage(first, 'Resolve customer issues and maintain account history.'))
    if (uri === specialty.url) return response(uri,
      rolePage(specialty, replaceMembership ?? testDuties, replaceOpening ?? specialty.seo_url))
    assert.fail('Unexpected URL ' + uri)
  }

  return { requests, specialty, run: options => scraper.run({ fetchImpl, requestIntervalMs: 0, now, ...options }) }
}

test('registered Replicon source verifies both India pages and only returns roles with current Replicon duties', async () => {
  assert.equal(provider.zeroResultPolicy, 'coverage-gap')
  assert.equal(provider.authoritativeCurrentPublication, true)
  const io = transport()
  const jobs = await io.run()
  assert.deepEqual(jobs.map(job => ({
    requisition: job.requisitionId, company: job.company, location: job.location, postingDate: job.postingDate,
    source: job.source, applyUrl: job.applyUrl,
  })), [{
    requisition: io.specialty.ref, company: 'Deltek', location: 'Bengaluru, Karnataka, India', postingDate: posted,
    source: 'replicon', applyUrl: io.specialty.seo_url,
  }])
  assert.match(jobs[0].jobDescription, /enterprise customers/)
  assert.equal(jobs[0].experienceRequired, '3+ years')
  assert.equal(jobs.nativeCollectionEvidence.publisherIndiaTotal, PAGE_SIZE + 1)
  assert.equal(jobs.nativeCollectionEvidence.checkedPublisherIndiaRows, PAGE_SIZE + 1)
  assert.equal(readSourceObservationEvidence(jobs, 'replicon').companyIndiaTotal, null)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  const filteredPages = io.requests.map(uri => new URL(uri))
    .filter(url => url.searchParams.get('customAttributeFilter') === countryFilter)
  assert.deepEqual(filteredPages.map(page => Number(page.searchParams.get('offset'))), [0, PAGE_SIZE, 0, PAGE_SIZE])
})

test('an empty Replicon selection stays a coverage gap even after a stable Deltek census', async () => {
  const jobs = await transport({ replaceMembership: 'Configure cloud accounting for enterprise customers.' }).run()
  assert.equal(jobs.length, 0)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Replicon rejects a different application, duplicate native ID, or moving roster', async () => {
  await assert.rejects(transport({ replaceOpening: 'https://careers.deltek.com/' }).run(), /matching application/)
  await assert.rejects(transport({ duplicatePage: true }).run(), /repeated a vacancy/)
  await assert.rejects(transport({ editClosingRows: rows => rows.map(row => ({
    ...row, description: 'Another job description',
  })) }).run(), /roster changed/)
})

test('Replicon stops before undeclared redirects and stops after a blocked public request', async () => {
  const unexpected = transport({ redirectLocation: 'https://example.com/careers/' })
  await assert.rejects(unexpected.run(), /official Replicon careers redirect/)
  assert.deepEqual(unexpected.requests, [CAREERS_URL])
  const blocked = transport({ denySearch: true })
  await assert.rejects(blocked.run(), /HTTP 403/)
  assert.equal(blocked.requests.length, 4)
  await assert.rejects(transport({ corruptFeed: payload => 'otherCallback(' + JSON.stringify(payload) + ')' }).run(),
    /public callback/)
})

test('Replicon preserves caller cancellation and the public experience signal', async () => {
  const io = transport()
  const signal = AbortSignal.abort(Error('caller canceled'))
  await assert.rejects(io.run({ signal }), /caller canceled/)
  assert.deepEqual(io.requests, [])
  assert.equal(inferExperienceFromDescription('<li>Prior customer service experience of 2+ years.</li>'), '2+ years')
  assert.equal(inferExperienceFromDescription('<p>Hands-on experience architecting cloud AI systems.</p>'), null)
})
