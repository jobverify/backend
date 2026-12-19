import assert from 'node:assert/strict'
import test from 'node:test'
import { createVerifiedRecruitmentScraper, RECRUITMENT_OBSERVATIONS } from '../utils/verifiedRecruitment.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

const root = 'https://employer.test/careers'
const config = { source: 'navigation-target-fixture', companyName: 'Example Employer',
  companyDomain: 'employer.test', companyCareerPage: root, officialHomepageUrl: root,
  requireCorporateIdentityMatch: true, discoverRecruitmentLinks: true, allowDeclaredExternalCareersPages: true }
const title = '<title>Example Employer Careers</title>'
const description = '<p>Design and maintain production software services, review API contracts, investigate distributed system failures, and collaborate with the product engineering team.</p>'
const native = url => ({ '@context': 'https://schema.org', '@type': 'JobPosting',
  identifier: { value: 'current-role' }, title: 'Software Engineer', url, description,
  hiringOrganization: { name: config.companyName }, jobLocation: { address: { addressCountry: 'IN' } } })

test.beforeEach(t => t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected live request')))
const discover = async (html, { pages = new Map(), ...options } = {}) => {
  const calls = []
  let jobs, error
  try {
    jobs = await createVerifiedRecruitmentScraper(config).run({ maxPages: 12, maxRequests: 16,
      requestIntervalMs: 0, ...options, fetchPage: async url => {
        calls.push(url)
        return { status: 200, url, html: title + (url === root ? html : pages.get(url) || '') }
      } })
  } catch (caught) { error = caught }
  return { calls, jobs, error }
}

// These declarations are retained verbatim from the 2026-12-06 CLAAS native
// careers response. Script dependencies are not HTML vacancy surfaces.
const jquery = 'https://performancemanager.successfactors.eu/verp/vmod_v1/ui/extlib/jquery_3.5.1/jquery.js'
const migrate = 'https://performancemanager.successfactors.eu/verp/vmod_v1/ui/extlib/jquery_3.5.1/jquery-migrate.js'
test('vendor JavaScript dependencies and asset links never become recruiting HTML requests', async () => {
  const { calls, error } = await discover(`<script type="text/javascript" src="${jquery}"></script>
    <script type="text/javascript" src="${migrate}"></script><a href="${jquery}">Career scripts</a>`)
  assert.deepEqual(calls, [root])
  assert.equal(error?.failureKind, 'coverage_gap')
  assert.equal(error.recruitmentObservations.sourceScopeComplete, false)
  assert.equal(error.recruitmentObservations.lifecycleCleanupAllowed, false)
})

test('unrecognized extensionless vendor scripts never become recruiting HTML requests', async () => {
  const { calls, error } = await discover('<script src="https://fixture.teamtailor.com/careers-loader"></script>')
  assert.deepEqual(calls, [root])
  assert.equal(error?.failureKind, 'coverage_gap')
})

// Current Arianespace footer declarations, observed on its Teamtailor board.
const dashboard = 'https://app.teamtailor.com/companies/zfC35nIoKt8@eu/dashboard'
const poweredBy = 'https://www.teamtailor.com/?utm_campaign=poweredby&amp;utm_content=talent.arianespace.com&amp;utm_medium=referral&amp;utm_source=career-site'
test('vendor employee dashboard and attribution links do not consume the role discovery budget', async () => {
  const roleURL = 'https://fixture.teamtailor.com/jobs/123-software-engineer'
  const role = native(roleURL)
  const { calls, jobs, error } = await discover(`<a href="${dashboard}">Connexion employé</a>
    <a href="${poweredBy}">Career site by Teamtailor</a><a href="${roleURL}">Software Engineer</a>`, {
    maxPages: 2, maxRequests: 2,
    pages: new Map([[roleURL, '<h1>Software Engineer</h1>' + description
      + '<script type="application/ld+json">' + JSON.stringify(role) + '</script>']]),
  })
  assert.equal(error, undefined)
  assert.deepEqual(calls, [root, roleURL])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].jobId, 'current-role')
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

for (const [name, declaration] of [
  ['anchor', '<a href="https://jobs.ashbyhq.com/fixture">Current opportunities</a>'],
  ['iframe', '<iframe src="https://jobs.ashbyhq.com/fixture"></iframe>'],
  ['active embed script', '<script src="https://jobs.ashbyhq.com/fixture/embed?version=2"></script>'],
]) test(`a declared ${name} still binds the current native board`, async () => {
  const { jobs, error } = await discover(declaration, { fetchJson: async url => {
    assert.equal(url, 'https://api.ashbyhq.com/posting-api/job-board/fixture')
    return { apiVersion: '1', jobs: [{ id: 'current-role', title: 'Software Engineer', isListed: true,
      location: 'Bengaluru, India', address: { postalAddress: { addressCountry: 'IN' } },
      descriptionHtml: description, jobUrl: 'https://jobs.ashbyhq.com/fixture/current-role',
      applyUrl: 'https://jobs.ashbyhq.com/fixture/current-role/application' }] }
  } })
  assert.equal(error, undefined)
  assert.equal(jobs.length, 1)
  assert.equal(jobs[RECRUITMENT_OBSERVATIONS].boards[0].bindingEvidence.officialURL, root)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('a script path that resembles an ATS board does not authorize its posting API', async () => {
  let apiCalls = 0
  const { calls, error } = await discover('<script src="https://jobs.ashbyhq.com/fixture/analytics"></script>', {
    fetchJson: async () => { apiCalls++; return { apiVersion: '1', jobs: [] } },
  })
  assert.deepEqual(calls, [root])
  assert.equal(apiCalls, 0)
  assert.equal(error?.failureKind, 'coverage_gap')
})

test('a declared Greenhouse embed still binds its board without navigating to the script', async () => {
  const { calls, jobs, error } = await discover('<script src="https://boards.greenhouse.io/embed/job_board/js?for=fixture"></script>', {
    fetchJson: async url => {
      assert.equal(url, 'https://boards-api.greenhouse.io/v1/boards/fixture/jobs?content=true')
      return { meta: { total: 1 }, jobs: [{ id: 1, title: 'Software Engineer', internal_job_id: 1,
        company_name: config.companyName, location: { name: 'Bengaluru, India' }, content: description,
        absolute_url: 'https://job-boards.greenhouse.io/fixture/jobs/1' }] }
    },
  })
  assert.equal(error, undefined)
  assert.deepEqual(calls, [root])
  assert.equal(jobs[RECRUITMENT_OBSERVATIONS].boards[0].kind, 'greenhouse')
  assert.equal(jobs[RECRUITMENT_OBSERVATIONS].boards[0].bindingEvidence.officialURL, root)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('a declared Airtable shared form cannot grant its vendor careers and marketing pages employer authority', async () => {
  const form = 'https://airtable.com/app3JO79fwEz4srgJ/shrD53PpCm2BKq5O9'
  const calls = []
  let error
  try {
    await createVerifiedRecruitmentScraper({ ...config, companyCareerPage: form }).run({
      maxPages: 8, maxRequests: 10, requestIntervalMs: 0,
      fetchPage: async url => {
        calls.push(url)
        return { status: 200, url, html: url === root
          ? title + `<a href="${form}">Join Our Team</a>`
          : '<title>Airtable</title><a href="https://airtable.com/careers">Careers</a>'
            + '<a href="https://www.airtable.com/solutions/sales">Current career solutions</a>' }
      },
    })
  } catch (caught) { error = caught }
  assert.deepEqual(calls, [root, form])
  assert.equal(error?.failureKind, 'coverage_gap')
  assert.equal(error.recruitmentObservations.sourceScopeComplete, false)
  assert.equal(error.recruitmentObservations.lifecycleCleanupAllowed, false)
})

test('Airtable itself can still declare its own public careers inventory', async () => {
  const homepage = 'https://www.airtable.com/', careers = homepage + 'careers'
  const roleURL = homepage + 'jobs/current-role', calls = []
  const posting = { ...native(roleURL), hiringOrganization: { name: 'Airtable' } }
  const jobs = await createVerifiedRecruitmentScraper({ ...config, companyName: 'Airtable', companyDomain: 'airtable.com',
    officialHomepageUrl: homepage, companyCareerPage: homepage }).run({ maxPages: 4, maxRequests: 4, requestIntervalMs: 0,
    fetchPage: async url => {
      calls.push(url)
      const html = url === homepage ? '<a href="/careers">Careers</a>' : url === careers
        ? `<a href="${roleURL}">Current jobs</a>` : '<h1>Software Engineer</h1>' + description
          + '<script type="application/ld+json">' + JSON.stringify(posting) + '</script>'
      return { status: 200, url, html: '<title>Airtable Careers</title>' + html }
    },
  })
  assert.deepEqual(calls, [homepage, careers, roleURL])
  assert.equal(jobs.length, 1)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})
