import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { ABOUT_URL, CUTSHORT_COMPANY_URL, HOMEPAGE_URL, LINKEDIN_COMPANY_URL, run } from './script.js'

const alias = 'pantheon-digital-96-46NMdJSa'
const roleUrl = 'https://cutshort.io/job/Example-Software-Engineer-Delhi'
const jobId = 'example-pantheon-role'
const description = '<p>Build reliable services for business clients, document API behavior, and design integration tests for payroll and customer data. Collaborate with the Delhi team on regular maintenance.</p>'
const now = () => '2026-12-28T22:00:00.000Z'

function corporatePage(url) {
  const organization = { '@type': 'Organization', name: 'Pantheon Digital', legalName: 'Pantheon Digital Private Limited',
    identifier: 'U74999DL2021PTC379806', url: HOMEPAGE_URL, sameAs: [LINKEDIN_COMPANY_URL],
    address: { addressCountry: 'IN', addressLocality: 'New Delhi' } }
  return '<title>Pantheon Digital | Corporate Publisher</title><link rel="canonical" href="' + url + '">'
    + '<meta property="og:site_name" content="Pantheon Digital"><meta property="og:url" content="' + url + '">'
    + '<script type="application/ld+json">' + JSON.stringify(organization) + '</script>'
    + '<a href="/About">About Us</a><a href="' + LINKEDIN_COMPANY_URL + '">LinkedIn</a>'
}

function example({ changeAbout = html => html, changePosting = () => {}, boardHtml } = {}) {
  const organization = { alias, name: 'Pantheon Digital', links: { website: HOMEPAGE_URL, linkedin: LINKEDIN_COMPANY_URL } }
  const listing = { _id: jobId, publicUrl: roleUrl, headline: 'Software Engineer',
    locations: ['Delhi'], sanitizedComment: description, companyDetails: organization, roleTypes: ['full_time'],
    hiringIntentShownOn: '2026-12-20T00:00:00.000Z' }
  const pageData = { company: { ...organization, totalJobsOfCompany: 1 },
    companyJobs: { jobs: [listing], page: 1, totalPages: 1 } }
  const query = { queryKey: ['companyPageData', alias], state: { data: pageData } }
  const next = { props: { pageProps: { dehydratedState: { queries: [query] } } } }
  const board = '<title>Pantheon Digital Careers | Cutshort</title><h1>Jobs at Pantheon Digital</h1>'
    + '<script id="__NEXT_DATA__" type="application/json">' + JSON.stringify(next) + '</script>'
  const posting = { '@type': 'JobPosting', identifier: { value: jobId }, title: listing.headline,
    hiringOrganization: { name: 'Pantheon Digital', sameAs: [CUTSHORT_COMPANY_URL] },
    datePosted: '2025-10-29T07:58:00.909Z', validThrough: '2027-03-28T12:24:11.340Z',
    jobLocation: { address: { addressCountry: 'IN', addressLocality: 'Delhi' } }, description }
  changePosting(posting)
  const detail = '<link rel="canonical" href="' + roleUrl + '"><script type="application/ld+json">'
    + JSON.stringify(posting) + '</script>'
  const pages = new Map([[HOMEPAGE_URL, corporatePage(HOMEPAGE_URL)],
    [ABOUT_URL, changeAbout(corporatePage(ABOUT_URL))], [CUTSHORT_COMPANY_URL, boardHtml ?? board], [roleUrl, detail]])
  const calls = []
  const fetchText = async (url) => {
    calls.push(url)
    assert(pages.has(url), 'Unexpected Pantheon request ' + url)
    return pages.get(url)
  }
  return { fetchText, calls }
}

test('Pantheon corroborates the current corporate identity and uses the native role publication date', async () => {
  const { fetchText, calls } = example()
  const jobs = await run({ fetchText, now })
  assert.deepEqual(calls, [HOMEPAGE_URL, ABOUT_URL, CUTSHORT_COMPANY_URL, roleUrl])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].city, 'Delhi')
  assert.equal(jobs[0].postingDate, '2025-10-29T07:58:00.909Z')
  assert.equal(jobs[0].closingDate, '2027-03-28T12:24:11.340Z')
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs[0].requisitionId, null)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Pantheon stops before the Cutshort tenant if the current published legal entity changes', async () => {
  const { fetchText, calls } = example({
    changeAbout: html => html.replace('U74999DL2021PTC379806', 'U74999DL2021PTC379807'),
  })
  await assert.rejects(run({ fetchText, now }), /verified about page/)
  assert.deepEqual(calls, [HOMEPAGE_URL, ABOUT_URL])
})

test('Pantheon holds a conflicting native employer, a foreign workplace, and a closed role', async () => {
  const changes = [
    posting => { posting.hiringOrganization.name = 'An unrelated client' },
    posting => { posting.jobLocation.address.addressCountry = 'AU' },
    posting => { posting.validThrough = '2026-12-24T04:44:18.707Z' },
  ]
  for (const changePosting of changes) {
    const { fetchText, calls } = example({ changePosting })
    const jobs = await run({ fetchText, now })
    assert.deepEqual(calls, [HOMEPAGE_URL, ABOUT_URL, CUTSHORT_COMPANY_URL, roleUrl])
    assert.equal(jobs.length, 0)
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
    assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  }
})

test('Pantheon keeps a Cutshort access challenge as a terminal source response', async () => {
  const { fetchText, calls } = example({ boardHtml: '<title>Just a Moment</title>' })
  await assert.rejects(run({ fetchText, now }), error =>
    error.abortRetries === true && error.failureKind === 'blocked_or_access_denied')
  assert.deepEqual(calls, [HOMEPAGE_URL, ABOUT_URL, CUTSHORT_COMPANY_URL])
})
