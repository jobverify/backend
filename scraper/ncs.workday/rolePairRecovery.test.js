import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createNcsPublicApiPacer, ncsIndiaInventoryEvidence, reconcileNCSRoleBatches } from './nativeCurrent.js'

const now = '2026-12-30T11:00:00.000Z'
const createdDate = Date.parse('2026-12-29T08:00:00.000Z')
const city = 'Pune, Maharashtra, India'
const description = '<p>Maintain reporting pipelines, validate incoming records and document deployment checks.</p>'
const custom = { responseStatus: 'SUCCESS', responseCode: 200, reponseObject: { customDetails: {} } }

function fixture() {
 const records = new Map()
 const rows = Array.from({ length: 9 }, (_, offset) => {
  const id = offset + 1
  const row = {
   id, jobCode: 1000 + id, jobUrl: `fixture-engineer-${id}`, jobTitle: `Fixture Engineer ${id}`, companyId: 15955,
   status: 1, displayStatus: 'Open', requisitionStatus: 'A', privateJobShare: 'N', jobVisibiltyLevel: 'E',
   departmentName: 'Engineering', departmentId: 10, designation: 'Engineer', referenceNumber: `NCS-${id}`,
   location: city, minYrsOfExperience: '3', maxYrsOfExperience: '5', skillSet: 'Data engineering',
   createdDate, createDate: '29-Dec-2026',
  }
  const detail = {
   id, jobCode: row.jobCode, jobUrl: row.jobUrl, jobTitle: row.jobTitle, companyId: row.companyId, status: row.status,
   privateJobShare: row.privateJobShare, jobVisibiltyLevel: row.jobVisibiltyLevel,
   companyName: null, departmentName: row.departmentName, departmentId: row.departmentId,
   department: { id: row.departmentId, departmentName: row.departmentName, companyId: row.companyId },
   designation: row.designation, referenceNumber: row.referenceNumber,
   location: row.location, locationDisplayForManageJobs: row.location, locationSeparatedbySlash: row.location,
   minYrsOfExperience: row.minYrsOfExperience, maxYrsOfExperience: row.maxYrsOfExperience,
   skillSet: row.skillSet, createdDate, createDate: row.createDate, longDescription: description, role: '',
   jobConfigurationData: {
    Description: description, Location: row.location, Department: row.departmentName,
    Designation: row.designation, 'Skills Required': row.skillSet, 'Years Of Exp': '3 to 5 years', 'Posted On': String(createdDate),
   },
   isModifiedDateConfiguredForCareerSiteView: false, modifiedDateConfiguredForCareerSiteView: false,
   startDate: null, endtDate: null,
  }
  records.set(String(id), { detail, custom })
  return { id: String(id), nativeOpeningRow: { _id: String(id), _source: row }, qualificationIssues: [] }
 })
 const read = async row => structuredClone(records.get(row._id))
 return { rows, read }
}

const denial = Object.assign(new Error('NCS native HTTP 403'), {
 failureKind: 'blocked_or_access_denied', httpStatus: 403,
 cause: { requestUrl: 'https://public.zwayam.com/requisition_service/getReqFieldsForCareersSite/5/15955' },
})

test('NCS certifies the India board when every advertised posting has reconciled role details', () => {
 const evidence = ncsIndiaInventoryEvidence({ advertisedPostings: 29, verifiedPostings: 29, closingReconciled: true, featuredPostings: 6 })
 assert.deepEqual(evidence, { status: 'complete-inventory', listingComplete: true, reportedTotal: 29, indiaFacetCount: 29 })
})

test('NCS holds board totals when a role is unqualified, closing fails, or featured roles contradict an empty count', () => {
 const scenarios = [
  { advertisedPostings: 29, verifiedPostings: 28, closingReconciled: true, featuredPostings: 6 },
  { advertisedPostings: 29, verifiedPostings: 29, closingReconciled: false, featuredPostings: 6 },
  { advertisedPostings: 0, verifiedPostings: 0, closingReconciled: true, featuredPostings: 6 },
 ]
 for (const scenario of scenarios) {
  assert.deepEqual(ncsIndiaInventoryEvidence(scenario), {
   status: 'coverage-gap', listingComplete: false, reportedTotal: null, indiaFacetCount: null,
  })
 }
})

test('NCS verifies a reconciled empty board with an empty publisher role list', () => {
 const evidence = ncsIndiaInventoryEvidence({ advertisedPostings: 0, verifiedPostings: 0, closingReconciled: true, featuredPostings: 0 })
 assert.deepEqual(evidence, { status: 'verified-empty', listingComplete: true, reportedTotal: 0, indiaFacetCount: 0 })
})

test('NCS separates queued public API starts by the configured interval', async () => {
 const interval = 24
 const pace = createNcsPublicApiPacer(interval, { signal: new AbortController().signal, checkAccess() {} })
 const starts = await Promise.all(Array.from({ length: 4 }, async () => {
  await pace()
  return performance.now()
 }))
 assert.ok(starts.slice(1).every((value, index) => value - starts[index] >= interval - 2), String(starts))
})

test('NCS checks a public denial again before releasing a waiting request', async () => {
 let denied = false
 const pace = createNcsPublicApiPacer(50, { signal: new AbortController().signal,
  checkAccess() { if (denied) throw denial } })
 await pace()
 const firstQueued = assert.rejects(pace(), error => error === denial)
 const secondQueued = assert.rejects(pace(), error => error === denial)
 await delay(5)
 denied = true
 await Promise.all([firstQueued, secondQueued])
})

