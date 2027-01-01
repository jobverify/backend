import assert from 'node:assert/strict'
import test from 'node:test'
import { createPublishedRmkScraper, publishedRmkRostersMatch, readNativePosting as readPosting } from '../../scraper-support/native-sources/publicRmkRoleSources.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { normalizeScrapedJob } from '../../scraper-support/utils/normalizeScrapedJob.js'
import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'
import { nativeProfile, readNativePosting } from './native.js'

const now = '2026-12-30T00:00:00.000Z'
const listing = {
  jobId: '12345678', nativeJobID: '4321', title: 'Example assembly engineer', expectedLocationCount: 1,
  sourceUrl: `${nativeProfile.origin}/job/Example/12345678/`, nativeLocations: ['Kelamangalam, TN, IN'],
}
const brief = '<h2>Competencies</h2><p>Teamwork and agility</p>'

const page = ({ description = brief, country = 'IN', applicationId = listing.jobId } = {}) => `
  <script>var tenant = { "ssoCompanyId": "TEPLP" };</script>
  <article itemscope itemtype="https://schema.org/JobPosting">
    <h1 itemprop="title">${listing.title}</h1>
    <meta itemprop="hiringOrganization" content="Tata Electronics Private Limited">
    <meta itemprop="datePosted" content="2026-12-20">
    <div><span class="joblayouttoken-label">Job ID:</span>
      <span data-careersite-propertyid="customfield2">${listing.nativeJobID}</span></div>
    <div><span class="joblayouttoken-label">Location:</span>
      <span data-careersite-propertyid="location"><span class="jobGeoLocation">Kelamangalam, TN, IN</span></span></div>
    <div itemprop="jobLocation" itemscope itemtype="https://schema.org/Place">
      <div itemprop="address" itemscope itemtype="https://schema.org/PostalAddress">
        <meta itemprop="addressLocality" content="Kelamangalam">
        <meta itemprop="addressRegion" content="TN">
        <meta itemprop="addressCountry" content="${country}">
      </div>
    </div>
    <div itemprop="description">${description}</div>
    <a class="dialogApplyBtn" href="/talentcommunity/apply/${applicationId}/?locale=en_GB">Apply</a>
  </article>`

test('Tata Electronics preserves a verified posting when it lists generic competencies only', () => {
  const role = readNativePosting(page(), listing, now)
  assert.equal(role.sourceNativePartialDetailQualified, true)
  assert.equal(role.sourceNativeDetailQualified, false)
  assert.equal(role.sourceDetailComplete, false)
  assert.equal(role.sourceDetailFailureKind, 'missing-description')
  assert.equal(role.preserveExistingSourceContent, true)
  assert.equal(role.sourceIndiaWorksiteQualified, true)
  assert.equal(role.city, 'Kelamangalam')
  assert.equal(role.sourceDescription, null)
  assert.match(role.sourceNativeDescriptionHTML, /Competencies/)
  assert.equal(hasSourceDescription(normalizeScrapedJob(role)), false)
})

test('the Tata Electronics partial-detail path still requires matching application and worksite evidence', () => {
  assert.throws(() => readNativePosting(page({ applicationId: '87654321' }), listing, now), /application\/public identity/)
  const conflicting = readNativePosting(page({ country: 'US' }), listing, now)
  assert.equal(conflicting.sourceNativePartialDetailQualified, undefined)
  assert.equal(conflicting.sourceIndiaWorksiteQualified, false)
  assert.equal(conflicting.sourceCountryScopeUnresolved, true)
})

test('the partial-detail behavior is scoped to profiles that opt in', () => {
  const role = readPosting(page(), listing, now, { ...nativeProfile, retainVerifiedPostingsWithoutCriteria: false })
  assert.equal(role.sourceNativePartialDetailQualified, undefined)
  assert.equal(role.sourceNativeDetailQualified, false)
  assert.equal(role.preserveExistingSourceContent, undefined)
})

test('a paired RMK roster can include a verified vacancy with partial details', async () => {
  const profile = { ...nativeProfile, kind: 'table' }
  const landing = `<a href="${profile.searchURL}">Search jobs</a>`
  const roster = `<script>var tenant = { "ssoCompanyId": "TEPLP" };</script>
    <span class="paginationLabel">Results 1 - 1 of 1</span><table>
    <tr class="data-row"><td><a class="jobTitle-link" href="${listing.sourceUrl}">${listing.title}</a></td>
    <td class="colLocation"><span class="jobLocation">Kelamangalam, TN, IN</span></td></tr></table>`
  const scraper = createPublishedRmkScraper(profile)
  for (const [country, maxJobs, complete] of [['IN', null, true], ['IN', 0, false], ['US', null, false]]) {
    const pages = new Map([[profile.primaryURL, landing], [profile.searchURL, roster], [listing.sourceUrl, page({ country })]])
    const jobs = await scraper.run({ now: () => now, maxJobs, fetchPage: async url => {
      assert.ok(pages.has(url), url)
      return { url, status: 200, headers: { 'content-type': 'text/html' }, bodyBase64: Buffer.from(pages.get(url)).toString('base64') }
    } })
    const evidence = readInventoryEvidence(jobs)
    assert.equal(evidence.listingComplete, complete)
    assert.equal(evidence.lifecycleCleanupAllowed, false)
    if (complete) {
      assert.equal(evidence.indiaFacetCount, 1)
      assert.equal(jobs[0].sourceListingComplete, true)
      assert.equal(jobs[0].sourceDetailComplete, false)
      assert.equal(jobs[0].sourceScopeComplete, false)
    }
  }
})

test('reordered Tata tiles keep the same roster while authored posting changes invalidate it', () => {
  const first = { ...listing, nativeListingDateLabel: '20 Dec 2026', sourceNativeListingHTML: '<li data-row-index="1">' }
  const second = { ...first, jobId: '12345679', title: 'Example software engineer', sourceNativeListingHTML: '<li data-row-index="2">' }
  const opening = [first, second]
  const closing = [
    { ...second, sourceNativeListingHTML: '<li data-row-index="1">' },
    { ...first, sourceNativeListingHTML: '<li data-row-index="2">' },
  ]
  assert.equal(publishedRmkRostersMatch(opening, closing, nativeProfile), true)
  assert.equal(publishedRmkRostersMatch(opening, closing.slice(0, 1), nativeProfile), false)
  assert.equal(publishedRmkRostersMatch(opening, [{ ...closing[0], nativeLocations: ['Boston, MA, US'] }, closing[1]], nativeProfile), false)
  assert.equal(publishedRmkRostersMatch(opening, [closing[0], { ...closing[1], nativeListingDateLabel: '21 Dec 2026' }], nativeProfile), false)
})
