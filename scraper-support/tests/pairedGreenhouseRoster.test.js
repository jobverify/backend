import assert from 'node:assert/strict'
import test from 'node:test'
import { explicitGreenhouseWorksites, feedPublicRow, runPairedGreenhouseRoster } from '../native-sources/declaredGreenhouse/pairedPublicRoster.js'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const token = 'public-roster-fixture'
const feed = `https://boards-api.greenhouse.io/v1/boards/${token}/jobs?content=true`
const site = 'https://example.org/careers'
const employer = 'Public Roster Fixture'
const url = `https://job-boards.greenhouse.io/${token}/jobs/7204001`
const provider = { source: 'publicrosterfixture', companyName: employer, atsPlatform: 'greenhouse',
  boardToken: token, companyCareerPage: site, countryFilter: 'India', sourceScopeComplete: false }
const role = location => ({ id: 7204001, internal_job_id: 604005, title: 'Operations Analyst',
  company_name: employer, absolute_url: url, location: { name: location },
  offices: [], metadata: [], first_published: '2026-12-01T12:30:00Z', updated_at: '2026-12-15T17:00:00Z',
  content: '&lt;p&gt;Own inventory reconciliation, review invoices, and report on monthly operating metrics for local teams.&lt;/p&gt;',
})

function replay(location, changeClosing) {
  const opening = role(location)
  let reads = 0
  const profile = { employer, surface: site, feed, worksites: record => explicitGreenhouseWorksites(record),
    isPostingUrl: row => row.url === url, readPublisher: async () => ({ rows: [feedPublicRow(opening)] }) }
  const options = { fetchImpl: async (requested, init) => {
    assert.equal(requested, feed)
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    reads++
    if (reads === 2) assert.equal(init.cache, 'no-store')
    const row = reads === 2 && changeClosing ? changeClosing(opening) : opening
    const reply = Response.json({ jobs: [row], meta: { total: 1 } })
    return Object.defineProperty(reply, 'url', { value: requested })
  } }
  return runPairedGreenhouseRoster(provider, profile, options)
}

test('paired Greenhouse scope keeps a full India role and its native publication date', async () => {
  const jobs = await replay('Bengaluru, Karnataka, India')
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs[0].postingDate, '2026-12-01T12:30:00Z')
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('paired Greenhouse evidence distinguishes an explicit foreign scope from unspecified remote scope', async () => {
  const foreign = await replay('Remote - Australia')
  assert.deepEqual(foreign, [])
  assert.equal(readInventoryEvidence(foreign).status, 'verified-empty')
  assert.deepEqual(foreign.nativeCollectionEvidence.nativeWorksiteCountries[0].countries, ['Australia'])
  const remote = await replay('Remote')
  assert.equal(readInventoryEvidence(remote).status, 'coverage-gap')
  assert.deepEqual(remote.nativeCollectionEvidence.unresolvedWorksiteIds, [7204001])
})

test('paired Greenhouse evidence rejects changes to native role details during collection', async () => {
  await assert.rejects(replay('Bengaluru, Karnataka, India', row => ({ ...row, content: 'Changed public description' })),
    /opening and closing native rosters disagree/)
})
