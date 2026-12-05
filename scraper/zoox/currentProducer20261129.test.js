import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { run, OFFICIAL_CAREERS_URL, OFFICIAL_CLIENT_URL, BOARD_URL } from './script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-public-20261129.json.gz', import.meta.url))))
const native = fixture.pages.flatMap(packet => JSON.parse(packet.body))
const currentClient = fixture.client.url
const clientPath = new URL(currentClient).pathname
const compatibleHome = fixture.home.body.replaceAll(clientPath, new URL(OFFICIAL_CLIENT_URL).pathname)
const replay = ({ home = fixture.home.body, client = fixture.client.body, compatible = false } = {}) => {
  const calls = []
  return { calls, options: {
    requestIntervalMs: 0,
    fetchText: async url => {
      calls.push(url)
      if (url === OFFICIAL_CAREERS_URL) return compatible ? compatibleHome : home
      if (url === currentClient || url === OFFICIAL_CLIENT_URL) return client
      assert.equal(url, BOARD_URL)
      return fixture.board.body
    },
    fetchJson: async url => {
      calls.push(url)
      const packet = fixture.pages.find(packet => packet.url === url)
      assert.ok(packet, url)
      return JSON.parse(packet.body)
    },
  } }
}
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const synthetic = records => ({ requestIntervalMs: 0,
  fetchText: async url => url === OFFICIAL_CAREERS_URL ? compatibleHome : url === OFFICIAL_CLIENT_URL || url === currentClient ? fixture.client.body
    : '<html><head><title>Zoox</title><meta property="og:url" content="https://jobs.lever.co/zoox"></head><body>'
      + records.map(row => `<div class="posting" data-qa-posting-id="${row.id}"><a class="posting-title" href="${row.hostedUrl}"><h5 data-qa="posting-name">${escape(row.text)}</h5><span class="location">${escape(row.categories.allLocations.join(' / '))}</span></a></div>`).join('') + '</body></html>',
  fetchJson: async () => structuredClone(records),
})

test('Zoox genuine current declared careers client reconciles all246 configured board records', async () => {
  assert.equal(fixture.historicalMissingFixturesRecreated, false)
  const input = replay()
  const jobs = await run(input.options)
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 246)
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.deepEqual(input.calls, [OFFICIAL_CAREERS_URL, currentClient, ...fixture.pages.map(packet => packet.url), BOARD_URL])
})

test('Zoox retains every original all-country model and explicit company/cleanup holds after filtering zero India', async () => {
  // A synthetic historical build-name substitution isolates evidence preservation
  // from the independent current build declaration regression. Packet bytes stay genuine.
  const jobs = await run(replay({ compatible: true }).options)
  const audit = jobs.nativeCollectionEvidence
  assert.ok(audit)
  assert.deepEqual(audit.records, native)
  assert.equal(audit.observedRecordCount, 246)
  assert.equal(audit.observedVacancyCount, 246)
  assert.equal(audit.sourceScopeComplete, false)
  assert.equal(audit.companyGlobalTotal, null)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(readSourceObservationEvidence(jobs, 'zoox').observedRecordCount, 246)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Zoox audit callback receives a detached complete native model graph', async () => {
  let called = false
  const jobs = await run({ ...replay({ compatible: true }).options, onAudit(audit) {
    called = true
    assert.deepEqual(audit.records, native)
    audit.records[0].text = 'caller mutation'
    audit.records[0].categories.allLocations.length = 0
  } })
  assert.equal(called, true)
  assert.deepEqual(jobs.nativeCollectionEvidence.records, native)
})

test('Zoox native Israel code IL is not contradicted by its Illinois suffix alternative', async () => {
  const row = native.find(record => record.country === 'IL' && record.categories.location === 'Tel Aviv, IL')
  assert.ok(row)
  const jobs = await run(synthetic([row]))
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.deepEqual(jobs.nativeCollectionEvidence.records, [row])
})

test('Zoox independently retains a synthetic explicit foreign record before any country ambiguity', async () => {
  const row = structuredClone(native[0])
  row.country = 'GB'
  row.categories.location = 'London, United Kingdom'
  row.categories.allLocations = [row.categories.location]
  const jobs = await run(synthetic([row]))
  assert.deepEqual(jobs.nativeCollectionEvidence?.records, [row])
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Zoox primary native US disambiguates IN while a secondary IN alternative stays unresolved', async () => {
  const row = structuredClone(native[0])
  row.country = 'US'
  row.categories.location = 'Indianapolis, IN'
  row.categories.allLocations = [row.categories.location]
  const known = await run(synthetic([row]))
  assert.equal(known.length, 0)
  assert.equal(readInventoryEvidence(known).listingComplete, true)
  row.categories.allLocations.push('Springfield, IN')
  const ambiguous = await run(synthetic([row]))
  assert.equal(ambiguous.length, 0)
  assert.equal(readInventoryEvidence(ambiguous).listingComplete, false)
  assert.deepEqual(ambiguous.nativeCollectionEvidence.countryEvidence[0].locations[1].possibleCountries, ['India', 'United States'])
})

