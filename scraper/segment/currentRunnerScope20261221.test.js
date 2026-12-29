import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import test from 'node:test'

import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { isCompleteScraperAttempt, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'

const fixture = (name, expectedHash) => {
  const bytes = fs.readFileSync(new URL('./fixtures/' + name, import.meta.url))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expectedHash)
  return JSON.parse(bytes)
}
const search = fixture('current20261221-search.json', '6e6e78dcb429c79f01f321f98d6485f4dc5f6ccd72e3c5280cea93b80c60c130')
const details = [
  fixture('current20261221-first-detail.json', '983600e26a363c4f165b1fa59833773f1b5a6984ee25c4a26dc8a129ee15a8cf'),
  fixture('current20261221-second-detail.json', '71c7b5bb3fdc6ca8e2e441fdaa960b9f59ea249f479a7154ae0316a86bffc0d7'),
]
const registeredFixture = async ({ singularMutation = false } = {}) => {
  const matches = getScraperCatalog().filter(provider => provider.source === 'segment')
  assert.equal(matches.length, 1)
  const provider = matches[0]
  assert.equal(provider.adapter, 'script')
  assert.match(provider.modulePath, /segment[\\/]script\.js$/)
  assert.equal(provider.companyCareerPage, 'https://jobs.twilio.com/careers')
  const calls = []
  // Saved native JSON is injected through the existing callback seam. This
  // checks actual registration and runner semantics, not the default transport
  // or an exact HTTP replay: current saved details include queried_location.
  const jobs = await createCatalogScraper(provider).run({
    fetchJson: async (url, options) => {
      calls.push(url)
      assert.equal(options.method, 'GET')
      const request = new URL(url)
      assert.equal(request.origin, 'https://jobs.twilio.com')
      if (request.pathname === '/api/pcsx/search') {
        assert.deepEqual([...request.searchParams], [
          ['domain', 'twilio.com'], ['query', 'Segment'], ['location', 'India'], ['start', '0'],
        ])
        return structuredClone(search)
      }
      assert.equal(request.pathname, '/api/pcsx/position_details')
      const id = request.searchParams.get('position_id')
      const original = details.find(detail => String(detail.data.id) === id)
      assert.ok(original, 'Only the two native listing identities may be requested')
      assert.deepEqual([...request.searchParams], [
        ['position_id', id], ['domain', 'twilio.com'], ['hl', 'en'],
      ])
      const result = structuredClone(original)
      if (singularMutation) {
        assert(result.data.jobDescription.includes('Segment teams'))
        result.data.jobDescription = result.data.jobDescription.replace('Segment teams', 'Segment team')
      }
      return result
    },
  })
  assert.equal(calls.length, 3)
  return { provider, jobs }
}

const assertIncompleteScope = (provider, jobs) => {
  assert.equal(jobs.length, 2)
  assert.equal(readInventoryEvidence(jobs), null)
  const assessment = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(assessment.rawJobs, 2)
  assert.equal(assessment.indiaJobs, 2)
  assert.equal(assessment.runnerOutcome.success, true)
  assert.equal(assessment.runnerOutcome.partial, true)
  assert.equal(assessment.runnerOutcome.processingComplete, true)
  assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome), false)
  assert.deepEqual(assessment.cleanupOptions, { replaceExisting: false })
  assert.equal(assessment.inventoryEvidence, null)
  assert.equal(assessment.runnerOutcome.companyTotalsKnown ?? null, null)
  assert.equal(assessment.runnerOutcome.companyTotalJobs ?? null, null)
  assert.equal(assessment.runnerOutcome.sourceScopeComplete ?? null, null)
  return assessment
}

test('actual registration already keeps recovered roles partial and cleanup disabled without complete inventory evidence', async () => {
  // This explicit singular mutation passes the original source and isolates
  // existing runner safety from the separate genuine plural-membership defect.
  const { provider, jobs } = await registeredFixture({ singularMutation: true })
  assertIncompleteScope(provider, jobs)
})

test('both genuine current shared-team roles retain full criteria and the same incomplete runner scope', async () => {
  const { provider, jobs } = await registeredFixture()
  assertIncompleteScope(provider, jobs)
  for (const [index, job] of jobs.entries()) {
    const original = details[index].data
    assert.equal(job.jobId, original.id)
    assert.equal(job.title, original.name)
    assert.equal(job.jobDescription, original.jobDescription)
    assert.equal(job.postingDate, original.efcustomTextPostDate[0])
    assert.equal(job.country, 'India')
    assert.equal(job.location, 'Remote - India')
    assert.equal(job.sourceUrl, original.publicUrl)
    assert.equal(job.company, 'Segment') // Existing catalog label, not inferred native employer.
    assert(job.jobDescription.includes('At Twilio,'))
    assert(job.jobDescription.includes('Voice, Platform Application &amp; Segment teams'))
    assert(job.jobDescription.includes('2+ years of Technical Support Experience'))
    assert(job.jobDescription.includes('one or both weekend days'))
    assert(job.jobDescription.includes('Karnataka, Telangana, Tamil Nadu, Maharashtra &amp; Delhi'))
    assert.equal(job.experienceRequired, null)
  }
})
