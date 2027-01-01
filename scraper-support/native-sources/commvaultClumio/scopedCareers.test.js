import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers } from '../../providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../utils/inventoryEvidence.js'
import { createCommvaultClumioScraper } from './nativeCareers.js'
import { PROFILE } from './nativeData.js'

const { primaryURL, publicAPIBase } = PROFILE
const boardURL = 'https://job-boards.greenhouse.io/commvault'
const nativeRole = id => publicAPIBase + '/jobs/' + id + '?pay_transparency=true'
const corporateRole = id => primaryURL + '/' + id
const departmentURL = publicAPIBase + '/departments'

const department = (id, name) => ({ id, name, parent_id: null, child_ids: [] })
const office = (id, name, parent_id = null) => ({ id, name, location: name, parent_id, child_ids: [] })
const clumio = department(7, 'Clumio - R&D')
const commvault = department(8, 'Development')
const koreaRegion = office(20, 'Korea, Republic Of')
const korea = office(21, 'Korea', koreaRegion.id)
const india = office(30, 'India')

function postings({ clumioAssignmentEnds = false, extraBrandMatch = true } = {}) {
  const rows = [
    { id: 101, title: 'Backend Engineer', dept: clumioAssignmentEnds ? commvault : clumio,
      site: korea, place: 'Seoul, South Korea', country: koreaRegion.name, brand: !clumioAssignmentEnds },
    { id: 202, title: 'Technical Specialist', dept: commvault,
      site: india, place: 'Bengaluru, India', country: 'India', brand: false },
    { id: 303, title: 'Platform Engineer', dept: commvault,
      site: india, place: 'Bengaluru, India', country: 'India', brand: extraBrandMatch },
  ]
  return rows.map(row => {
    const criteria = row.brand ? 'Maintain and extend the Clumio data protection platform.'
      : 'Maintain and extend the standard enterprise platform.'
    const api = {
      id: row.id, internal_job_id: row.id + 1000, requisition_id: 'REQ' + row.id,
      title: row.title, company_name: 'Commvault', location: { name: row.place }, absolute_url: boardURL + '/jobs/' + row.id,
      content: '<p>' + (row.id === 303 ? 'Maintain the data protection platform.' : criteria) + '</p>',
      offices: [row.site], departments: [row.dept],
      metadata: [{ name: 'Country', value: row.country }],
    }
    const corporate = {
      job_id: row.id, internal_job_id: api.internal_job_id, requisition_id: api.requisition_id,
      title: row.title, country: row.country, location: row.place, department: 'Engineering',
      excerpt: 'Work on the data protection platform.', hiring_type: 'Full Time',
    }
    return { ...row, api, corporate, criteria }
  })
}

function cohort(rows) {
  const pages = new Map()
  const html = (url, body) => pages.set(url, { body, type: 'text/html' })
  const json = (url, model) => pages.set(url, { body: JSON.stringify(model), type: 'application/json' })
  const assignments = group => ({ ...group, jobs: rows.filter(row => row.dept.id === group.id).map(row => row.api) })

  html(primaryURL, '<title>Find a Career with Commvault</title><h1>Find a career with Commvault</h1>'
    + rows.map(row => '<a href="/careers/jobs/' + row.id + '">Learn more</a>').join('')
    + '<script>const greenhouse_list = ' + JSON.stringify(rows.map(row => row.corporate)) + ';</script>')
  json(publicAPIBase, { name: 'Commvault' })
  json(publicAPIBase + '/jobs?content=true', { jobs: rows.map(row => row.api), meta: { total: rows.length } })
  json(publicAPIBase + '/offices', { offices: [koreaRegion, korea, india] })
  json(departmentURL, { departments: [assignments(clumio), assignments(commvault)] })

  for (const row of rows) {
    json(nativeRole(row.id), row.api)
    html(corporateRole(row.id), '<div class="job__heading"><h1>' + row.title + '</h1></div>'
      + '<div class="job__body"><p>' + row.criteria + '</p></div><a href="' + row.api.absolute_url + '">Apply</a>')
  }
  return pages
}

function replay({ changeDepartment = false, denyDepartments = false, extraBrandMatch = true, unavailableClosingRole = null } = {}) {
  const opening = cohort(postings({ extraBrandMatch }))
  const closing = cohort(postings({ clumioAssignmentEnds: changeDepartment, extraBrandMatch }))
  const visits = new Map(), urls = []
  const fetchPage = async url => {
    const count = (visits.get(url) || 0) + 1
    visits.set(url, count)
    urls.push(url)
    const page = (count === 1 ? opening : closing).get(url)
    assert.ok(page, 'Unexpected public request: ' + url)
    let status = 200
    if (denyDepartments && url === departmentURL) status = 429
    if (url === unavailableClosingRole && count === 2) status = 502
    return { url, status, headers: { 'content-type': page.type },
      bodyBase64: Buffer.from(page.body).toString('base64') }
  }
  return { urls, fetchPage }
}

