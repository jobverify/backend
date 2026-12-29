import assert from 'node:assert/strict'
import test from 'node:test'
import { ELASTIC_RUN_CATALOG as provider } from '../../scraper/elasticrun/catalog.js'
import { run } from '../../scraper/elasticrun/script.js'
import { PEOPLESTRONG_NATIVE_PARTS } from '../shared/peopleStrongNativePair20261027.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

const { careersPageUrl: careers, jobListingsUrl: portal, portalOrigin: origin, jobsApiUrl: roster } = provider
const api = origin + '/api/cp/rest/altone/cp/'
const tenant = api + 'urlinfo'
const main = origin + '/main-TEST.js'
const chunk = origin + '/chunk-Test.js'
const code = 'ELA/TEST/1234'
const role = origin + '/job/detail/ELA_TEST_1234'
const detail = api + 'job/ELA_TEST_1234/v2?part=' + PEOPLESTRONG_NATIVE_PARTS + '&isReqId=false'
const organization = api + 'job/organizationDetails?jobCode=' + code
const title = 'Executive - Ground Operations'
const ownerHtml = '<title>Careers | ElasticRun</title><link rel="canonical" href="' + careers + '">'
  + '<a href="' + portal + '">Explore Open Roles</a>'
const shell = '<title>Candidate Portal</title><base href="/">'
  + '<app-root data-testid="src-index-app-root-page-1"></app-root><script type="module" src="main-TEST.js"></script>'
const program = [
  'path:`job`,loadChildren:()=>import(`./chunk-Test.js`)',
  '/api/cp/rest/altone/cp/', 'this.http.get(this.orgUrl+`urlinfo`)',
  'this.makePostReq(`jobs/v1?offset=`+t)', 'this.offset=0,this.limit=45',
  'this.makeGetReq(`job/`+t+`/v2?part=`+r+`&isReqId=`+o)',
  'this.makeGetReq(`job/organizationDetails?jobCode=`+t)', 'getjobOrgDetails(this.requisition.requisitionCode)',
].join('\n')
const roleProgram = 'path:`detail/:reqCode`,getJobDetails(this.requisitionCode,`' + PEOPLESTRONG_NATIVE_PARTS + '`)'
const listing = {
  jobCode: code, jobTitle: title, jobDetailUrl: role, openings: 1, expRange: '0-1 years',
  organizationUnitComplete: 'Elasticrun>NTEx Transportation Services Pvt Ltd>Ground Operations',
  locationHierarchyComplete: 'A>Maharashtra>Mumbai>Mumbai', locationHierarchy: 'Mumbai',
  jobPostedDate: '2026-12-28', jobClosureDate: '2027-01-31',
}
const record = {
  requisitionCode: code, requisitionId: '1234', jobTitle: title, requisitionStatus: 'OPEN', worksiteID: '5678',
  organizationUnitComplete: listing.organizationUnitComplete, locationHierarchyComplete: listing.locationHierarchyComplete,
  joiningLocation: 'Mumbai', employmentType: 'Full Time Employee (FTE)',
  CandidatePortalStartDate: '2026-12-28 00:00:00.0', CandidatePortalEndDate: '2027-01-31 00:00:00.0',
  jobDescription: '<p>Job Title: Executive - Ground Operations</p><p>No. of Vacancies: 1</p>'
    + '<p>Coordinate ground operations, review deliveries and document exception reports.</p>',
}
const hierarchy = (orgUnitType, orgUnitName) => ({ orgUnitType, orgUnitName })
const org = {
  orgUnitHierarchy: [hierarchy('Company', 'Elasticrun'), hierarchy('Legal Entity', 'NTEx Transportation Services Pvt Ltd'),
    hierarchy('Department', 'Ground Operations')],
  workSiteHierarchy: [hierarchy('Base Location Name', 'Mumbai'), hierarchy('District', 'Mumbai'),
    hierarchy('State', 'Maharashtra'), hierarchy('Location Category', 'A')],
}
const payload = (response, fields = {}) => ({ messageCode: { code: 200, messages: 'success' }, response, ...fields })
const packet = (url, body, status = 200, type = 'text/html') => ({ url, body, status, type, method: 'GET' })
const json = (url, body, method = 'GET') => ({ ...packet(url, JSON.stringify(body), 200, 'application/json'), method })
const prefix = [packet(careers, ownerHtml), packet(portal, shell, 404), packet(main, program, 200, 'application/javascript'),
  json(tenant, payload({ url: 'elasticruncareers.peoplestrong.com', title: '' }))]
