import test from 'node:test'
import assert from 'node:assert/strict'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { generateFingerprint } from '../../scraper-support/utils/applicationIdentity.js'
import { CAREERS } from './currentCareers.js'
import { run } from './script.js'

const host = 'https://loginv2.brigosha.com'
const site = 'https://www.brigosha.com'
const listing = `${host}/hiring-poc/allJobs?page=1&limit=30`
const detailURL = id => `${host}/hiring-publicapi/v2/job-description?jobId=${id}`
const rolePage = id => `${CAREERS}job-description/${id}/`
const file = id => `${site}/description/01234567-1245-4789-8912-1234567890${id}.undefined`
const asset = '/_next/static/chunks/123abcd.js'
const page = `<title>Join Us | brigosha Technologies</title><script src="${asset}"></script>`
const client = ['baseURL:"https://loginv2.brigosha.com/"', 'GET_JOBS:"hiring-poc/allJobs?page=1"',
  'GET_JOB_BY_ID:"hiring-publicapi/v2/job-description"', 'apiGet)(i.endpoints.GET_JOBS,{limit:30})',
  'push("/join-us/job-description/".concat(e))', 'getJobDescription)({id:z})', 'Q.descriptionFile||Q.file',
  'push("/join-us/application-form")', 'updateJobId', 'submitJoinUsForm)({data:{...h,jobId:e}})'].join('\n')
const summary = 'Design and maintain the platform integration. Document technical requirements and review implementation changes with the embedded systems team.'
const local = { id: 21, title: 'Systems Engineer ', location: ['Bangalore', 'Pune'], experience: '3-6 Years',
  educationalQualification: 'Engineering degree' }
const second = { id: 22, title: 'Embedded Engineer', location: ['Hyderabad'], experience: '2-4 Years' }
const roster = [local, second]

function detail(row, active = true) {
  return { id: row.id, jobId: row.id, title: row.title, status: active ? 'Active' : 'Closed', disable: false,
    descriptionFile: file(row.id), location: row.location.map((name, index) => ({ id: index + 1, name, india: true })) }
}

function fixture({ closeSecond = false, corruptFile = false } = {}) {
  const calls = [], responses = new Map([
    [CAREERS, ['text/html', page]], [rolePage(21), ['text/html', page]],
    [`${CAREERS}application-form/`, ['text/html', page]], [`${site}${asset}`, ['text/javascript', client]],
    [listing, ['application/json', JSON.stringify({ jobs: { items: roster,
      meta: { totalItems: 2, itemCount: 2, itemsPerPage: '30', totalPage: 1, currentPage: '1' } } })]],
    [detailURL(21), ['application/json', JSON.stringify(detail(local))]],
    [detailURL(22), ['application/json', JSON.stringify(detail(second))]],
    [file(21), ['application/pdf', '%PDF-1.7 fixture']], [file(22), ['application/pdf', '%PDF-1.7 fixture']],
  ])
  const fetchImpl = async (url, init) => {
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.ok(responses.has(url), `Unexpected public read ${url}`)
    const [type, original] = responses.get(url)
    const body = url === file(22) && corruptFile ? 'Missing description file'
      : url === detailURL(22) && closeSecond && calls.includes(url) ? JSON.stringify(detail(second, false)) : original
    calls.push(url)
    return Object.defineProperty(new Response(body, { headers: { 'content-type': type } }), 'url', { value: url })
  }
  return { calls, options: { fetchImpl, requestIntervalMs: 0, now: '2026-12-30T10:00:00.000Z',
    extractPdfText: async file => { assert.equal(file.subarray(0, 5).toString(), '%PDF-'); return summary } } }
}

test('qualifies the native roster, typed India worksites, PDF details and dedicated application entry pages', async () => {
  const { calls, options } = fixture()
  const jobs = await run(options)

  assert.deepEqual(jobs.map(job => job.jobId), ['21', '22'])
  assert.deepEqual(jobs[0].locations, ['Bangalore, India', 'Pune, India'])
  assert.equal(jobs[0].city, null)
  assert.equal(jobs[1].city, 'Hyderabad')
  assert.equal(jobs[1].applyUrl, rolePage(22))
  assert.equal(jobs[1].sourceDescription, summary)
  assert.equal(jobs[1].postingDate, null)
  assert.equal(new Set(jobs.map(generateFingerprint)).size, 2)
  assert.equal(calls.filter(url => url === listing).length, 2)
  assert.equal(calls.filter(url => url === detailURL(22)).length, 2)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('withholds a role that closes during the paired collection', async () => {
  const jobs = await run(fixture({ closeSecond: true }).options)
  assert.deepEqual(jobs.map(job => job.jobId), ['21'])
  assert.equal(jobs.nativeCollectionEvidence.holds[0].id, 22)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('withholds a non-PDF response even when the role advertises a PDF content type', async () => {
  const jobs = await run(fixture({ corruptFile: true }).options)
  assert.deepEqual(jobs.map(job => job.jobId), ['21'])
  assert.match(jobs.nativeCollectionEvidence.holds[0].reason, /not a PDF document/)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('retains a complete PDF whose publisher supplies only a brief skills requirement', async () => {
  const { options } = fixture()
  const shortDescription = 'Need 6+ years ABAP HANA +RAP'
  const jobs = await run({ ...options, extractPdfText: async () => shortDescription })
  assert.equal(jobs.length, 2)
  assert.equal(jobs[0].sourceDescription, shortDescription)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
})
