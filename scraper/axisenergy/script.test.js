import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

import {
  CAREER_PAGE_URL,
  createAxisEnergyScraper,
  extractListings,
  pageIndicatesJobs,
} from './script.js'

const listingsHtml = `
<title>Career - Axis Energy</title>
<h2>Interested to join Axis</h2>
<h2>Current Opening's</h2>
<div class="job-listing">
  <div class="job-header">
    <div class="job-title">Manager&ndash; Electrical Engineering</div>
    <button class="view-button">View Details</button>
  </div>
  <div class="job-details">
    <p><strong>Position:</strong> Manager &ndash; Electrical Engineering</p>
    <p><strong>Location:</strong> Hyderabad</p>
    <p><strong>Reporting to:</strong> Head &ndash; Electrical Engineering</p>
    <p><strong>Qualification &amp; Experience</strong></p>
    <p>Qualification: B.E. / M.E. in Electrical Engineering</p>
    <p>Experience: 8&ndash;10 years in wind farm electrical design.</p>
    <p>Develop and manage project designs.</p>
    <a class="elementor-button" href="#elementor-action">Apply For Job</a>
  </div>
</div>
`

test('extractListings preserves authored Axis Energy listing facts as unqualified observations', () => {
  assert.equal(pageIndicatesJobs(listingsHtml), true)
  const [row] = extractListings(listingsHtml)
  assert.equal(row.title, 'Manager - Electrical Engineering')
  assert.equal(row.company, 'Axis Energy')
  assert.equal(row.department, 'Electrical Engineering')
  assert.equal(row.location, 'Hyderabad')
  assert.equal(row.city, null)
  assert.equal(row.country, null)
  assert.equal(row.jobId, 'axisenergy-manager-electrical-engineering')
  assert.equal(row.sourceIdentityKind, 'title-derived-listing-observation')
  assert.equal(row.requisitionId, null)
  assert.equal(row.applyUrl, null)
  assert.equal(row.experienceRequired, '8-10 years in wind farm electrical design.')
  assert.equal(row.minimumQualification, 'B.E. / M.E. in Electrical Engineering')
  assert.equal(row.jobDescription, null)
  assert.equal(row.sourceDetailComplete, false)
  assert.equal(row.sourceCountryScopeUnresolved, true)
  assert.equal(row.sourceCompanyScopeUnresolved, true)
  assert.equal(row.lifecycleCleanupAllowed, false)
  assert.match(row.sourceNativeDetailsText, /Develop and manage project designs\./)
  assert.doesNotMatch(row.sourceNativeDetailsText, /Apply via the Axis Energy careers page\./)
  assert.deepEqual(row.sourceNativeApplyTargets, ['#elementor-action'])
})

test('run decorates Axis Energy observations while retaining incomplete inventory', async () => {
  const jobs = await createAxisEnergyScraper().run({
    fetchText: async (url) => {
      assert.equal(url, CAREER_PAGE_URL)
      return listingsHtml
    },
  })

  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].source, 'axisenergy')
  assert.equal(jobs[0].link, null)
  assert.equal(jobs[0].sourceUrl, CAREER_PAGE_URL)
  assert.match(jobs[0].scrapedAt, /^\d{4}-\d{2}-\d{2}T/)
  assert.equal(jobs[0].sourceDetailComplete, false)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).firstParty, false)
  assert.equal(readSourceObservationEvidence(jobs, 'axisenergy').companyIndiaTotal, null)
})

test('run rejects an Axis Energy page without the expected job listings', async () => {
  await assert.rejects(
    createAxisEnergyScraper().run({
      fetchText: async () => '<title>Career - Axis Energy</title><h2>Interested to join Axis</h2>',
    }),
    /no longer exposes the expected job listing blocks/,
  )
})
