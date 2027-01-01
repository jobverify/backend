import assert from 'node:assert/strict'
import test from 'node:test'

import { readKekaRoster } from '../../scraper/tarentotechnologies/publicKekaBoard.js'
import { CAREERS_URL, run, SOURCE } from '../../scraper/tarentotechnologies/script.js'
import { buildScrapers } from '../providers/index.js'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../utils/sourceObservationEvidence.js'

const origin = new URL(CAREERS_URL).origin
const apiUrl = origin + '/api/keka'
const component = 'component---src-pages-careers-tsx'
const clientPath = `/${component}-0123456789abcdef.js`
const clientUrl = origin + clientPath
const detailClient = 'https://cdn.keka.com/careers/v/2026/scripts/app/app.min.js'
const componentMapping = { [component]: [clientPath] }
const careers = `<head><title>Tarento | Join the T-Crew &amp; Make an Impact</title>
  <link rel="canonical" href="${CAREERS_URL}">
  <script id="gatsby-chunk-mapping">window.___chunkMapping=${JSON.stringify(JSON.stringify(componentMapping))};</script></head>
  <main><section id="info"><h2>Open Positions</h2></section></main>`
const observedAt = '2026-12-30T00:00:00.000Z'
const description = '<p>Build and maintain backend services and help the team diagnose application failures.</p>'
const worksite = { name: 'Bangalore', city: 'Bengaluru', state: 'KA', countryName: 'India' }

const posting = (id, extra = {}) => ({
  id: `243ca234-6d2d-4bf4-9a92-${String(id).padStart(12, '0')}`,
  title: `Engineer ${id}`, status: 1, canListOnCareersSite: true,
  careerPortalUrl: `https://tarento.keka.com/careers/jobdetails/${id}`,
  jobLocations: [worksite], publishedOn: '1798502400.125', description,
  departmentName: 'Engineering', experience: '3-5 years', ...extra,
})

const rolePage = (row, { location = 'Bangalore', disabled = false, description = row.description, boardNavigation = false } = {}) => {
  const id = row.careerPortalUrl.split('/').at(-1)
  const navigation = boardNavigation ? `<a id="home">Tarento Technologies</a><a id="all-jobs">View all job openings</a>
    <script src="${detailClient}"></script>` : ''
  return `${navigation}<div selectedjobid="${id}"><h1 title="${row.title}">${row.title}</h1>
    <span class="text-white">${location}</span><span class="text-white">Full-Time</span>
    <div class="job-description-container">${description}</div>
    <button id="apply-job" ${disabled ? 'disabled' : ''}>Apply for this job</button></div>`
}

function publicTransport(rows, { closingRows = rows, details = new Map(), client = 'window.fetch("/api/keka", { method: "GET" });' } = {}) {
  let feedReads = 0
  const requests = []
  function response(url, text, type, status = 200) {
    const result = new Response(text, { status, headers: { 'content-type': type } })
    Object.defineProperty(result, 'url', { value: url })
    return result
  }
  const fetchImpl = async (url, options) => {
    requests.push({ url, cache: options.cache })
    assert.equal(options.credentials, 'omit')
    assert.equal(options.method, 'GET')
    if (url === CAREERS_URL) return response(url, careers, 'text/html')
    if (url === clientUrl) return response(url, client, 'application/javascript')
    if (url === detailClient) return response(url, '/* Changed Keka script */', 'application/x-javascript')
    if (url === apiUrl) {
      const data = feedReads++ ? closingRows : rows
      const feed = { status: 200, succeeded: true, pageNumber: 1, pageSize: data.length, data,
        totalRecords: data.length + 2, nextPage: '/api/keka?pageNumber=2' }
      return response(url, JSON.stringify(feed), 'application/json')
    }
    const row = rows.find(item => item.careerPortalUrl === url)
    assert.ok(row, `Unexpected read ${url}`)
    const override = details.get(url)
    return response(url, override?.html ?? rolePage(row), 'text/html', override?.status)
  }
  return { requests, fetchImpl, now: () => observedAt }
}

test('the registered Tarento scraper reconciles public India postings and preserves partial scope', async () => {
  const scraper = buildScrapers().find(item => item.name === SOURCE)
  assert.equal(scraper.provider.atsPlatform, 'first-party-keka-careers-feed')
  assert.equal(scraper.provider.zeroResultPolicy, 'evidence-required')
  const active = posting(101)
  const publicWithoutActiveStatus = posting(102, { status: 2, careerPortalUrl: null })
  const unlisted = posting(103, { canListOnCareersSite: false })
  const transport = publicTransport([active, publicWithoutActiveStatus, unlisted])
  const jobs = await scraper.run(transport)

  assert.deepEqual(jobs.map(job => job.jobId), ['101'])
  assert.equal(jobs[0].applyUrl, active.careerPortalUrl)
  assert.equal(jobs[0].jobDescription, description)
  assert.equal(jobs[0].postingDate, '2026-12-29T00:00:00.125Z')
  assert.equal(jobs[0].city, 'Bengaluru')
  assert.equal(jobs[0].employmentType, 'Full-Time')
  assert.deepEqual(jobs.nativeCollectionEvidence.held, [{ id: publicWithoutActiveStatus.id, reason: 'native-active-status-unverified' }])
  assert.equal(jobs.nativeCollectionEvidence.closingRosterMatched, true)
  assert.deepEqual(readSourceObservationEvidence(jobs, SOURCE), {
    source: SOURCE, recordKind: 'mixed', observedRecordCount: 2, observedVacancyCount: 1,
    sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null,
  })
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.deepEqual(transport.requests.map(read => read.url), [CAREERS_URL, clientUrl, apiUrl, active.careerPortalUrl, apiUrl, CAREERS_URL])
  assert.ok(transport.requests.slice(-2).every(read => read.cache === 'no-store'))
})

