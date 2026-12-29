import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { inspectBceRoleCriteria } from './roleEvidence20261220.js'
import { run } from './script.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-descriptions-20261220.json.gz', import.meta.url))))
assert.equal(fixture.packets.length, 82)
for (const packet of fixture.packets) assert.equal(createHash('sha256').update(packet.body).digest('hex'), packet.sha256)
const payload = number => JSON.parse(fixture.packets[number - 1].body)
const listings = new Map(payload(5).data.map(row => [row.id, row]))
const corporate = new Map(JSON.parse(JSON.parse(payload(3).body).data).jobs.map(row => [row.jobOpeningId, row]))
const native = new Map(fixture.packets.slice(5, 42).map(packet => JSON.parse(packet.body).data[0]).map(row => [row.id, row]))
const closing = new Map(fixture.packets.slice(42, 79).map(packet => JSON.parse(packet.body).data[0]).map(row => [row.id, row]))
const carriers = readNativeDocument(fixture.packets[3].body).nodes(node => node.tag === 'input' && node.attrs.id === 'jobs')
assert.equal(carriers.length, 1)
const embedded = new Map(JSON.parse(carriers[0].attrs.value).map(row => [row.id, row]))
const FORMAT_IDS = ['147575000029674171', '147575000039882701', '147575000039727381', '147575000031105624',
  '147575000038727361', '147575000012910462', '147575000039626834', '147575000036632928',
  '147575000036290204', '147575000035344484', '147575000032980567', '147575000030485176',
  '147575000029942453', '147575000032980547']
const GOOD = '147575000039670411', TITLE_CONFLICT = '147575000032980567'
const INPUT = '147575000039727381', WORD = '147575000038727361'
const records = id => structuredClone({ listing: listings.get(id), detail: native.get(id), corporate: corporate.get(id) })
const conflicts = evidence => evidence.holds.filter(hold => /description-conflict/.test(hold))
const replaceDescriptions = (entry, nativeSuffix, listingSuffix = nativeSuffix, corporateSuffix = nativeSuffix) => {
  entry.detail.Job_Description += nativeSuffix
  entry.listing.Job_Description += listingSuffix
  entry.corporate.jobDescription += corporateSuffix
}

for (const id of FORMAT_IDS) {
  test('genuine inline/zero-width publisher representation keeps full description criteria: ' + id, () => {
    const input = records(id), before = structuredClone(input)
    const evidence = inspectBceRoleCriteria(input)
    assert.deepEqual(conflicts(evidence), [], native.get(id).Posting_Title)
    assert.deepEqual(evidence.holds, [], 'This helper checks criteria only; the collector separately retains country and title holds')
    assert.equal((evidence.nativeDescription.match(/\u200B/g) || []).length,
      (input.detail.Job_Description.match(/\u200B/g) || []).length, 'Zero-width source characters remain preserved in extracted text')
    assert.deepEqual(input, before, 'Raw source records must remain byte-equivalent JSON data')
    assert.deepEqual(closing.get(id), native.get(id), 'The independently acquired native closing record agrees')
    const boardEvidence = inspectBceRoleCriteria({ ...input, listing: embedded.get(id) })
    assert.deepEqual(boardEvidence.holds, [])
  })
}

test('all 23 previously agreeing genuine descriptions retain their complete criteria and raw records', () => {
  const healthy = [...native.keys()].filter(id => !FORMAT_IDS.includes(id))
  assert.equal(healthy.length, 23)
  for (const id of healthy) {
    const input = records(id), original = structuredClone(input)
    assert.deepEqual(inspectBceRoleCriteria(input).holds, [], id)
    assert.deepEqual(input, original)
  }
})

function savedOptions(mutate = () => {}) {
  const queues = new Map(), calls = []
  for (const packet of fixture.packets) {
    if (!queues.has(packet.url)) queues.set(packet.url, [])
    queues.get(packet.url).push(packet)
  }
  const load = (url, init = {}) => {
    init.signal?.throwIfAborted()
    const original = queues.get(url)?.shift()
    assert(original, 'Only saved genuine requests are allowed: ' + url)
    const packet = structuredClone(original)
    calls.push(url); mutate(packet)
    return packet
  }
  return { calls, queues, detailConcurrency: 1, now: () => fixture.capturedAt,
    fetchPage: async (url, init) => { const packet = load(url, init); return { status: packet.status, url: packet.finalUrl, html: packet.body, contentType: packet.contentType } },
    fetchJson: async (url, init) => JSON.parse(load(url, init).body),
  }
}

