import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { run } from './script.js'
import { PORTAL } from './currentPortal.js'

const company = 'TekFriday Processing Solutions'
const origin = 'https://tekfriday.zohorecruit.in'
const api = `${origin}/recruit/v2/public/Job_Openings`
const query = '?source=CareerSite&pagename=Careers'
const listing = `${api}${query}`
const id = '153081000008311017'
const closedId = '153081000005470042'
const roleURL = `${PORTAL}/${id}/SQL-Server-Developer?source=CareerSite`
const applyURL = `${PORTAL}/${id}/SQL-Server-Developer?$apply=true&source=CareerSite`
const detailURL = `${api}/${id}${query}`
const row = { id, Posting_Title: 'SQL Server Developer', Country: 'India', City: 'Hyderabad', Publish: true,
  Is_Locked: false, Date_Opened: '12/11/2026', Job_Description: 'Truncated description…', $url: roleURL }
const filled = { ...row, id: closedId, Posting_Title: 'UI Designer', Publish: false, Is_Locked: true,
  $url: `${PORTAL}/${closedId}/UI-Designer?source=CareerSite` }
const description = 'Build SQL Server queries and maintain database objects. Document validation results with the engineering team.'

function input(id, value) {
  const escaped = JSON.stringify(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  return `<input type="hidden" id="${id}" value="${escaped}">`
}

function fixture({ website = 'https://www.tekfriday.com/', visibleEmployer = company, changedDetail = false } = {}) {
  const meta = { org_info: { id: '153081000000306516', company_name: company, website, type: 'internal', hide_company_name: false },
    page_id: '153081000000306666', list_url: PORTAL, page_name: 'Careers', source: 'CareerSite', employee_portal: false,
    date_format: 'MM/dd/yyyy' }
  const page = `<meta property="og:site_name" content="${visibleEmployer}"><meta property="og:url" content="${PORTAL}">` +
    input('meta', meta) + input('jobs', [row, filled])
  const detail = { ...row, State: 'Telangana', Date_Opened: '2026-12-11', $appy_url: applyURL,
    Job_Description: `<p>${description}</p>`, Remote_Job: false, Work_Experience: '0-1 year' }
  const listingPayload = { code: 'success', data: [row, filled], info: { page_name: 'Careers' } }
  const calls = []
  const options = { now: '2026-12-30T10:00:00.000Z', fetchImpl: async (url, init) => {
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    const reread = calls.includes(url)
    calls.push(url)
    let content, type
    if (url === PORTAL) { content = page; type = 'text/html' }
    else {
      assert.ok([listing, detailURL].includes(url), `Unexpected public read ${url}`)
      const detailRecord = reread && changedDetail ? { ...detail, Job_Description: '<p>Updated duties.</p>' } : detail
      content = JSON.stringify(url === listing ? listingPayload : { code: 'success', data: [detailRecord] })
      type = 'application/json'
    }
    return Object.defineProperty(new Response(content, { headers: { 'content-type': type } }), 'url', { value: url })
  } }
  return { calls, options }
}

test('uses the exact hosted TekFriday tenant, skips filled jobs and retains full native details and their source date', async () => {
  const { calls, options } = fixture()
  const jobs = await run(options)

  assert.deepEqual(jobs.map(job => job.jobId), [id])
  assert.equal(jobs[0].postingDate, '2026-12-11')
  assert.equal(jobs[0].sourceDescription, description)
  assert.equal(jobs[0].location, 'Hyderabad, Telangana, India')
  assert.equal(jobs[0].applyUrl, applyURL)
  assert.equal(jobs[0].remoteStatus, null)
  assert.equal(jobs.nativeCollectionEvidence.inactiveCount, 1)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(calls.filter(url => url === detailURL).length, 2)
  assert.equal(calls.filter(url => url === PORTAL).length, 2)
})

test('rejects a hosted board that no longer identifies the reviewed TekFriday employer', async () => {
  for (const changes of [{ website: 'https://another.example/' }, { visibleEmployer: 'Other Employer' }]) {
    const { calls, options } = fixture(changes)
    await assert.rejects(run(options), /employer\/organization|publisher changed/)
    assert.deepEqual(calls, [PORTAL])
  }
})

test('withholds inventory when full role criteria change during the closing read', async () => {
  const { options } = fixture({ changedDetail: true })
  await assert.rejects(run(options), /full native role changed/)
})
