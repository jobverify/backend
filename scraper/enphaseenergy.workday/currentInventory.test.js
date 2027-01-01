import assert from 'node:assert/strict'
import test from 'node:test'

import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { API, CAREERS, parseBinding, runNativeEnphase } from './native.js'

const clientUrl = 'https://enphase.com/themes/custom/smalcode/dist/career-search-form.js?v=1.0.1'
const careers = `<html><head><title>Careers at Enphase | Clean Energy Jobs | US</title>
  <link rel="canonical" href="${CAREERS}"><script src="${clientUrl}"></script></head></html>`
const client = `window.enphaseJobs = {
  jobDetailPage:"/job",
  goToPage:function(t){ new URLSearchParams().set("page",t) },
  jobs:function(t){ return fetch("/api/v2/jobs"+t).then(r=>r.json()).then(t=>[t.rows,t.pager]) },
  locations:function(){ return fetch("/api/v2/jobs/locations") }
}`
const description = `<h2>Responsibilities</h2><p>Design and test power monitoring systems for the reliability team.
  Diagnose faults in field devices and use lab measurements to reproduce reported failures.</p>
  <h2>Qualifications</h2><p>Experience with product testing and data analysis. Collaborate with manufacturing engineers,
  document verification results, and review changes to improve product reliability.</p>`
const now = '2026-12-30T01:00:00.000Z'

function row(jid, name, location) {
  return {
    jid, name, location, category: 'Engineering', requisitionid: jid === 'roleIndia1' ? '20001' : '20002',
    description__value: description,
    applyUrl: `http://app.jobvite.com/CompanyJobs/Careers.aspx?c=qu49Vfwm&j=${jid}&k=Apply`,
  }
}

const indiaRole = row('roleIndia1', 'Electrical Engineer', 'Bengaluru, Karnataka, India')
const foreignRole = row('roleForeign1', 'Systems Engineer', 'Fremont, CA, United States')

function transport({ rows = [indiaRole, foreignRole], filterMismatch = false, closingFilterChanged = false, roleClosed = false } = {}) {
  const calls = []
  let facetReads = 0
  function response(url, value, type) {
    const reply = new Response(value, { headers: { 'content-type': type } })
    Object.defineProperty(reply, 'url', { value: url })
    return reply
  }

  async function fetchImpl(url, init) {
    calls.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.headers['User-Agent'], undefined)
    if (url === CAREERS) return response(url, careers, 'text/html')
    if (url === clientUrl) return response(url, client, 'text/javascript')
    if (url === API + '/locations') {
      facetReads++
      const source = filterMismatch || closingFilterChanged && facetReads === 2 ? rows.slice(0, 1) : rows
      return response(url, JSON.stringify(source.map(({ location }) => ({ location }))), 'application/json')
    }
    if (url === API || url.startsWith(API + '?page=')) {
      const page = Number(new URL(url).searchParams.get('page') || 0)
      const pager = { current_page: page, total_items: String(rows.length), total_pages: rows.length, items_per_page: 1 }
      return response(url, JSON.stringify({ rows: rows.slice(page, page + 1), pager }), 'application/json')
    }
    assert.equal(url, `https://enphase.com/job/${indiaRole.jid}`)
    const status = roleClosed ? '<p>This role is closed.</p>' : ''
    const body = `<html><head><link rel="canonical" href="${url}"></head><body><div class="rich-text">
      <div class="jobvite-detail__intro"><h1>${indiaRole.name}</h1><h5>${indiaRole.location}</h5>
      <div class="jobvite-detail__requisition-id">Requisition ID: ${indiaRole.requisitionid}</div>${status}</div>
      <div class="jobvite-detail__content">${description}</div><a href="${indiaRole.applyUrl}">Apply now</a>
      </div></body></html>`
    return response(url, body, 'text/html')
  }

  return { fetchImpl, calls }
}

test('the registered source reconciles the current corporate client, pages, locations and active India role', async () => {
  const provider = getScraperCatalog().find(({ source }) => source === 'enphaseenergy')
  const fixture = transport()
  const jobs = await createCatalogScraper(provider).run({ fetchImpl: fixture.fetchImpl, now })
  const evidence = readInventoryEvidence(jobs)
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.reportedTotal, 2)
  assert.equal(evidence.indiaFacetCount, 1)
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].jobId, indiaRole.jid)
  assert.equal(jobs[0].city, 'Bengaluru')
  assert.equal(jobs[0].postingDate, null)
  assert.equal(jobs[0].sourceAvailabilityEvidence.state, 'open')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(jobs.nativeCollectionEvidence.verifiedIndiaRoles, 1)
  assert.equal(fixture.calls.filter(url => url === API + '/locations').length, 2)
  assert.equal(fixture.calls.filter(url => url === 'https://enphase.com/job/' + indiaRole.jid).length, 2)
})

test('the corporate handoff rejects client URLs outside the employer’s declared path', () => {
  assert.equal(parseBinding(careers, client), clientUrl)
  assert.throws(() => parseBinding(careers.replace(clientUrl, clientUrl.replace('enphase.com', 'example.com')), client),
    /advertised client URL changed/)
})

test('unresolved worksites and missing location filters hold scope while retaining a verified India role', async () => {
  const cases = [
    transport({ rows: [indiaRole, { ...foreignRole, location: 'Remote' }] }),
    transport({ filterMismatch: true }),
  ]
  for (const fixture of cases) {
    const jobs = await runNativeEnphase({ fetchImpl: fixture.fetchImpl, now })
    assert.equal(jobs.length, 1)
    assert.equal(jobs[0].sourceDetailComplete, true)
    assert.equal(jobs[0].sourceListingComplete, false)
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  }
})

test('a current board with explicit foreign worksites verifies India zero', async () => {
  const fixture = transport({ rows: [foreignRole] })
  const jobs = await runNativeEnphase({ fetchImpl: fixture.fetchImpl, now })
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 0)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('a closed India detail leaves its still-listed worksite unresolved', async () => {
  const fixture = transport({ roleClosed: true })
  const jobs = await runNativeEnphase({ fetchImpl: fixture.fetchImpl, now })
  assert.equal(jobs[0].sourceAvailabilityEvidence.state, 'closed')
  assert.equal(jobs[0].sourceDetailComplete, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('a changed closing location filter prevents a verified inventory result', async () => {
  const fixture = transport({ closingFilterChanged: true })
  await assert.rejects(runNativeEnphase({ fetchImpl: fixture.fetchImpl, now }), /location filters changed/)
})