test('all 37 genuine country holds and the separate title conflict survive complete saved-input collection', { timeout: 15000 }, async () => {
  const settings = savedOptions(), jobs = await run(settings), audit = jobs.nativeCollectionEvidence
  assert.equal(settings.calls.length, 82)
  assert([...settings.queues.values()].every(queue => queue.length === 0))
  assert.equal(audit.observations.length, 37)
  assert.equal(jobs.length, 0)
  assert.equal(audit.observations.filter(row => row.holds.includes('native-country-unresolved')).length, 37)
  assert.deepEqual(audit.observations.filter(row => row.holds.includes('corporate-native-title-conflict')).map(row => row.id), [TITLE_CONFLICT])
  assert.equal(audit.observations.filter(row => row.holds.some(hold => /description-conflict/.test(hold))).length, 0)
  for (const row of audit.observations) {
    assert.equal(Object.hasOwn(row.openingDetail, 'Country'), false)
    assert.deepEqual(row.openingDetail, native.get(row.id))
    assert.deepEqual(row.closingDetail, closing.get(row.id))
    assert.equal(row.job.sourceRawDescriptionHtml, native.get(row.id).Job_Description)
    assert.equal(row.job.country, null)
  }
  assert.equal(audit.companyGlobalTotal, null)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

test('an explicitly typed healthy India sibling survives a separate genuine title conflict and an added mandatory criterion', { timeout: 15000 }, async () => {
  const extra = 'An additional professional certification is mandatory.'
  const settings = savedOptions(packet => {
    if (!/\/Job_Openings\/\d+\?/.test(packet.url)) return
    const data = JSON.parse(packet.body), row = data.data[0]
    if ([GOOD, INPUT].includes(row.id)) row.Country = 'India'
    if (row.id === INPUT) row.Job_Description += '<p>' + extra + '</p>'
    packet.body = JSON.stringify(data)
  })
  const jobs = await run(settings), rows = jobs.nativeCollectionEvidence.observations
  assert.deepEqual(jobs.map(job => job.jobId), [GOOD])
  const held = rows.find(row => row.id === INPUT)
  assert(held.openingDetail.Job_Description.includes(extra))
  assert(held.holds.some(hold => /description-conflict/.test(hold)))
  assert(rows.find(row => row.id === TITLE_CONFLICT).holds.includes('corporate-native-title-conflict'))
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
})

test('a real source space inside the genuine 3+ experience criterion remains a disagreement', () => {
  const input = records(INPUT)
  assert(input.listing.Job_Description.includes('3+ years'))
  input.listing.Job_Description = input.listing.Job_Description.replace('3+ years', '3 + years')
  assert(conflicts(inspectBceRoleCriteria(input)).includes('native-listing-detail-description-conflict'))
})

test('a literal source space before punctuation is not removed to force description agreement', () => {
  const input = records('147575000036632928')
  assert(input.listing.Job_Description.includes('platforms.'))
  input.listing.Job_Description = input.listing.Job_Description.replace('platforms.', 'platforms .')
  assert(conflicts(inspectBceRoleCriteria(input)).includes('native-listing-detail-description-conflict'))
})

test('a real word boundary cannot be erased as a zero-width representation difference', () => {
  const input = records(WORD)
  assert(input.listing.Job_Description.includes('independent ownership'))
  input.listing.Job_Description = input.listing.Job_Description.replace('independent ownership', 'indepe ndent ownership')
  assert(conflicts(inspectBceRoleCriteria(input)).includes('native-listing-detail-description-conflict'))
})

test('changed letters beside the genuine internal zero-width marker remain a criteria conflict', () => {
  const input = records(WORD)
  assert(input.detail.Job_Description.includes('indepe\u200Bndent'))
  input.detail.Job_Description = input.detail.Job_Description.replace('indepe\u200Bndent', 'depe\u200Bndent')
  assert(conflicts(inspectBceRoleCriteria(input)).includes('native-listing-detail-description-conflict'))
})

test('unverified numeric, punctuation and script marker contexts stay literal', () => {
  for (const [nativeText, listingText] of [['Experience: 3\u200B5 years.', 'Experience: 35 years.'],
    ['Required certification: A\u200B/B.', 'Required certification: A/B.'],
    ['Required script sequence: क\u200Bख.', 'Required script sequence: कख.']]) {
    const input = records(GOOD)
    replaceDescriptions(input, '<p>' + nativeText + '</p>', ' ' + listingText)
    assert(conflicts(inspectBceRoleCriteria(input)).includes('native-listing-detail-description-conflict'), nativeText)
  }
})

test('a zero-width marker cannot replace a literal word-separating space', () => {
  const input = records(GOOD)
  replaceDescriptions(input, '<p>Certification is\u200Bmandatory.</p>', ' Certification is mandatory.')
  assert(conflicts(inspectBceRoleCriteria(input)).includes('native-listing-detail-description-conflict'))
})

test('hidden native criteria remain held even when the raw HTML is identical across publishers', () => {
  const input = records(GOOD)
  const extra = '<span style="display:none">An additional professional certification is mandatory.</span>'
  replaceDescriptions(input, extra)
  assert(inspectBceRoleCriteria(input).holds.some(hold => /hidden-inert-or-style-dependent/.test(hold)))
})

test('new visible mandatory criteria in a native detail remain retained and held', () => {
  const input = records(GOOD), extra = 'An additional professional certification is mandatory.'
  input.detail.Job_Description += '<p>' + extra + '</p>'
  const evidence = inspectBceRoleCriteria(input)
  assert(evidence.nativeDescription.includes(extra))
  assert(conflicts(evidence).includes('native-listing-detail-description-conflict'))
  assert(conflicts(evidence).includes('corporate-native-description-conflict'))
})

test('block and line-break boundaries preserve distinct requirement words', () => {
  const input = records(GOOD)
  replaceDescriptions(input, '<p>Certification</p><p>is mandatory.</p>', ' Certificationis mandatory.')
  assert(conflicts(inspectBceRoleCriteria(input)).includes('native-listing-detail-description-conflict'))
})

test('unknown native eligibility remains held while unchanged raw evidence is preserved', () => {
  const input = records(GOOD)
  input.detail.Additional_Mandatory_Eligibility = 'Professional certification required'
  const original = structuredClone(input), evidence = inspectBceRoleCriteria(input)
  assert(evidence.holds.includes('native-detail-unknown-criteria:Additional_Mandatory_Eligibility'))
  assert.deepEqual(input, original)
})
