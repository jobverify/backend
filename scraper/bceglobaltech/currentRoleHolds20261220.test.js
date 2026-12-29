import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { run } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-prefix-20261220.json.gz', import.meta.url))))
for (const packet of fixture.packets) assert.equal(createHash('sha256').update(packet.body).digest('hex'), packet.sha256)
const GOOD = '147575000039670411', CONFLICT = '147575000032980567'
const API = 'https://bceglobaltech.zohorecruit.in/recruit/v2/public/Job_Openings'
const QUERY = '?source=CareerSite&pagename=Careers'
const CORPORATE = 'https://uh2nqa8l04.execute-api.ca-central-1.amazonaws.com/prod/joblist'
const originals = new Map(fixture.packets.map(packet => [packet.url, packet]))
const jsonChange = (packet, mutate) => { const value = JSON.parse(packet.body); mutate(value); packet.body = JSON.stringify(value) }
const corporateChange = (packet, mutate) => jsonChange(packet, outer => {
  const body = JSON.parse(outer.body), data = JSON.parse(body.data)
  mutate(data.jobs); body.data = JSON.stringify(data); outer.body = JSON.stringify(body)
})
// This deliberately reuses genuine bytes for simulated closing reads. Fourteen
// details were never reached by the failed acquisition and remain unavailable.
// It is a behavior control, not a full native inventory capture or exact replay.
function savedOptions(mutate = () => {}) {
  const calls = [], counts = new Map()
  const load = (url, init = {}) => {
    init.signal?.throwIfAborted(); calls.push(url)
    const original = originals.get(url)
    if (!original) throw Object.assign(Error('Uncaptured native detail is unavailable in the fixture'), { fixtureBoundary: true })
    const index = counts.get(url) ?? 0; counts.set(url, index + 1)
    const packet = structuredClone(original); mutate(packet, index)
    return packet
  }
  return { calls, detailConcurrency: 1, now: () => fixture.capturedAt,
    fetchPage: async (url, init) => { const packet = load(url, init); return { status: packet.status, url: packet.finalUrl, html: packet.body, contentType: packet.contentType } },
    fetchJson: async (url, init) => JSON.parse(load(url, init).body),
  }
}
const explicitGood = (packet, index) => {
  if (packet.url === API + '/' + GOOD + QUERY) jsonChange(packet, data => { data.data[0].Country = 'India' })
  return index
}
const observations = jobs => {
  assert.equal(jobs.nativeCollectionEvidence?.source, 'bceglobaltech')
  return jobs.nativeCollectionEvidence.observations
}

