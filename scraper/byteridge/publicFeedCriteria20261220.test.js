import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { run } from './script.js'
import { PROXY_URL } from './nativeContract.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(readFileSync(new URL('./test-data/current-public-inventory-20261220.json', import.meta.url)))
const original = JSON.parse(fixture.packets.find(packet => packet.url === PROXY_URL).body)
const affected = original.Result[0].JobId
const criterion = 'Additional mandatory qualification: current regulated laboratory certification.'

async function collect(change = () => {}) {
  let calls = 0, feedReads = 0
  const jobs = await run({ now: fixture.capturedAt, requestIntervalMs: 0, fetchImpl: async (url, init) => {
    calls++
    const packet = fixture.packets.find(value => value.url === url && value.method === init.method)
    assert.ok(packet, 'Only captured, declared public routes are permitted')
    assert.equal(init.redirect, 'manual')
    let body = packet.body
    if (url === PROXY_URL) {
      assert.equal(init.body, '{}')
      const value = JSON.parse(body)
      change(value.Result[0], ++feedReads)
      body = JSON.stringify(value)
    }
    return Object.defineProperty(new Response(body, { status: 200, headers: packet.headers }), 'url', { value: packet.responseURL })
  } })
  assert.equal(calls, 19)
  assert.equal(feedReads, 3)
  return jobs
}

function heldOne(jobs) {
  assert.equal(jobs.length, 4)
  assert.equal(jobs.some(job => job.id === affected), false)
  assert.ok(jobs.every(job => job.country === 'India' && job.sourceDetailComplete && job.nativeCriteriaTextComplete))
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeInventoryEvidence.companyWideTotal, null)
  return jobs.nativeInventoryEvidence.heldNativeRecords.filter(row => row.jobId === affected)
}

test('genuine public feed retains all five complete India roles and full original records', async () => {
  const jobs = await collect()
  assert.equal(jobs.length, 5)
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeInventoryEvidence.companyWideTotal, null)
  for (const job of jobs) {
    const row = original.Result.find(value => value.JobId === job.id)
    assert.deepEqual(job.nativeSourceRecord.finalCorporateFeedRecord, row)
    assert.equal(job.nativeDescriptionSections.JobDescriptionV2, row.JobDescriptionV2)
    assert.deepEqual(job.nativeExperience, row.Experience)
    if (Object.keys(row.Experience).length === 0) assert.equal(job.experienceRequired, null)
    assert.ok(job.sourceDetailComplete && job.nativeCriteriaTextComplete)
  }
})

for (const [phase, include] of [
  ['every feed', () => true],
  ['opening feed only', count => count === 1],
  ['closing feed only', count => count === 2],
  ['final census only', count => count === 3],
]) test('unreviewed mandatory eligibility in ' + phase + ' holds only its role', async () => {
  const jobs = await collect((row, count) => { if (include(count)) row.AdditionalMandatoryEligibility = criterion })
  const holds = heldOne(jobs)
  assert.ok(holds.some(row => (row.corporateFeedRecord || row.finalCorporateFeedRecord)?.AdditionalMandatoryEligibility === criterion))
  assert.ok(holds.some(row => row.nativePublicRoleHTML || row.openingNativeSourceRecord?.nativePublicRoleHTML || row.closingNativeSourceRecord?.nativePublicRoleHTML))
})

for (const [name, change] of [
  ['nested experience field', row => { row.Experience.AdditionalMandatoryEligibility = criterion }],
  ['nested custom field definition', row => { row.AdditionalFields[0].JobCustomField.AdditionalMandatoryEligibility = criterion }],
  ['new custom eligibility field', row => { row.AdditionalFields.push({ JobCustomField: { FieldName: 'AdditionalMandatoryEligibility', FieldDescription: 'Eligibility', IsMandatory: true }, Value: criterion }) }],
]) test('unreviewed ' + name + ' cannot leave complete criteria asserted', async () => {
  const jobs = await collect(row => change(row))
  const holds = heldOne(jobs)
  assert.ok(holds.some(row => JSON.stringify(row.corporateFeedRecord).includes(criterion)))
})

test('an unread criteria video appearing only in the final census holds its role', async () => {
  const video = 'https://example.invalid/unread-role-criteria-video'
  const jobs = await collect((row, count) => { if (count === 3) row.JobDescriptionVideoUrl = video })
  const holds = heldOne(jobs)
  assert.ok(holds.some(row => row.finalCorporateFeedRecord?.JobDescriptionVideoUrl === video))
})

test('final vacancy-count drift is compared as relevant native role evidence', async () => {
  const jobs = await collect((row, count) => { if (count === 3) row.NumberOfVacancy += 1 })
  const holds = heldOne(jobs)
  assert.ok(holds.some(row => row.reason === 'native-role-criteria-changed-during-closing' && row.finalCorporateFeedRecord.NumberOfVacancy === 2))
})

test('known logo and audit timestamps remain retained without blocking healthy criteria', async () => {
  const jobs = await collect((row, count) => {
    if (count !== 3) return
    row.CompanyLogo = 'https://example.invalid/updated-corporate-logo'
    row.CreatedDate = '2026-12-01T00:00:00Z'
    row.UpdatedDate = '2026-12-20T18:00:00Z'
  })
  assert.equal(jobs.length, 5)
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  const job = jobs.find(row => row.id === affected)
  assert.equal(job.nativeSourceRecord.finalCorporateFeedRecord.CompanyLogo, 'https://example.invalid/updated-corporate-logo')
  assert.equal(job.nativePublicationDate, original.Result[0].PublishedDate)
  assert.equal(job.sourceDetailComplete, true)
})