const rowPage = json(roster, payload([listing], { totalRecords: 1 }), 'POST')
const blankPage = json(roster, payload(null, { totalRecords: 0 }), 'POST')
const full = (roleData = record, worksite = org) => [...prefix, rowPage, rowPage,
  packet(role, shell), packet(chunk, roleProgram, 200, 'application/javascript'),
  json(detail, payload(roleData)), json(organization, payload(worksite))]

function closedWorld(packets) {
  let calls = 0
  return {
    async fetchImpl(url, request) {
      const next = packets[calls++]
      assert.equal(url, next?.url)
      assert.equal(request.method, next.method)
      assert.equal(request.body, request.method === 'POST' ? '{}' : undefined)
      assert.equal(request.redirect, 'manual')
      assert.equal(request.credentials, 'omit')
      const response = new Response(next.body, { status: next.status, headers: { 'content-type': next.type } })
      Object.defineProperty(response, 'url', { value: next.url })
      return response
    },
    assertComplete() { assert.equal(calls, packets.length) },
  }
}

test('ElasticRun returns a matched native posting with exact typed Mumbai and Maharashtra worksite evidence', async () => {
  const transport = closedWorld(full())
  const jobs = await run({ fetchImpl: transport.fetchImpl })
  transport.assertComplete()
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].sourceCountryEvidence.nativeCountry, null)
  assert.equal(jobs[0].sourceCountryEvidence.method, 'native-role-district-and-state')
  assert.equal(jobs[0].sourceUrl, role)
  assert.equal(jobs[0].legalEmployer, 'NTEx Transportation Services Pvt Ltd')
  assert.equal(jobs.nativeCollectionEvidence.companyWideTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('ElasticRun keeps native posting evidence and withholds a mismatched description', async () => {
  const transport = closedWorld(full({ ...record, jobDescription: '<p>Job Title: Field Executive</p><p>No. of Vacancies: 20</p>' }))
  const jobs = await run({ fetchImpl: transport.fetchImpl })
  transport.assertComplete()
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.verifiedOpenIndia, 1)
  assert.equal(jobs.nativeCollectionEvidence.roles[0].descriptionStatus, 'conflicting-posting-description')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('ElasticRun requires matching requisition worksite locality before qualifying India', async () => {
  const wrongDistrict = org.workSiteHierarchy.map(row => row.orgUnitType === 'District' ? hierarchy('District', 'Thane') : row)
  const transport = closedWorld(full(record, { ...org, workSiteHierarchy: wrongDistrict }))
  const jobs = await run({ fetchImpl: transport.fetchImpl })
  transport.assertComplete()
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.roles[0].country, null)
  assert.equal(jobs.nativeCollectionEvidence.verifiedOpenIndia, 0)
})

test('ElasticRun does not follow a portal reference inside an inactive careers script', async () => {
  const broken = '<title>Careers | ElasticRun</title><link rel="canonical" href="' + careers + '">'
    + '<script type="application/json">{"anchor":"<a href=\'' + portal + '\'>Explore Open Roles</a>"}</script>'
  const transport = closedWorld([packet(careers, broken)])
  await assert.rejects(run({ fetchImpl: transport.fetchImpl }), /official careers delegation changed/)
  transport.assertComplete()
})

test('ElasticRun stops at an actual HTTP 403 on the employer-declared portal', async () => {
  const transport = closedWorld([prefix[0], packet(portal, '<title>Access Denied</title>', 403)])
  await assert.rejects(run({ fetchImpl: transport.fetchImpl }), error => error.status === 403
    && error.abortRetries === true && error.failureKind === 'blocked_or_access_denied')
  transport.assertComplete()
})

test('ElasticRun holds unstable tenant coverage and verifies a stable empty configured board', async () => {
  const unstable = closedWorld([...prefix, rowPage, blankPage])
  const uncertain = await run({ fetchImpl: unstable.fetchImpl })
  unstable.assertComplete()
  assert.equal(uncertain.nativeCollectionEvidence.configuredBoardRoleCount, null)
  assert.equal(readInventoryEvidence(uncertain).status, 'coverage-gap')

  const stable = closedWorld([...prefix, blankPage, blankPage])
  const empty = await run({ fetchImpl: stable.fetchImpl })
  stable.assertComplete()
  assert.equal(readInventoryEvidence(empty).status, 'verified-empty')
  assert.equal(empty.nativeCollectionEvidence.configuredBoardRoleCount, 0)
  assert.equal(empty.nativeCollectionEvidence.companyWideTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(empty), true)
})