test('NCS reconciles a generic All Departments label using independently matching native department fields', async () => {
 const { rows, read } = fixture()
 const reviewed = rows[0]
 const native = reviewed.nativeOpeningRow._source
 const departmentCode = 'ncsi.NCS.Engineering'
 Object.assign(native, { departmentName: 'All Departments', DepartmentName: 'Engineering', deptFullCode: departmentCode })
 await reconcileNCSRoleBatches([reviewed], async row => {
  const data = await read(row)
  data.detail.department.departmentFullcode = departmentCode
  return data
 }, { now })

 assert.equal(reviewed.roleDetailsReconciled, true)
 assert.deepEqual(reviewed.qualificationIssues, [])
 assert.equal(reviewed.nativeOpeningRow._source.departmentName, 'All Departments')
 assert.equal(reviewed.nativeOpeningRecord.departmentName, 'Engineering')
})

test('NCS holds department differences without matching native name, ID and full code', async () => {
 const departmentCode = 'ncsi.NCS.Engineering'
 for (const changes of [
  { departmentId: 99 }, { DepartmentName: 'Marketing' }, { deptFullCode: '' },
  { deptFullCode: 'ncsi.NCS.Other' }, { departmentName: 'Marketing' },
 ]) {
  const { rows, read } = fixture()
  const reviewed = rows[0]
  Object.assign(reviewed.nativeOpeningRow._source, {
   departmentName: 'All Departments', DepartmentName: 'Engineering', deptFullCode: departmentCode, ...changes,
  })
  await reconcileNCSRoleBatches([reviewed], async row => {
   const data = await read(row)
   data.detail.department.departmentFullcode = departmentCode
   return data
  }, { now })

  assert.ok(reviewed.qualificationIssues.includes('detail:employer-or-department-contradiction'), JSON.stringify(changes))
 }
})

test('NCS accepts public L visibility with matching open listing and detail records', async () => {
 const cases = [
  { label: 'public L', listing: {}, detail: {}, issues: [] },
  { label: 'unverified visibility', listing: { jobVisibiltyLevel: 'P' }, detail: { jobVisibiltyLevel: 'P' }, issues: ['listing:public-status-changed'] },
  { label: 'mismatched visibility', listing: {}, detail: { jobVisibiltyLevel: 'E' }, issues: ['detail:public-status-contradiction'] },
  { label: 'private L', listing: { privateJobShare: 'Y' }, detail: { privateJobShare: 'Y' }, issues: ['listing:public-status-changed', 'detail:public-status-contradiction'] },
  { label: 'closed L', listing: { displayStatus: 'Closed' }, detail: {}, issues: ['listing:public-status-changed'] },
 ]
 for (const { label, listing, detail, issues } of cases) {
  const { rows, read } = fixture()
  const reviewed = rows[0]
  Object.assign(reviewed.nativeOpeningRow._source, { jobVisibiltyLevel: 'L', ...listing })
  await reconcileNCSRoleBatches([reviewed], async row => {
   const data = await read(row)
   Object.assign(data.detail, { jobVisibiltyLevel: 'L', ...detail })
   return data
  }, { now })

  assert.deepEqual(reviewed.qualificationIssues, issues, label)
 }
})

test('a late access denial keeps matched role pairs and stops before requesting the next batch', async () => {
 const { rows, read } = fixture()
 const calls = []
 const interrupted = await reconcileNCSRoleBatches(rows, async row => {
  calls.push(row._id)
  if (Number(row._id) > 4) throw denial
  return read(row)
 }, { now })

 assert.deepEqual(interrupted, { kind: 'blocked_or_access_denied', status: 403, requestUrl: denial.cause.requestUrl })
 assert.deepEqual(rows.filter(row => row.roleDetailsReconciled).map(row => row.id), ['1', '2', '3', '4'])
 for (const row of rows.slice(0, 4)) {
  assert.deepEqual(row.qualificationIssues, [])
  assert.deepEqual(row.nativeClosingRecord, row.nativeOpeningRecord)
  assert.deepEqual(row.nativeClosingCustomCriteria, row.nativeOpeningCustomCriteria)
  assert.equal(calls.filter(id => id === row.id).length, 2)
 }
 assert.ok(!calls.includes('9'))
})

test('an access denial before the first complete role pair remains an error', async () => {
 const { rows } = fixture()
 const calls = []
 await assert.rejects(reconcileNCSRoleBatches(rows, async row => {
  calls.push(row._id)
  throw denial
 }, { now }), error => error === denial)
 assert.equal(rows.some(row => row.roleDetailsReconciled), false)
 assert.deepEqual(calls, ['1', '2', '3', '4'])
})

test('a contradictory closing role still fails when another role is denied in the same batch', async () => {
 const { rows, read } = fixture()
 const attempts = new Map()
 await assert.rejects(reconcileNCSRoleBatches(rows, async row => {
  if (row._id === '5') throw denial
  const count = (attempts.get(row._id) ?? 0) + 1
  attempts.set(row._id, count)
  const data = await read(row)
  if (row._id === '6' && count === 2) data.detail.jobTitle = 'Changed role'
  return data
 }, { now }), /full role\/custom criteria changed/)
 assert.equal(rows[5].roleDetailsReconciled, undefined)
 assert.ok(!attempts.has('9'))
})
