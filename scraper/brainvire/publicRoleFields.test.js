import assert from 'node:assert/strict'
import test from 'node:test'
import { buildScrapers } from '../../scraper-support/providers/index.js'
import { generateFingerprint, resolveApplicationIdentities } from '../../scraper-support/utils/applicationIdentity.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { normalizeScrapedJob } from '../../scraper-support/utils/normalizeScrapedJob.js'
import { normalizePublicWorkArrangement } from '../../src/utils/publicWorkArrangement.js'
import { CAREERS_URL, inspectNativeInventory } from './nativeContract.js'

const now = '2026-12-30T00:00:00.000Z'
const roles = [
  { title: 'Example Engineer', location: 'Mumbai' },
  { title: 'Example Analyst', location: 'Mumbai (Hybrid)' },
  { title: 'Example Coordinator', location: 'Mumbai (On-site)' },
]
const schema = roles.map(({ title }) => ({
  '@type': 'JobPosting',
  title,
  description: 'Review project requirements and coordinate delivery with the engineering team.',
  hiringOrganization: { name: 'Brainvire', url: 'https://www.brainvire.com/' },
  jobLocation: { address: { addressLocality: 'Mumbai', addressCountry: 'IN' } },
  employmentType: 'FULL_TIME',
  experienceRequirements: '3+ Years',
}))

// Synthetic authored cards and matching structured data with one shared landing URL.
const page = `<html>
  <head>
    <title>Elevate Your Career With Brainvire - Join Us</title>
    <link rel="canonical" href="${CAREERS_URL}">
    <script type="application/ld+json">${JSON.stringify({ '@graph': [
      { '@type': 'Organization', name: 'Brainvire', url: 'https://www.brainvire.com/' },
      ...schema,
    ] })}</script>
  </head>
  <body><section id="openings">${roles.map(({ title, location }) => `
    <article class="role">
      <h3>${title}<span class="tag">Engineering</span></h3>
      <div class="rmeta">
        <span>Experience <b>3+ Years</b></span>
        <span>Location <b>${location}</b></span>
        <span>Openings <b>1</b></span>
      </div>
      <a href="#" data-ms="Application: ${title}">Apply now</a>
    </article>`).join('')}
  </section></body>
</html>`

test('Brainvire uses native role identities with the shared careers URL in full and single-role runs', async () => {
  const scraper = buildScrapers().find(item => item.name === 'brainvire')
  const run = async maxJobs => {
    const jobs = await scraper.run({ now, requestIntervalMs: 0, fetchText: async () => page, maxJobs })
    return jobs.map(job => normalizeScrapedJob(job, scraper.provider))
  }

  const jobs = await run(roles.length)
  assert.equal(jobs.length, roles.length)
  assert.ok(jobs.every(job => job.sourceUrl === CAREERS_URL && job.applicationUrlIsGeneric === true))
  assert.equal(new Set(jobs.map(generateFingerprint)).size, roles.length)

  const [singleJob] = await run(1)
  const legacyJob = { ...singleJob, applicationUrlIsGeneric: false }
  legacyJob.fingerprint = generateFingerprint(legacyJob)
  const [resolved] = resolveApplicationIdentities([singleJob], [legacyJob])
  assert.equal(resolved.fingerprint, generateFingerprint(jobs[0]))
  assert.notEqual(resolved.fingerprint, legacyJob.fingerprint)
  assert.equal(resolved.previous, legacyJob)
})

test('Brainvire preserves explicit workplace modes and leaves a city-only role unspecified', () => {
  const { records } = inspectNativeInventory(page, { now })
  assert.deepEqual(records.map(job => job.remoteStatus), [null, 'Hybrid', 'On-site'])
  for (const job of records) {
    const normalized = normalizeScrapedJob(job)
    assert.equal(normalized.remoteStatus, job.remoteStatus)
    assert.equal(normalizePublicWorkArrangement(normalized.workArrangement, normalized), job.remoteStatus)
    assert.deepEqual(normalized.locations, ['Mumbai'])
  }
})

test('Brainvire keeps matching role summaries when an unreviewed script prevents roster verification', async () => {
  const fragment = '<div hidden><script src="/other-jobs.js"></script></div>'
  const html = page.replace('</body>', fragment + '</body>')
  const scraper = buildScrapers().find(item => item.name === 'brainvire')
  const calls = []
  const jobs = await scraper.run({
    now, requestIntervalMs: 0,
    fetchPage: async url => {
      calls.push(url)
      const response = new Response(html, { headers: { 'content-type': 'text/html' } })
      Object.defineProperty(response, 'url', { value: url })
      return response
    },
  })

  assert.deepEqual(calls, [CAREERS_URL, CAREERS_URL])
  assert.equal(jobs.length, roles.length)
  assert.ok(jobs.every(job => job.sourceDetailComplete === false && job.sourceDescription))
  assert.notEqual(jobs.nativeCollectionEvidence.rosterDeclarations, inspectNativeInventory(page, { now }).rosterDeclarations)
  assert.ok(jobs.nativeCollectionEvidence.rosterIssues.includes('published-roster-declarations-unverified'))
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Brainvire excludes a role that explicitly lists zero openings', async () => {
  const html = page.replace('Openings <b>1</b>', 'Openings <b>0</b>')
  const scraper = buildScrapers().find(item => item.name === 'brainvire')
  const jobs = await scraper.run({ now, requestIntervalMs: 0, fetchText: async () => html })
  assert.equal(jobs.length, roles.length - 1)
  assert.equal(jobs.nativeCollectionEvidence.records[0].closed, true)
})

test('Brainvire withholds a remote role whose applicant country conflicts with its worksite', async () => {
  const html = page.replace('Location <b>Mumbai</b>', 'Location <b>Mumbai / Remote</b>')
    .replace('"employmentType":"FULL_TIME"', '"jobLocationType":"TELECOMMUTE",'
      + '"applicantLocationRequirements":{"@type":"Country","name":"United States"},"employmentType":"FULL_TIME"')
  const scraper = buildScrapers().find(item => item.name === 'brainvire')
  const jobs = await scraper.run({ now, requestIntervalMs: 0, fetchText: async () => html })
  assert.equal(jobs.length, roles.length - 1)
  assert.equal(jobs.nativeCollectionEvidence.records[0].countryCode, null)
  assert.ok(jobs.nativeCollectionEvidence.rosterIssues.includes('native-applicant-country-conflict'))
})
