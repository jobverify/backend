import assert from 'node:assert/strict'
import test from 'node:test'

import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { HOME } from './nativeCareers.js'

const now = () => '2026-12-30T00:55:00.000Z'
const origin = new URL(HOME).origin
const id = '1416480700', title = 'Lead Software Engineer'
const roleURL = origin + '/Nomura/job/Mumbai-Lead-Software-Engineer/' + id + '/'
const applyPath = '/talentcommunity/apply/' + id + '/?locale=en_US'
const firstPageAlias = HOME + '?q=&sortColumn=referencedate&sortDirection=desc'
const description = 'Lead the team designing and documenting reliable trading tools. Review implementation plans with engineering and operations. Applicants should have practical experience maintaining financial systems and coaching software engineers.'

function fixture({ location = 'Mumbai, IN, 400076', closingLocation = location, apply = applyPath,
  validThrough, criteria = description, closingCriteria = criteria, advertisedTotal = 1, includeAlias = false } = {}) {
  const calls = []
  const listing = city => `<link rel="canonical" href="${HOME}"><h1>Career Opportunities - India</h1><table>
    <tr class="data-row"><td><a class="jobTitle-link" href="${roleURL}">${title}</a></td>
    <td headers="hdrLocation"><span class="jobLocation">${city}</span></td></tr></table>
    <span class="paginationLabel">Results 1 of ${advertisedTotal}</span>
    ${includeAlias ? `<ul class="pagination"><li><a title="Page 1" href="${firstPageAlias}">1</a></li></ul>` : ''}`
  const detail = roleCriteria => `<link rel="canonical" href="${roleURL}">
    <div class="jobDisplayShell" itemscope itemtype="http://schema.org/JobPosting">
      <meta itemprop="hiringOrganization" content="Nomura Holdings, inc.">
      <meta itemprop="datePosted" content="Tue Dec 29 08:00:00 UTC 2026">
      ${validThrough ? '<meta itemprop="validThrough" content="' + validThrough + '">' : ''}
      <h1><span data-careersite-propertyid="title" itemprop="title">${title}</span></h1>
      <span data-careersite-propertyid="country">IN</span><span data-careersite-propertyid="city">Mumbai</span>
      <div data-careersite-propertyid="description">${roleCriteria}</div>
      ${apply ? '<a class="apply" href="' + apply + '">Apply now &raquo;</a>' : ''}
    </div><script>j2w.Apply.init({jobID: ${id}, sourceId: 'JATS-nomurahold', locale: 'en_US', relocateApplyURL: ''});</script>`
  const fetchPage = async url => {
    const closing = calls.includes(url)
    calls.push(url)
    assert.ok(url === HOME || url === roleURL || includeAlias && url === firstPageAlias, 'Unexpected public read ' + url)
    const html = url === roleURL ? detail(closing ? closingCriteria : criteria) : listing(closing ? closingLocation : location)
    return { url, html, bodyBase64: Buffer.from(html).toString('base64'), status: 200, headers: { 'content-type': 'text/html' } }
  }
  return { calls, fetchPage }
}

async function run(options, runOptions = {}) {
  const { calls, fetchPage } = fixture(options)
  const provider = getScraperCatalog().find(provider => provider.source === 'nomuraindia')
  let audit
  const jobs = await createCatalogScraper(provider).run({ fetchPage, now, ...runOptions, onAudit: result => { audit = result } })
  return { calls, jobs, audit }
}

test('Nomura verifies a public India role using its issued date, matching worksite and role-specific apply link', async () => {
  const { calls, jobs } = await run()
  assert.deepEqual(calls, [HOME, roleURL, HOME])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs[0].sourceNativeAvailability.activeRecruitmentVerified, true)
  assert.equal(jobs[0].sourceNativeApplication.publicRoleApplicationURL, origin + applyPath)
  assert.equal(jobs[0].sourceNativeApplication.activationVerified, false)
  assert.equal(jobs[0].applyUrl, roleURL)
  assert.equal(jobs[0].postingDate, '2026-12-29T08:00:00.000Z')
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].city, 'Mumbai')
  assert.equal(jobs.nativeCollectionEvidence.returnedVerifiedIndiaDetails, 1)
  assert.equal(jobs[0].sourceListingComplete, true)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 1)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Nomura holds roles with unbound apply links, mismatched worksites or expired publication windows', async () => {
  for (const options of [{ apply: null }, { apply: '/talentcommunity/apply/1111111111/?locale=en_US' },
    { location: 'Gurugram, IN' }, { validThrough: 'Tue Dec 29 18:30:00 UTC 2026' }]) {
    const { jobs, audit } = await run(options)
    assert.equal(jobs.length, 0)
    assert.equal(audit.observations[0].sourceDetailComplete, false)
    assert.equal(jobs.nativeCollectionEvidence.returnedVerifiedIndiaDetails, 0)
    assert.equal(readInventoryEvidence(jobs).status, 'discovery-only')
  }
})

