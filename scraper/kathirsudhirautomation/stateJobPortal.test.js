import assert from 'node:assert/strict'
import test from 'node:test'
import { analyzePublishableJobs } from '../../scraper-support/utils/publishableJobMetrics.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { collectStateJobPortal, EMPLOYER_PROFILE, EMPLOYER_ROSTER, withStateJobPortalEvidence } from './stateJobPortal.js'

const employer = 'KATHIR SUDHIR AUTOMATION SOLUTIONS'
const title = 'Sales & Business Development Executive'
const currentId = '26122103401810382'
const origin = new URL(EMPLOYER_PROFILE).origin
const roleUrl = id => origin + '/candidate/Home/ca_jobfair_single/' + id
const now = '2027-01-01T08:00:00.000Z'
const page = body => '<title>Online Job Portal</title>' + body +
  '<footer><p>Department Of Employment And Training, Old Alandur Road, Guindy, Chennai-32.</p></footer>'
const employerProfile = page('<h1>' + employer + '</h1><a href="www.kathirsudhirautomation.com">www.kathirsudhirautomation.com</a>')
const card = (id, label, closes) => '<div class="row"><h4><a href="' + roleUrl(id) + '">' + label + '</a></h4>' +
  '<div><a href="' + EMPLOYER_ROSTER + '">' + employer + '</a></div>' +
  '<div class="companyName">Posted Date : 01-09-2020 | Open Until : ' + closes + '</div>' +
  '<span>15,000 - 25,000 | Chennai | Electronics &amp; Hardware</span></div>'
const roster = page('<h3>Job Posted By ' + employer + ' Jobs</h3><div>Showing Results 1 to 2 of 2 Entries</div>' +
  card(currentId, title, '15-01-2027') + card('26120302305510316', 'Digital Marketing Executive', '31-12-2026'))

const role = page('<div class="jobinfo"><h2>Sales &amp; Business Development Executive</h2>' +
  '<div class="location">15,000 - 25,000 | Chennai</div><div class="location">Kattupakkam</div>' +
  '<a href="' + EMPLOYER_PROFILE + '">' + employer + '</a><a href="' + EMPLOYER_ROSTER + '">Posted Jobs Count : 2</a>' +
  '<div class="ptext">Open Until : 15-01-2027</div></div>' +
  '<a class="btn applybuttoon" onclick="jobapplylogin()">Apply Job</a>' +
  '<div class="job-header"><h4>Description</h4><p>Identify new customers and business opportunities, coordinate quotations ' +
  'with the project team, and follow up with customers and logistics on delivery.</p></div>')

function fixture({ changedRoster = roster, profile = employerProfile, rolePage = role } = {}) {
  const reads = []
  let rosterReads = 0
  return { reads, fetchImpl: async (url, options) => {
    reads.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.credentials, 'omit')
    const html = url === EMPLOYER_PROFILE ? profile : url === EMPLOYER_ROSTER ? (++rosterReads > 1 ? changedRoster : roster)
      : url === roleUrl(currentId) ? rolePage : null
    assert.ok(html, 'Unexpected public read ' + url)
    const response = new Response(html, { headers: { 'Content-Type': 'text/html; charset=UTF-8' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }
}

test('state employer roster returns the current Chennai role and preserves the published posting day', async () => {
  const { fetchImpl, reads } = fixture()
  const result = await collectStateJobPortal({ fetchImpl, now })
  assert.deepEqual(reads, [EMPLOYER_PROFILE, EMPLOYER_ROSTER, roleUrl(currentId), EMPLOYER_ROSTER, EMPLOYER_PROFILE])
  assert.equal(result.proof.advertisedPostings, 2)
  assert.equal(result.proof.endedPostings, 1)
  assert.equal(result.proof.closingRosterMatched, true)
  const jobs = withStateJobPortalEvidence([], result)
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].location, 'Chennai, Tamil Nadu, India')
  assert.equal(jobs[0].postingDate, '2020-09-01')
  assert.equal(jobs[0].closingDate, '2027-01-15T18:30:00.000Z')
  assert.equal(jobs[0].applyUrl, roleUrl(currentId))
  assert.equal(jobs[0].nativeApplicationRequiresLogin, true)
  const publication = analyzePublishableJobs(jobs, { now })
  assert.equal(publication.eligibleJobs.length, 0)
  assert.equal(publication.filterCounts.excludedTitle, 1)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('a mismatched role date, employer registration, or closing roster prevents qualification', async () => {
  await assert.rejects(collectStateJobPortal({ ...fixture({ rolePage: role.replace('15-01-2027', '31-01-2027') }), now }), /closing day changed/)
  await assert.rejects(collectStateJobPortal({ ...fixture({ profile: employerProfile.replaceAll('kathirsudhirautomation.com', 'another-company.com') }), now }),
    /registered employer website/)
  await assert.rejects(collectStateJobPortal({ ...fixture({ changedRoster: roster.replace('15-01-2027', '31-01-2027') }), now }), /roster changed/)
})
