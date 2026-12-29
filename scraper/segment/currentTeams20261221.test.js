import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import test from 'node:test'

import { createSegmentScraper, isExplicitSegmentRole } from './script.js'

const fixture = (name, expectedHash) => {
  const bytes = fs.readFileSync(new URL('./fixtures/' + name, import.meta.url))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expectedHash)
  return JSON.parse(bytes)
}
const search = fixture('current20261221-search.json', '6e6e78dcb429c79f01f321f98d6485f4dc5f6ccd72e3c5280cea93b80c60c130')
const detail = fixture('current20261221-first-detail.json', '983600e26a363c4f165b1fa59833773f1b5a6984ee25c4a26dc8a129ee15a8cf')
const description = detail.data.jobDescription
const membership = 'on Twilio’s Voice, Platform Application &amp; Segment teams'
assert(description.includes(membership), 'The original current description supplies the shared-team membership')
assert.equal(search.data.positions[0].id, detail.data.id)

test('the genuine current first role explicitly joins plural Segment teams', () => {
  assert.equal(isExplicitSegmentRole(detail.data.name + ' ' + description), true)
})

test('a fixture-derived one-role projection retains complete native criteria and explicit India/date evidence', async () => {
  // This is an injected one-role projection, not the complete two-row native search
  // or a replay of the default network path. The saved detail included the native
  // queried_location parameter; the legacy callback contract does not add it.
  const projected = structuredClone(search)
  projected.data.positions = [structuredClone(search.data.positions[0])]
  projected.data.count = 1
  const calls = []
  const jobs = await createSegmentScraper({ now: () => '2026-12-21T01:09:25.035Z' }).run({
    fetchJson: async (url, options) => {
      calls.push(url)
      assert.equal(options.method, 'GET')
      const request = new URL(url)
      assert.equal(request.origin, 'https://jobs.twilio.com')
      if (request.pathname === '/api/pcsx/search') {
        assert.deepEqual([...request.searchParams], [
          ['domain', 'twilio.com'], ['query', 'Segment'], ['location', 'India'], ['start', '0'],
        ])
        return structuredClone(projected)
      }
      assert.equal(request.pathname, '/api/pcsx/position_details')
      assert.equal(request.searchParams.get('position_id'), String(detail.data.id))
      assert.equal(request.searchParams.get('domain'), 'twilio.com')
      assert.equal(request.searchParams.get('hl'), 'en')
      return structuredClone(detail)
    },
  })
  assert.equal(calls.length, 2)
  assert.equal(jobs.length, 1)
  const [job] = jobs
  assert.equal(job.jobId, detail.data.id)
  assert.equal(job.title, detail.data.name)
  assert.equal(job.company, 'Segment') // Existing source label; native shared-team context is retained below.
  assert.equal(job.country, 'India')
  assert.equal(job.location, 'Remote - India')
  assert.equal(job.postingDate, '2026-12-14')
  assert.equal(job.sourceUrl, detail.data.publicUrl)
  assert.equal(job.jobDescription, description)
  assert(description.includes('2+ years of Technical Support Experience'))
  assert(description.includes('Required') && description.includes('Desired'))
  assert(description.includes('one or both weekend days'))
  assert(description.includes('Karnataka, Telangana, Tamil Nadu, Maharashtra &amp; Delhi'))
  assert.equal(job.experienceRequired, null)
})

test('a product-only mutation of the full current description does not establish Segment team membership', () => {
  const productOnly = description.replace(membership, 'on Twilio’s Voice and Platform Application teams')
    + '<p>Experience integrating Segment customer products is a bonus.</p>'
  assert.equal(isExplicitSegmentRole(detail.data.name + ' ' + productOnly), false)
})

test('keyword relevance alone does not establish Segment employment', () => {
  assert.equal(isExplicitSegmentRole('<p>Support customers using Segment and other analytics products.</p>'), false)
  assert.equal(isExplicitSegmentRole('Segment Technical Support Engineer 2'), false)
})

test('near words do not become an explicit team match', () => {
  assert.equal(isExplicitSegmentRole('Twilio segmentation teams'), false)
  assert.equal(isExplicitSegmentRole('Segment teamwork tools'), false)
  assert.equal(isExplicitSegmentRole('Segment teammates customer software'), false)
})

test('the existing singular and named-brand contracts remain accepted', () => {
  assert.equal(isExplicitSegmentRole('<p>Join our Segment team.</p>'), true)
  assert.equal(isExplicitSegmentRole('<p>Twilio Segment platform engineering.</p>'), true)
  assert.equal(isExplicitSegmentRole('<p>Build the Segment data platform.</p>'), true)
})
