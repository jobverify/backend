import assert from 'node:assert/strict'
import test from 'node:test'
import { CONTACT_URL, projectUnbxdRole } from '../../scraper/unbxd/currentBoard.js'
import { run } from '../../scraper/unbxd/script.js'
import { analyzePublishableJobs } from '../utils/publishableJobMetrics.js'

const verifiedAt = '2026-12-30T16:16:25.604Z'
const publishedOn = '2026-11-02T08:51:46.502Z'

const role = () => ({
  jobId: '1076', title: 'L3 Ops Engineer',
  listingRecord: { buName: 'Unbxd', location: 'Bengaluru', employmentType: 'full-time', approvedOn: '2026-11-01' },
  detailRecord: {
    locationList: [{ office: 'Bengaluru', address: '377, 1st Floor, 5th Main Rd, Sector 6, HSR Layout, Bengaluru, Karnataka 560102' }],
    jdDisplay: '<p><strong>About Netcore Unbxd</strong></p><p>Maintain production services and investigate incidents.</p>',
  },
})

test('Unbxd preserves exact dates and authored descriptions without offering the board as an application URL', () => {
  const job = projectUnbxdRole(role(), { 1076: [publishedOn] }, verifiedAt)
  assert.equal(job.country, 'India')
  assert.equal(job.location, 'Bengaluru, Karnataka, India')
  assert.equal(job.postingDate, publishedOn)
  assert.match(job.jobDescription, /Maintain production services/)
  assert.equal(job.applyUrl, null)
  assert.equal(job.sourceUrl, null)
  assert.equal(job.lifecycleCleanupAllowed, false)
  const results = analyzePublishableJobs([job], { now: verifiedAt })
  assert.equal(results.indiaJobs.length, 1)
  assert.equal(results.eligibleJobs.length, 0)
  assert.equal(results.filterCounts.invalidUrl, 1)
})

test('Unbxd leaves the publication date unset when the native history has multiple events or is unavailable', () => {
  const dates = ['2026-10-04T00:00:00Z', publishedOn]
  const repeated = projectUnbxdRole(role(), { 1076: dates }, verifiedAt)
  assert.equal(repeated.postingDate, null)
  assert.deepEqual(repeated.nativePublicationDates, dates)
  assert.equal(projectUnbxdRole(role(), null, verifiedAt).postingDate, null)
})

test('Unbxd holds another business unit, unrecognized employer text and conflicting native worksites', () => {
  const otherUnit = role()
  otherUnit.listingRecord.buName = 'Netcore'
  const otherEmployer = role()
  otherEmployer.detailRecord.jdDisplay = '<p>Experience with the Unbxd product preferred.</p>'
  const otherOffice = role()
  otherOffice.detailRecord.locationList[0].address = 'Other Bengaluru street'
  const countryConflict = role()
  countryConflict.detailRecord.countryCode = 'US'
  for (const candidate of [otherUnit, otherEmployer, otherOffice, countryConflict]) {
    assert.equal(projectUnbxdRole(candidate, null, verifiedAt), null)
  }
})

test('Unbxd does not read the parent roster when the company country corroboration is absent', async () => {
  const requested = []
  await assert.rejects(run({ fetchPage: async url => {
    requested.push(url)
    return { status: 200, url, html: `<link rel="canonical" href="${CONTACT_URL}"><h3>Bengaluru</h3>` }
  } }), /no longer corroborates/)
  assert.deepEqual(requested, [CONTACT_URL])
})
