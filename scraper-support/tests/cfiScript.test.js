import assert from 'node:assert/strict'
import test from 'node:test'

import {
  BAMBOOHR_EMBED_URL,
  CAREERS_URL,
  COMPANY,
  SOURCE,
  createCfiScraper,
  hasBambooHrHandoff,
  hasEmptyOpeningsSignal,
  hasOfficialCareersSignal,
} from '../../scraper/cfi/script.js'
import { buildScrapers } from '../providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

const TENANT = 'https://corporatefinanceinstituteinc.bamboohr.com'
const CLIENT_URL = TENANT + '/js/embed.js'
const POSTING_URL = TENANT + '/careers/174'
const DETAIL_URL = POSTING_URL + '/detail'
const careersHtml = `
  <html>
    <head>
      <title>Careers at CFI | Corporate Finance Institute</title>
      <meta property="og:url" content="${CAREERS_URL}">
    </head>
    <body>
      <div id="BambooHR" data-domain="corporatefinanceinstituteinc.bamboohr.com" data-version="1.0.0"></div>
      <script src="${CLIENT_URL}"></script>
    </body>
  </html>
`
const client = "const embedUrl = 'https://' + domain + '/jobs/embed2.php?version=' + encodeURIComponent(version) + '&format=json';"
const emptyListing = {
  version: '1.0.0',
  labels: { heading: 'Open Positions', blankStateTitle: 'We currently have no open positions.' },
  departments: [],
  success: true,
}
const listing = {
  ...emptyListing,
  departments: [{ id: 18668, label: 'Finance', positions: [
    { id: 174, name: 'Accounting Manager', url: POSTING_URL, location: 'Remote' },
  ] }],
}
const postingHtml = `
  <meta property="og:site_name" content="Corporate Finance Institute">
  <meta property="og:title" content="Accounting Manager">
  <meta property="og:url" content="${POSTING_URL}">
`
const detail = {
  result: {
    jobOpening: {
      jobOpeningShareUrl: POSTING_URL,
      jobOpeningName: 'Accounting Manager',
      jobOpeningStatus: 'Open',
      departmentId: '18668',
      departmentLabel: 'Finance',
      employmentStatusLabel: 'Full-Time',
      datePosted: '2026-06-10',
      location: { addressCountry: null },
      atsLocation: { country: 'United States' },
      description: '<p>Own financial reporting and support month-end reconciliation.</p>',
    },
    formFields: { firstName: { isRequired: true }, lastName: { isRequired: true }, email: { isRequired: true } },
  },
}
const fixtures = {
  [CAREERS_URL]: careersHtml,
  [CLIENT_URL]: client,
  [BAMBOOHR_EMBED_URL]: JSON.stringify(listing),
  [POSTING_URL]: postingHtml,
  [DETAIL_URL]: JSON.stringify(detail),
}

test('CFI identifies the current unfiltered careers widget and an actual empty roster', () => {
  assert.equal(SOURCE, 'cfi')
  assert.equal(COMPANY, 'CFI')
  assert.equal(CAREERS_URL, 'https://corporatefinanceinstitute.com/about-cfi/careers-at-cfi/')
  assert.equal(BAMBOOHR_EMBED_URL, TENANT + '/jobs/embed2.php?version=1.0.0&format=json')
  assert.equal(hasOfficialCareersSignal(careersHtml), true)
  assert.equal(hasBambooHrHandoff(careersHtml), true)
  assert.equal(hasEmptyOpeningsSignal(emptyListing), true)
  assert.equal(hasEmptyOpeningsSignal(listing), false)
})

test('run returns a verified empty board after checking both rosters', async () => {
  const scraper = createCfiScraper({ now: () => '2026-09-14T00:00:00.000Z' })
  const requested = []
  const jobs = await scraper.run({
    fetchText: async url => {
      requested.push(url)
      return url === BAMBOOHR_EMBED_URL ? JSON.stringify(emptyListing) : fixtures[url]
    },
  })

  assert.deepEqual(requested, [CAREERS_URL, CLIENT_URL, BAMBOOHR_EMBED_URL, CAREERS_URL, CLIENT_URL, BAMBOOHR_EMBED_URL])
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs)?.status, 'verified-empty')
  assert.equal(readInventoryEvidence(jobs)?.verifiedAt, '2026-09-14T00:00:00.000Z')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('registered CFI scraper emits the vacancy despite the embed including empty-state copy', async () => {
  const scraper = buildScrapers().find(item => item.name === SOURCE)
  const jobs = await scraper.run({ fetchText: async url => fixtures[url] })
  assert.equal(jobs.length, 1)
  const [job] = jobs
  assert.equal(job.title, 'Accounting Manager')
  assert.equal(job.jobId, '174')
  assert.equal(job.country, 'United States')
  assert.equal(job.location, 'Remote (United States)')
  assert.equal(job.postingDate, '2026-06-10')
  assert.equal(job.jobDescription, 'Own financial reporting and support month-end reconciliation.')
  assert.equal(job.applyUrl, POSTING_URL)
  assert.equal(readInventoryEvidence(jobs)?.status, 'complete-inventory')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('CFI rejects a changed board and holds a role with contradictory native countries', async () => {
  let rosterReads = 0
  await assert.rejects(createCfiScraper().run({
    fetchText: async url => url === BAMBOOHR_EMBED_URL && ++rosterReads === 2 ? JSON.stringify(emptyListing) : fixtures[url],
  }), /roster changed/)

  const conflictingLocation = structuredClone(detail)
  conflictingLocation.result.jobOpening.location.addressCountry = 'CA'
  const jobs = await createCfiScraper().run({
    fetchText: async url => url === DETAIL_URL ? JSON.stringify(conflictingLocation) : fixtures[url],
  })
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs)?.status, 'discovery-only')
})

test('the native reader accepts passive Cloudflare detection and rejects a challenge response', async () => {
  const homepage = careersHtml + "<script>var u='/cdn-cgi/challenge-platform/scripts/jsd/main.js?ray=1234567890abcdef'</script>"
  const run = challenged => createCfiScraper().run({
    requestIntervalMs: 0,
    fetchImpl: async url => {
      const headers = challenged && url === CAREERS_URL ? { 'CF-Mitigated': 'challenge' } : {}
      const response = new Response(url === CAREERS_URL ? homepage : fixtures[url], { headers })
      Object.defineProperty(response, 'url', { value: url })
      return response
    },
  })
  assert.equal((await run(false)).length, 1)
  await assert.rejects(run(true), /public access challenge/)
})