test('Nomura retains a verified India posting with a placeholder description', async () => {
  const { jobs, audit } = await run({ criteria: 'To be updated' })
  assert.equal(jobs.length, 1)
  const [role] = jobs
  assert.equal(role.jobId, id)
  assert.equal(role.sourceDetailComplete, false)
  assert.equal(role.sourceNativePartialDetailQualified, true)
  assert.equal(role.sourceDetailFailureKind, 'missing-description')
  assert.equal(role.preserveExistingSourceContent, true)
  assert.equal(role.jobDescription, null)
  assert.equal(role.sourceDescription, null)
  assert.equal(role.sourceNativeApplication.publicRoleApplicationURL, origin + applyPath)
  assert.match(role.sourceNativeRole.originalDescriptionHTML, /To be updated/)
  assert.equal(audit.verifiedIndiaDetails, 0)
  assert.equal(audit.verifiedPartialIndiaPostings, 1)
  assert.equal(role.sourceListingComplete, true)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Nomura does not retain placeholder postings with missing application, expired dates or changed worksites', async () => {
  for (const options of [{ apply: null }, { validThrough: 'Tue Dec 29 18:30:00 UTC 2026' },
    { closingLocation: 'Gurugram, IN' }]) {
    const { jobs, audit } = await run({ criteria: 'TBD', ...options })
    assert.equal(jobs.length, 0)
    assert.equal(audit.verifiedPartialIndiaPostings, 0)
  }
})

test('Nomura downgrades an opening observation when the published worksite changes on the closing page', async () => {
  const { calls, jobs, audit } = await run({ closingLocation: 'Gurugram, IN' })
  assert.deepEqual(calls, [HOME, roleURL, HOME, roleURL])
  assert.equal(jobs.length, 0)
  assert.equal(audit.observations[0].sourceCurrentNativeRoleQualified, false)
  assert.equal(audit.observations[0].sourceDetailComplete, false)
  assert.equal(audit.observations[0].sourceNativeAvailability.activeRecruitmentVerified, false)
})

test('Nomura records the employer’s exact hiring-hold template without returning a job', async () => {
  const { calls, jobs, audit } = await run({ criteria: 'JR tobe put on hold' })
  assert.equal(jobs.length, 0)
  const role = audit.observations[0]
  assert.equal(role.sourceNativeAvailability.held, true)
  assert.equal(role.jobDescription, null)
  assert.match(role.sourceNativeRole.originalDescriptionHTML, /JR tobe put on hold/)
  assert.deepEqual(calls, [HOME, roleURL, HOME, roleURL])
  assert.equal(audit.configuredCategoryScope.explicitHiringHolds, 1)
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Nomura counts a published first-page alias once', async () => {
  const { calls, jobs } = await run({ includeAlias: true })

  assert.equal(calls.filter(url => url === firstPageAlias).length, 2)
  assert.equal(jobs.nativeCollectionEvidence.configuredCategoryScope.advertisedPostings, 1)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
})

test('Nomura keeps a verified posting when the advertised roster is incomplete', async () => {
  const { jobs } = await run({ advertisedTotal: 2 })

  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('Nomura withholds the zero when the publisher changes a hiring hold at closing', async () => {
  const { calls, jobs } = await run({ criteria: 'JR tobe put on hold', closingCriteria: description })

  assert.equal(calls.filter(url => url === roleURL).length, 2)
  assert.equal(jobs.nativeCollectionEvidence.configuredCategoryScope.complete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('Nomura retains the measured roster when a caller cap limits the returned jobs', async () => {
  const { jobs } = await run({}, { maxJobs: 0 })

  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.configuredCategoryScope.currentIndiaPostings, 1)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('Nomura’s catalog records verified coverage of the configured India category', () => {
  const provider = getScraperCatalog().find(item => item.source === 'nomuraindia')

  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.equal(provider.verifiedInventoryStatus, 'complete-configured-india-roster')
  assert.equal(provider.latestPublicInventoryCheck.configuredIndiaRosterComplete, true)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
})
