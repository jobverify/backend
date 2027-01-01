import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { ALAAN_CAREERS, ALAAN_KULA_BOARD } from './currentKula.js'
import { run } from './script.js'

const india = { country: 'India', country_code: 'IN', city: 'Bengaluru', state: 'Karnataka', location: 'Bengaluru, Karnataka, India' }
const uae = { country: 'United Arab Emirates', country_code: 'AE', city: 'Dubai', state: 'Dubai', location: 'Dubai, United Arab Emirates' }
const description = '<p>Own the testing and release process for our customer support platform, including integration tests, '
  + 'release documentation, and production monitoring. Collaborate with product and support teams to reproduce reported '
  + 'issues, design practical fixes, and verify them before each release. Experience building and maintaining automated '
  + 'test suites in a team setting is required.</p>'
const launch = '2026-12-18T00:00:00.000Z'
const credentialPlaceholder = 'unused-test-browser-credential'
const makeRole = (id, title, office) => ({
  id, account_id: 1574, title, listed: true, kind: 'external', is_confidential: false, on_career_page: true,
  launch_at: launch, end_at: null, ats_job: {
    offices: [office], workplace: 'hybrid', work_type_name: 'Full time',
    ats_department: { name: 'Engineering' }, job_description: description,
  },
})
const listed = makeRole(101, 'Integration Engineer', india)
const other = makeRole(102, 'Partner Operations Lead', uae)
const roleShort = ALAAN_KULA_BOARD + '/101'
const roleUrl = roleShort + '-integration-engineer'

function structuredData(value) {
  return '<script type="application/ld+json">' + JSON.stringify(value) + '</script>'
}

const publisher = '<!doctype html><html><head><title>Join Our Team: Explore Careers at Alaan</title>'
  + '<link rel="canonical" href="' + ALAAN_CAREERS + '"></head><body><h2>Open positions</h2>'
  + '<div id="kula-jobs"><div id="kula-state">Loading open roles…</div><div id="kula-list" hidden></div></div>'
  + '<script>const API="https://api.kula.ai/v1/job-boards/job-posts?limit=100";'
  + 'const marker=["job_board_url","kula-list","' + credentialPlaceholder + '"];fetch(API, {});</script></body></html>'

function board(rows) {
  const row = { accountName: 'alaan', jobs: rows, departments: [], locations: [] }
  const flight = '<script>self.__next_f.push(' + JSON.stringify([1, '1:' + JSON.stringify(row) + '\n']) + ')</script>'
  return '<!doctype html><html><head><title>Alaan Careers | Open Jobs</title>'
    + '<link rel="canonical" href="' + ALAAN_KULA_BOARD + '">'
    + structuredData({ '@type': 'Organization', name: 'Alaan', url: 'https://alaan.com', sameAs: 'https://alaan.com' })
    + '</head><body>' + flight + '</body></html>'
}

function detail(country) {
  const schema = {
    '@type': 'JobPosting', title: listed.title, identifier: { name: 'Alaan', value: String(listed.id) },
    hiringOrganization: { name: 'Alaan', sameAs: 'https://alaan.com' }, datePosted: launch,
    jobLocation: [{ address: { addressCountry: country, addressLocality: india.city, addressRegion: india.state } }],
    description, directApply: true,
  }
  return '<!doctype html><html><head><link rel="canonical" href="' + roleUrl + '">' + structuredData(schema)
    + '</head><body><h1>' + listed.title + '</h1><div class="css-91q6on">' + description + '</div></body></html>'
}

function replay({ closingChange = false, redirect = roleUrl, country = 'IN' } = {}) {
  const requests = [], audits = []
  let boardReads = 0
  const receipt = (url, html, status = 200, headers = { 'content-type': 'text/html' }) => ({
    url, status, headers, bodyBase64: Buffer.from(html).toString('base64'),
  })
  return { requests, audits, options: {
    now: () => '2026-12-30T04:00:00.000Z',
    onAudit: audit => audits.push(audit),
    fetchPage: async (url, init) => {
      requests.push(url)
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.credentials, 'omit')
      assert.ok(!Object.keys(init.headers).some(key => /cookie|authorization/i.test(key)))
      if (url === ALAAN_CAREERS) return receipt(url, publisher)
      if (url === ALAAN_KULA_BOARD) {
        boardReads++
        const role = closingChange && boardReads === 2 ? { ...listed, title: 'Changed role' } : listed
        return receipt(url, board([role, other]))
      }
      if (url === roleShort) return receipt(url, '', 308, { location: redirect })
      assert.equal(url, roleUrl)
      return receipt(url, detail(country))
    },
  } }
}

test('registered Alaan scraper reconciles the public board and verifies its India job', async () => {
  const fixture = replay()
  const scraper = buildScrapers().find(entry => entry.name === 'alaan')
  const jobs = await scraper.run(fixture.options)
  assert.deepEqual(jobs.map(job => [job.jobId, job.title, job.country, job.postingDate, job.applyUrl]),
    [['101', listed.title, 'India', launch, roleUrl]])
  assert.deepEqual(fixture.requests, [ALAAN_CAREERS, ALAAN_KULA_BOARD, roleShort, roleUrl, ALAAN_KULA_BOARD, ALAAN_CAREERS])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.reportedTotal, 2)
  assert.equal(evidence.indiaFacetCount, 1)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(readSourceObservationEvidence(jobs, 'alaan').observedVacancyCount, 2)
  assert.equal(fixture.audits[0].responses[0].bodyBase64, null)
  assert.equal(fixture.audits[0].responses[0].bodyRedacted, true)
  assert.ok(!JSON.stringify(fixture.audits[0]).includes(credentialPlaceholder))
})

test('Alaan keeps the uncapped qualified count when the caller requests zero returns', async () => {
  const fixture = replay()
  const jobs = await run({ ...fixture.options, maxJobs: 0 })
  assert.equal(jobs.length, 0)
  assert.equal(fixture.audits[0].kula.qualified, 1)
  assert.equal(readSourceObservationEvidence(jobs, 'alaan').observedVacancyCount, 2)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

test('Alaan withholds foreign redirects and conflicting India detail locations', async () => {
  for (const patch of [{ redirect: 'https://careers.kula.ai/another/101-integration-engineer' }, { country: 'AE' }]) {
    const fixture = replay(patch)
    const jobs = await run(fixture.options)
    assert.equal(jobs.length, 0)
    assert.equal(fixture.audits[0].kula.held[0].id, 101)
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
    if (patch.redirect) assert.ok(!fixture.requests.includes(patch.redirect))
  }
})

test('Alaan rejects a roster that changes before the closing read', async () => {
  const fixture = replay({ closingChange: true })
  await assert.rejects(run(fixture.options), /public roster changed/)
  assert.equal(fixture.audits[0].inventoryEvidence.listingComplete, false)
})