test('Zoox a positive caller job cap retains the measured native India facet and all native records', async () => {
  const records = native.slice(0, 2).map(record => ({ ...structuredClone(record), country: 'IN', categories: { ...record.categories, location: 'Bengaluru', allLocations: ['Bengaluru'] } }))
  const jobs = await run({ ...synthetic(records), maxJobs: 1 })
  assert.equal(jobs.length, 1)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 2)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 2)
  assert.equal(readSourceObservationEvidence(jobs, 'zoox').observedRecordCount, 2)
  assert.deepEqual(jobs.nativeCollectionEvidence.records, records)
})

test('Zoox invalid transport configuration cannot leave a source deadline timer behind', async t => {
  let createdTimers = 0
  t.mock.method(globalThis, 'setTimeout', () => { createdTimers++; return {} })
  await assert.rejects(run({ requestIntervalMs: -1 }), /invalid public transport limits/i)
  assert.equal(createdTimers, 0)
})

for (const key of ['maxJobs', 'maxPages']) test(`Zoox ${key} zero makes no request and retains unknown observations`, async () => {
  let requests = 0
  const jobs = await run({ [key]: 0, fetchText: async () => { requests++; throw Error('Zero cap must not acquire a public document') } })
  assert.equal(requests, 0)
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.observedRecordCount, null)
  assert.equal(readSourceObservationEvidence(jobs, 'zoox'), null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
})

for (const [label, value] of [
  ['foreign origin', 'https://foreign.invalid' + clientPath],
  ['credentials', 'https://user@zoox.com' + clientPath],
  ['port', 'https://zoox.com:8443' + clientPath],
  ['query', clientPath + '?build=other'],
  ['fragment', clientPath + '#other'],
  ['non-page chunk', clientPath.replace('/pages/', '/other/')],
]) test(`Zoox rejects a ${label} client declaration before reading it`, async () => {
  const input = replay({ home: fixture.home.body.replaceAll(clientPath, value) })
  await assert.rejects(run(input.options), /asset|client|binding|declar/i)
  assert.deepEqual(input.calls, [OFFICIAL_CAREERS_URL])
})

for (const declaration of [
  `<script src="${clientPath}"></script>`,
  `<script src="${clientPath.replace('c29828de99e175c2', '0123456789abcdef')}"></script>`,
]) test('Zoox rejects duplicate or competing careers page client declarations', async () => {
  const input = replay({ home: fixture.home.body.replace('</body>', declaration + '</body>') })
  await assert.rejects(run(input.options), /asset|client|binding|declar/i)
  assert.deepEqual(input.calls, [OFFICIAL_CAREERS_URL])
})

for (const attributes of ['hidden', 'inert', 'nomodule', 'type="application/json"']) test(`Zoox cannot bind a nonexecuting client declaration (${attributes})`, async () => {
  const input = replay({ home: fixture.home.body.replace(`src="${clientPath}"`, `${attributes} src="${clientPath}"`) })
  await assert.rejects(run(input.options), /asset|client|binding|declar/i)
  assert.deepEqual(input.calls, [OFFICIAL_CAREERS_URL])
})

test('Zoox preserves the exact employer tenant API binding after accepting a current build', async () => {
  const input = replay({ compatible: true, client: fixture.client.body.replaceAll('https://api.lever.co/v0/postings/zoox?limit=999', 'https://api.lever.co/v0/postings/other?limit=999') })
  await assert.rejects(run(input.options), /API binding/i)
  assert.equal(input.calls.length, 2)
})

test('Zoox bare secondary city text cannot invent India and leaves country scope incomplete', async () => {
  const row = structuredClone(native[0])
  row.categories.allLocations.push('Bengaluru')
  const jobs = await run(synthetic([row]))
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.deepEqual(jobs.nativeCollectionEvidence.records, [row])
})

test('Zoox an explicit native India country selects the role but its opaque UUID is not a formal requisition', async () => {
  const row = structuredClone(native[0])
  row.country = 'IN'
  row.categories.location = 'Bengaluru'
  row.categories.allLocations = ['Bengaluru']
  const jobs = await run(synthetic([row]))
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].jobId, row.id)
  assert.equal(jobs[0].requisitionId, null)
  assert.equal(jobs[0].sourceNativePostingId, row.id)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].sourceScopeComplete, false)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
  assert.ok(jobs[0].jobDescription.length > 200)
})

test('Zoox retains existing rejection of contradictory native country and foreign application identity', async () => {
  for (const variant of ['country', 'application']) {
    const row = structuredClone(native[0])
    if (variant === 'country') row.categories.location = row.categories.allLocations[0] = 'Bengaluru, India'
    else row.applyUrl = row.applyUrl.replace('/zoox/', '/other/')
    await assert.rejects(run(synthetic([row])), /contradict|country|geograph|identity/i)
  }
})

test('Zoox original HTTP200 explicit challenge metadata stops native default transport before parsing', async t => {
  let calls = 0
  let request
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls++
    request = init
    return Object.defineProperty(new Response('Access check', { headers: { 'content-type': 'text/html', 'cf-mitigated': 'challenge' } }), 'url', { value: url })
  })
  await assert.rejects(run(), error => error.status === 200 && error.accessChallenge === true && error.abortRetries === true)
  assert.equal(calls, 1)
  assert.equal(request.method, 'GET')
  assert.equal(request.redirect, 'manual')
  assert.equal(request.credentials, 'omit')
})