test('genuine conflicting corporate title is retained as an individual hold without aborting the other observations', async () => {
  const jobs = await run(savedOptions()), rows = observations(jobs)
  assert.equal(rows.length, 37)
  assert.equal(jobs.length, 0, 'Untyped Bengaluru location cannot be promoted to an India country')
  const held = rows.find(row => row.id === CONFLICT)
  assert.equal(held.openingCorporate.jobTitle, 'Senior Salesforce Revenue Vlcoity Cloud')
  assert.equal(held.openingDetail.Posting_Title, 'Senior Salesforce Developer')
  assert.match(held.holds.join(' '), /corporate.*title|title.*corporate/i)
  assert.equal(rows.filter(row => row.openingDetail).length, 23)
  assert.equal(rows.filter(row => row.closingDetail).length, 23)
  assert.equal(rows.find(row => row.id === GOOD).job.country, null)
  assert.match(rows.find(row => row.id === GOOD).holds.join(' '), /country.*unresolved/i)
  assert.equal(readSourceObservationEvidence(jobs, 'bceglobaltech').observedVacancyCount, 37)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

test('one explicitly typed India sibling survives the unrelated title hold with both full native and corporate records', async () => {
  const jobs = await run(savedOptions(explicitGood)), rows = observations(jobs)
  assert.equal(jobs.length, 1); assert.equal(jobs[0].jobId, GOOD)
  assert.equal(jobs[0].countryEvidence.field, 'Country')
  assert.equal(jobs[0].sourceNativeWorkProfile, 'Option 1')
  const row = rows.find(entry => entry.id === GOOD)
  assert.equal(row.openingDetail.Job_Description, row.closingDetail.Job_Description)
  assert.equal(row.openingCorporate.jobDescription, row.closingCorporate.jobDescription)
  assert.equal(row.job.sourceRawDescriptionHtml, row.openingDetail.Job_Description)
  assert.equal(row.holds.length, 0)
  assert.equal(rows.find(entry => entry.id === CONFLICT).holds.length > 0, true)
})

test('additional corporate mandatory criteria cannot be silently omitted from an otherwise eligible native role', async () => {
  const jobs = await run(savedOptions((packet, index) => {
    explicitGood(packet, index)
    if (packet.url === CORPORATE) corporateChange(packet, rows => { rows.find(row => row.jobOpeningId === GOOD).requiredQualification = ['Professional certification required'] })
  }))
  assert.equal(jobs.length, 0)
  const row = observations(jobs).find(entry => entry.id === GOOD)
  assert.deepEqual(row.openingCorporate.requiredQualification, ['Professional certification required'])
  assert.match(row.holds.join(' '), /requiredQualification|corporate.*criteria/i)
})

test('an unknown native eligibility field is retained and held for only its own role', async () => {
  const jobs = await run(savedOptions((packet, index) => {
    explicitGood(packet, index)
    if (packet.url === API + '/' + GOOD + QUERY) jsonChange(packet, data => { data.data[0].Additional_Mandatory_Eligibility = 'Professional certification required' })
  }))
  const rows = observations(jobs), row = rows.find(entry => entry.id === GOOD)
  assert.equal(jobs.length, 0)
  assert.equal(row.openingDetail.Additional_Mandatory_Eligibility, 'Professional certification required')
  assert.match(row.holds.join(' '), /Additional_Mandatory_Eligibility/)
  assert.equal(rows.filter(entry => entry.holds.some(reason => reason.includes('Additional_Mandatory_Eligibility'))).length, 1)
})

test('matching raw descriptions cannot hide criteria that the corporate renderer makes visible by stripping styles', async () => {
  const extra = '<div style="display:none">Additional professional certification is required.</div>'
  const jobs = await run(savedOptions((packet, index) => {
    explicitGood(packet, index)
    if (packet.url === API + '/' + GOOD + QUERY) jsonChange(packet, data => { data.data[0].Job_Description += extra })
    if (packet.url === CORPORATE) corporateChange(packet, rows => { rows.find(row => row.jobOpeningId === GOOD).jobDescription += extra })
  }))
  const row = observations(jobs).find(entry => entry.id === GOOD)
  assert.equal(jobs.length, 0)
  assert.match(row.openingDetail.Job_Description, /Additional professional certification/)
  assert.match(row.openingCorporate.jobDescription, /Additional professional certification/)
  assert.match(row.holds.join(' '), /hidden|inert|style-dependent/i)
})

test('a changed closing corporate description is retained and prevents qualification of that role', async () => {
  const jobs = await run(savedOptions((packet, index) => {
    explicitGood(packet, index)
    if (packet.url === CORPORATE && index > 0) corporateChange(packet, rows => { rows.find(row => row.jobOpeningId === GOOD).jobDescription += '<p>Additional professional certification is required.</p>' })
  }))
  const row = observations(jobs).find(entry => entry.id === GOOD)
  assert.equal(jobs.length, 0)
  assert.match(row.closingCorporate.jobDescription, /Additional professional certification/)
  assert.match(row.holds.join(' '), /closing.*corporate|corporate.*closing/i)
})

test('a changed closing native detail is preserved and cannot retain full-criteria qualification', async () => {
  const jobs = await run(savedOptions((packet, index) => {
    explicitGood(packet, index)
    if (packet.url === API + '/' + GOOD + QUERY && index > 0) jsonChange(packet, data => { data.data[0].Job_Description += '<p>Additional professional certification is required.</p>' })
  }))
  const row = observations(jobs).find(entry => entry.id === GOOD)
  assert.equal(jobs.length, 0)
  assert.match(row.closingDetail.Job_Description, /Additional professional certification/)
  assert.match(row.holds.join(' '), /closing.*detail|detail.*closing/i)
})

test('a missing final native listing row remains retained with unverified closure and no cleanup', async () => {
  const jobs = await run(savedOptions((packet, index) => {
    explicitGood(packet, index)
    if (packet.url === API + QUERY && index > 0) jsonChange(packet, data => { data.data = data.data.filter(row => row.id !== GOOD) })
  }))
  const row = observations(jobs).find(entry => entry.id === GOOD)
  assert.equal(jobs.length, 0); assert.equal(row.closingListing, null)
  assert.equal(row.openingDetail.id, GOOD)
  assert.match(row.holds.join(' '), /closing.*(missing|unavailable)|missing.*closing/i)
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
})

test('foreign native detail identity remains a source failure instead of being accepted as a corporate title change', async () => {
  await assert.rejects(run(savedOptions(packet => {
    if (packet.url === API + '/147575000039727338' + QUERY) jsonChange(packet, data => { data.data[0].id = '147575000000000001' })
  })), /native listing\/detail role identity changed/)
})

test('caller cancellation preserves the exact opaque reason before any read', async () => {
  const reason = Object.freeze({ bceCallerCancelled: true }), settings = savedOptions()
  await assert.rejects(run({ ...settings, signal: AbortSignal.abort(reason) }), error => error === reason)
  assert.equal(settings.calls.length, 0)
})
