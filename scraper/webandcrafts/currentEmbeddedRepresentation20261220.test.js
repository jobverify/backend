import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {embeddedRole} from './currentEmbeddedDetail20261220.js'
import {runEmbeddedCurrent} from './currentEmbeddedRun20261220.js'
import {mutateEmbeddedFlight} from './testSupport/embeddedFlightMutation20261220.js'

const bytes = readFileSync(new URL('./fixtures/current-role-openings20261220.json.gz', import.meta.url))
const fixture = JSON.parse(gunzipSync(bytes))
const sha = value => createHash('sha256').update(value).digest('hex')
assert.equal(sha(bytes), '15ccf519f8edf9fb3f00e24e0705b45487a4e1ecd1307a802448f1975d21bd98')
assert.equal(fixture.originalSourceSHA256, '29e1595c64776a0978c187c15bbbfa819696b3f4be26eb13e43378713e85b5b8')
assert.equal(fixture.publisherSHA256, 'c5f2d17d843539f576d67706534c8bc050fdf73e8377a21686eb1d0677d86300')
assert.equal(fixture.roles.length, 35)
for (const role of fixture.roles) {
  assert.equal(Buffer.byteLength(role.html), role.bodyBytes)
  assert.equal(sha(role.html), role.bodySHA256)
}
const read = (role, html = role.html) => embeddedRole(html, role.row, {responseUrl: role.responseUrl, observedAt: role.observedAt})
const find = id => {
  const role = fixture.roles.find(value => value.id === id)
  assert.ok(role, id)
  return role
}
const held = fixture.roles.filter(role => !role.baselineOpening.sourceDetailComplete)
assert.equal(held.length, 14)
for (const role of held.filter(value => value.id !== '85')) test(`genuine opening ${role.id} retains complete criteria after only reviewed representation differences`, () => {
  const job = read(role)
  assert.equal(job.sourceDetailComplete, true, JSON.stringify(job.sourceCriteriaHolds))
  assert.deepEqual(JSON.parse(JSON.stringify(job)), {...role.baselineOpening,
    sourceCriteriaHolds: [], sourceDetailComplete: true, sourceDetailStatus: 'complete', sourceDetailFailureKind: null})
  assert.equal(job.country, null)
  assert.equal(job.sourceCountryScopeUnresolved, true)
  assert.equal(job.postingDate, null)
  assert.equal(job.closingDate, null)
  assert.equal(job.detailClosingQualified, false)
  assert.equal(job.lifecycleCleanupAllowed, false)
})

test('genuine opening 85 retains its meaningful unrendered prerequisites and benefits hold unchanged', () => {
  const role = find('85'), job = read(role)
  assert.deepEqual(JSON.parse(JSON.stringify(job)), role.baselineOpening)
  assert.equal(job.sourceDetailComplete, false)
  assert.match(job.sourceCriteriaHolds.join(' '), /unrendered native pre_requirements/)
  assert.match(job.sourceCriteriaHolds.join(' '), /unrendered native benefits/)
  assert.match(job.sourceNativeRoleModel.pre_requirements, /Take ownership of performance strategies/)
  assert.match(job.sourceNativeRoleModel.benefits, /performance marketing career with Webandcrafts/)
  assert.equal(job.country, null)
})

test('the other 21 genuine opening results remain exactly unchanged', () => {
  const healthy = fixture.roles.filter(role => role.baselineOpening.sourceDetailComplete)
  assert.equal(healthy.length, 21)
  for (const role of healthy) assert.deepEqual(JSON.parse(JSON.stringify(read(role))), role.baselineOpening)
})

const assertHold = (role, html, pattern) => {
  const job = read(role, html)
  assert.equal(job.sourceDetailComplete, false)
  assert.match(job.sourceCriteriaHolds.join(' '), pattern)
  assert.equal(job.country, null)
  return job
}
for (const name of ['pre_requirements', 'benefits']) test(`synthetic meaningful unrendered ${name} remains retained and held`, () => {
  const role = find('61'), value = '<p>Active professional licence required.</p>'
  const html = mutateEmbeddedFlight(role.html, 'jobData', owner => { owner.jobData[name] = value })
  const job = assertHold(role, html, new RegExp('unrendered native ' + name))
  assert.equal(job.sourceNativeRoleModel[name], value)
})