test('the registered scraper finds Clumio roles named only on corporate detail pages', async () => {
  const scraper = buildScrapers().find(item => item.name === 'clumio')
  const { urls, fetchPage } = replay()
  const jobs = await scraper.run({ fetchPage })

  assert.deepEqual(jobs.map(job => [job.jobId, job.country, job.sourceCountryScopeUnresolved]), [
    ['101', 'South Korea', false], ['303', 'India', false],
  ])
  const named = jobs.nativeCollectionEvidence.departmentScope
  assert.equal(named.complete, true)
  assert.equal(named.scopedPostCount, 1)
  assert.equal(named.scopedIndiaPostCount, 0)
  assert.deepEqual(named.verifiedCountryCounts, { 'South Korea': 1 })
  assert.equal(jobs.nativeCollectionEvidence.parentBoardPostCount, 3)
  assert.deepEqual(jobs.nativeCollectionEvidence.configuredBoardScope, {
    complete: true, scopedPostCount: 2, scopedIndiaPostCount: 1,
  })
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.listingComplete, true)
  assert.equal(evidence.reportedTotal, 2)
  assert.equal(evidence.indiaFacetCount, 1)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(urls.length, 22)
  assert.equal(urls.filter(url => url === nativeRole(202)).length, 2)
  assert.equal(urls.filter(url => url === corporateRole(202)).length, 2)
})

test('verified Clumio counts exclude India jobs belonging to other teams on the board', async () => {
  const { fetchPage } = replay({ extraBrandMatch: false })
  const jobs = await createCommvaultClumioScraper().run({ fetchPage })

  assert.deepEqual(jobs.map(job => [job.jobId, job.country]), [['101', 'South Korea']])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.reportedTotal, 1)
  assert.equal(evidence.indiaFacetCount, 0)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('a result cap leaves the returned inventory incomplete', async () => {
  const { fetchPage } = replay()
  const jobs = await createCommvaultClumioScraper().run({ fetchPage, maxJobs: 1 })

  assert.deepEqual(jobs.map(job => job.jobId), ['101'])
  assert.equal(jobs.nativeCollectionEvidence.configuredBoardScope.scopedIndiaPostCount, 1)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.indiaFacetCount, null)
})

test('a changed department roster cannot carry forward an opening-only Clumio role or a scoped zero', async () => {
  const { urls, fetchPage } = replay({ changeDepartment: true })
  const jobs = await createCommvaultClumioScraper().run({ fetchPage })
  assert.deepEqual(jobs.map(job => job.jobId), ['303'])
  assert.equal(urls.filter(url => url === nativeRole(101)).length, 2)
  assert.equal(jobs.nativeCollectionEvidence.departmentScope.complete, false)
  assert.equal(jobs.nativeCollectionEvidence.departmentScope.scopedIndiaPostCount, null)
  assert.equal(jobs.nativeCollectionEvidence.configuredBoardScope.complete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('an unchecked parent role leaves Clumio board coverage incomplete', async () => {
  const { fetchPage } = replay({ unavailableClosingRole: corporateRole(202) })
  const jobs = await createCommvaultClumioScraper().run({ fetchPage })

  assert.deepEqual(jobs.map(job => job.jobId), ['101', '303'])
  assert.equal(jobs.nativeCollectionEvidence.departmentScope.complete, true)
  assert.equal(jobs.nativeCollectionEvidence.configuredBoardScope.complete, false)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('a rate-limited native department read holds the host and leaves vacancy totals unknown', async () => {
  const { urls, fetchPage } = replay({ denyDepartments: true })
  const jobs = await createCommvaultClumioScraper().run({ fetchPage })
  assert.deepEqual(urls.slice(urls.indexOf(departmentURL) + 1), [primaryURL])
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('explicit audit observers continue to receive paired role details for the full parent roster', async () => {
  const { urls, fetchPage } = replay()
  const audits = []
  const jobs = await createCommvaultClumioScraper().run({ fetchPage, onAudit: audit => { audits.push(audit) } })
  assert.deepEqual(jobs.map(job => job.jobId), ['101', '303'])
  assert.equal(audits[0].observationHistory.length, 3)
  assert.equal(urls.filter(url => url === nativeRole(202)).length, 2)
  assert.equal(urls.includes(departmentURL), false)
})