test('Tarento retains verified roles when published details disappear or contradict the feed', async () => {
  const valid = posting(101), missing = posting(102), conflict = posting(103), disabled = posting(104)
  const details = new Map([
    [missing.careerPortalUrl, { status: 410 }],
    [conflict.careerPortalUrl, { html: rolePage(conflict, { location: 'Singapore' }) }],
    [disabled.careerPortalUrl, { html: rolePage(disabled, { disabled: true }) }],
  ])
  const jobs = await run(publicTransport([valid, missing, conflict, disabled], { details }))

  assert.deepEqual(jobs.map(job => job.jobId), ['101'])
  assert.deepEqual(jobs.nativeCollectionEvidence.held.map(hold => hold.reason), [
    'native-detail-unavailable', 'native-detail-unverified', 'native-detail-unverified',
  ])
})

test('Tarento requires the client handoff and matching closing roster', async () => {
  const row = posting(101)
  const commented = publicTransport([row], { client: '/* window.fetch("/api/keka", { method: "GET" }); */' })
  await assert.rejects(run(commented), /client did not declare the public feed/)
  assert.deepEqual(commented.requests.map(read => read.url), [CAREERS_URL, clientUrl])

  const changed = publicTransport([row], { closingRows: [{ ...row, title: 'Different role' }] })
  await assert.rejects(run(changed), /changed during detail verification/)
})

test('Tarento preserves verified publisher jobs when the Keka board handoff changes', async () => {
  const row = posting(101)
  const details = new Map([[row.careerPortalUrl, { html: rolePage(row, { boardNavigation: true }) }]])
  const transport = publicTransport([row], { details })
  const jobs = await run(transport)

  assert.deepEqual(jobs.map(job => job.jobId), ['101'])
  assert.equal(jobs.nativeCollectionEvidence.portalGap.reason, 'Tarento Keka detail navigation changed')
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.deepEqual(transport.requests.map(read => read.url), [
    CAREERS_URL, clientUrl, apiUrl, row.careerPortalUrl, detailClient, apiUrl, CAREERS_URL,
  ])
})

test('Tarento accepts an adjacent duplicate list item only when the remaining description matches', async () => {
  const bullet = 'Maintain backend services and investigate incidents with the platform team.'
  const row = posting(101, { description: `<ul><li>${bullet}</li></ul>` })
  const changed = posting(102, { description: row.description })
  const details = new Map([
    [row.careerPortalUrl, { html: rolePage(row, { description: `<ul><li>${bullet}</li></ul><ul><li>${bullet}</li></ul>` }) }],
    [changed.careerPortalUrl, { html: rolePage(changed, { description: `<ul><li>${bullet}</li><li>Hybrid attendance required.</li></ul>` }) }],
  ])
  const jobs = await run(publicTransport([row, changed], { details }))

  assert.deepEqual(jobs.map(job => job.jobId), ['101'])
  assert.equal(jobs[0].jobDescription, row.description)
  assert.deepEqual(jobs.nativeCollectionEvidence.held.map(hold => hold.jobId), ['102'])
})

test('Tarento reads typed worksite countries and rejects a malformed or duplicate public Keka record', () => {
  const native = { id: 101, title: 'Engineer', description, publishedOn: '2026-12-29T00:00:00.125Z',
    jobLocations: [{ ...worksite, id: 10, countryCode: 'IN' }] }
  const foreign = { ...native, id: 102, jobLocations: [{ id: 11, city: 'Singapore', countryName: 'Singapore', countryCode: 'SG' }] }
  const roles = readKekaRoster(JSON.stringify([foreign, native]), observedAt)

  assert.deepEqual(roles.map(({ id, india }) => [id, india]), [['101', true], ['102', false]])
  assert.equal(roles[0].date, native.publishedOn)
  assert.equal(roles[0].row.worksites[0].country, 'India')
  assert.throws(() => readKekaRoster(JSON.stringify([native, native]), observedAt), /Duplicate Keka job identity/)
  assert.throws(() => readKekaRoster(JSON.stringify([{ ...native, jobLocations: [] }]), observedAt), /roster shape/)
})