for (const value of ['<p> </p>', '<p hidden>Hidden certification required.</p>', '<img src="/eligibility.png">']) test(`synthetic unreviewed optional markup ${value} is not the exact empty representation`, () => {
  const role = find('61')
  const html = mutateEmbeddedFlight(role.html, 'jobData', owner => { owner.jobData.pre_requirements = value })
  const job = assertHold(role, html, /unrendered native pre_requirements/)
  assert.equal(job.sourceNativeRoleModel.pre_requirements, value)
})

test('synthetic designation ID mismatch remains an identity hold', () => {
  const role = find('63')
  const html = mutateEmbeddedFlight(role.html, 'jobData', owner => { owner.jobData.designation_data.id++ })
  assertHold(role, html, /designation identity/)
})

test('synthetic missing designation taxonomy name remains malformed evidence', () => {
  const role = find('63')
  const html = mutateEmbeddedFlight(role.html, 'jobData', owner => { owner.jobData.designation_data.name = '' })
  assertHold(role, html, /designation identity/)
})

test('synthetic hidden native paragraph remains held before publisher paragraph removal', () => {
  const role = find('86'), value = '<p hidden>Hidden professional certification required.</p>'
  const html = mutateEmbeddedFlight(role.html, 'jobData', owner => { owner.jobData.about += value })
  const job = assertHold(role, html, /hidden or embedded native about/)
  assert.ok(job.sourceNativeSelectedCriteria.about.resolved.endsWith(value))
})

test('synthetic native criterion omitted from rendered HTML still prevents complete-detail credit', () => {
  const role = find('86'), value = '<p>Additional professional certification required.</p>'
  const html = mutateEmbeddedFlight(role.html, 'jobData', owner => { owner.jobData.about += value })
  const job = assertHold(role, html, /rendered role criteria differ/)
  assert.ok(job.sourceNativeSelectedCriteria.about.resolved.endsWith(value))
  assert.doesNotMatch(job.sourceDescription, /Additional professional certification/)
})

test('synthetic closing taxonomy change remains part of full native criteria reconciliation', async () => {
  const role = find('60'), index = 'https://webandcrafts.com/careers/job-openings'
  const closingHTML = mutateEmbeddedFlight(role.html, 'jobData', owner => { owner.jobData.designation_data.name = 'Different taxonomy label' })
  let roleReads = 0
  const calls = []
  const jobs = await runEmbeddedCurrent({maxJobs: 1, requestIntervalMs: 0, now: () => role.observedAt,
    fetchImpl: async (url, init) => {
      calls.push(url)
      assert.equal(init.credentials, 'omit'); assert.equal(init.redirect, 'manual')
      let html
      if (url === index) html = fixture.listingHTML
      else {
        assert.equal(url, role.row.url)
        html = ++roleReads === 1 ? role.html : closingHTML
      }
      return Object.defineProperties(new Response(html, {headers: {'content-type': 'text/html'}}),
        {url: {value: url}, redirected: {value: false}})
    }})
  assert.deepEqual(calls, [index, role.row.url, role.row.url, index])
  const observation = jobs.nativeCollectionEvidence.observations[0]
  assert.equal(observation.opening.sourceDetailComplete, true)
  assert.equal(observation.closing.sourceDetailComplete, true)
  assert.match(observation.holds.join(' '), /native role criteria or identity changed at closing/)
  assert.equal(observation.job.sourceDetailComplete, false)
  assert.equal(observation.job.detailClosingQualified, false)
  assert.equal(observation.closing.sourceNativeRoleModel.designation_data.name, 'Different taxonomy label')
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
})
