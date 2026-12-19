import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { parse } from 'acorn'
import { run } from './script.js'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-delegation-20261207.json.gz', import.meta.url))))
const primary = 'https://www.ameyo.com/', product = 'https://exotel.com/ameyo-contact-center-by-exotel/'
const inventoryURL = 'https://app.recruiterbox.com/widget/2176/openings/'
const sdkURL = 'https://w.recruiterbox.com/static/client-src-served/widget/2176/rbox_api.js'
const allRows = JSON.parse(Buffer.from(fixture.responses.find(row => row.requestedUrl === inventoryURL).bodyBase64, 'base64'))
const transport = (change = () => {}) => {
  const calls = [], counts = new Map()
  return { calls, options: { requestIntervalMs: 0, fetchImpl: async (url, init) => {
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    const index = counts.get(String(url)) || 0
    const packet = fixture.responses.filter(row => row.requestedUrl === String(url))[index]
    assert.ok(packet, 'Only independently captured opening, closing and final public originals: ' + url)
    counts.set(String(url), index + 1); calls.push(String(url))
    const page = { ...packet, html: Buffer.from(packet.bodyBase64, 'base64').toString('utf8') }
    change(page, index)
    return Object.defineProperty(new Response(page.html, { status: page.status, headers: page.headers }), 'url', { value: page.url })
  } } }
}
const mutateNative = (page, mutate) => {
  if (page.url === inventoryURL) {
    const rows = JSON.parse(page.html); mutate(rows); page.html = JSON.stringify(rows)
  } else if (page.url === sdkURL) {
    const ast = parse(page.html, { ecmaVersion: 'latest' }), calls = []
    const walk = node => { if (!node || typeof node !== 'object') return; if (node.type === 'NewExpression' && node.callee.name === 'Rbox') calls.push(node); for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(walk); else if (value && typeof value === 'object') walk(value) }
    walk(ast); assert.equal(calls.length, 1)
    const args = calls[0].arguments, metadata = JSON.parse(page.html.slice(args[0].start, args[0].end))
    mutate(metadata)
    page.html = page.html.slice(0, args[0].start) + JSON.stringify(metadata) + page.html.slice(args[0].end)
  }
}

test('registered Ameyo follows its employer-delegated board and preserves Exotel hiring identity for all 44 India openings', async () => {
  const io = transport()
  const jobs = await createCatalogScraper(getScraperCatalog().find(row => row.source === 'ameyo')).run(io.options)
  assert.equal(jobs.length, 44)
  assert.ok(jobs.every(job => job.company === 'Exotel Techcom Pvt Ltd' && job.source === 'ameyo' && job.sourceOriginalBrand === 'Ameyo'))
  assert.ok(jobs.every(job => job.country === 'India' && job.sourceDetailComplete && job.sourceListingComplete))
  assert.equal(io.calls.length, 45)
  assert.equal(io.calls.filter(url => url === primary).length, 3)
  assert.equal(io.calls.filter(url => url === inventoryURL).length, 3)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory'); assert.equal(evidence.reportedTotal, 44); assert.equal(evidence.indiaFacetCount, 44)
  assert.equal(evidence.listingComplete, true); assert.equal(evidence.pagesFetched, 45)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.scope, 'official-employer-delegated-current-parent-board')
  assert.equal(audit.closingFullNativeInventoryMatch, true)
  assert.equal(audit.finalCensusAfterClosingDetails, true)
  assert.equal(audit.companyGlobalTotal, null); assert.equal(audit.companyIndiaTotal, null)
})

test('eight missing native country fields resolve only from their own specific onsite workplaces', async () => {
  const jobs = await run(transport().options)
  assert.deepEqual(jobs.filter(job => !job.sourceNativeListingRecord.location.country).map(job => job.jobId), ['713833', '713832', '713631', '710746', '709699', '708128', '704555', '699498'])
  const role = jobs.find(job => job.jobId === '713833')
  assert.equal(role.title, 'Senior Sales Manager - KSA')
  assert.equal(role.country, 'India'); assert.equal(role.location, 'Bangalore/Mumbai/Gurugram')
  assert.equal(role.sourceNativeListingRecord.location.country, null)
  assert.equal(role.sourceCountryEvidence.kind, 'own-native-onsite-workplaces-with-primary-geography')
  assert.deepEqual(role.sourceCountryEvidence.cities, ['Bengaluru', 'Mumbai', 'Gurugram'])
  assert.equal(jobs.find(job => job.jobId === '713832').country, 'India')
})

test('complete original descriptions and all authored application fields survive normalization', async () => {
  const jobs = await run(transport().options), job = jobs.find(job => job.jobId === '713631')
  const original = allRows.find(row => row.id === 713631)
  assert.equal(job.sourceDescription, original.description)
  assert.deepEqual(job.sourceNativeApplicationFields, original.application_fields)
  assert.ok(job.sourceNativeApplicationFields.some(field => field.label === 'What is your current location? (This role is open both in Bangalore & Gurgaon)'))
  assert.equal(job.sourceUrl, 'https://exotel.com/about-us/careers/#op-713631-associate-manager-finance')
  assert.equal(job.applyUrl, job.sourceUrl)
  assert.equal(job.postingDate, null)
  assert.equal(job.sourceNativeApplicationSubmitted, false)
})

test('unrelated marketing copy and deployment telemetry do not break an unchanged recruitment contract', async () => {
  const io = transport(page => {
    if (page.url === product) page.html = page.html.replace('</body>', '<p>Updated product marketing copy.</p></body>')
    if (page.url.includes('/turbopack-')) page.html = page.html.replace(/(data-deployment-id","[^"]+)"/, 'data-deployment-id","dpl_ReviewedTelemetryOnly"')
  })
  const jobs = await run(io.options)
  assert.equal(jobs.length, 44); assert.equal(readInventoryEvidence(jobs).listingComplete, true)
})

for (const [name, change] of [
  ['foreign careers handoff', page => { if (page.url === product) page.html = page.html.replaceAll('/about-us/careers/', '/foreign-careers/') }],
  ['dormant component substitution', page => { if (page.url.endsWith('/about-us/careers/')) page.html = page.html.replaceAll('20189', '84048') }],
  ['different native tenant', page => { if (page.url.endsWith('/about-us/careers/')) page.html = page.html.replaceAll('2176', '2177') }],
  ['unknown executable behavior', page => { if (page.url.includes('/turbopack-')) page.html += ';globalThis.changedHiringRule=true;' }],
  ['unbound native employer', page => { if (page.url === inventoryURL) { const rows = JSON.parse(page.html); rows[0].company_name = 'Ameyo'; page.html = JSON.stringify(rows) } }],
]) test('current recruitment contract rejects ' + name, async () => {
  await assert.rejects(run(transport(change).options), /Ameyo.*(?:contract|profile|handoff|program|module|tenant|binding)/)
})

test('an unknown workplace stays held even when the description mentions India', async () => {
  const io = transport(page => mutateNative(page, rows => { rows.find(row => row.id === 713833).location.city = 'Remote' }))
  const jobs = await run(io.options)
  assert.equal(jobs.length, 43)
  assert.ok(jobs.every(job => job.jobId !== '713833'))
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(jobs.nativeCollectionEvidence.countryHolds[0].id, 713833)
})

test('unbounded remote permission cannot turn a missing native country into an India workplace', async () => {
  const io = transport(page => mutateNative(page, rows => { const row = rows.find(row => row.id === 713833); row.allows_remote = true; row.remote_options = 'fully_remote' }))
  const jobs = await run(io.options)
  assert.equal(jobs.length, 43); assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

test('conflicting declared country and known own onsite city do not become an India success', async () => {
  const io = transport(page => mutateNative(page, rows => { rows.find(row => row.id === 713833).location.country = 'United States' }))
  await assert.rejects(run(io.options), /country.*(?:conflict|workplace)/)
})

test('changed closing application criteria prevent publishing the earlier full inventory', async () => {
  const io = transport((page, index) => { if (page.url === inventoryURL && index === 1) { const rows = JSON.parse(page.html); rows[0].application_fields[0].label = 'New mandatory certification'; page.html = JSON.stringify(rows) } })
  await assert.rejects(run(io.options), /closing.*(?:criteria|model|inventory)/)
})

test('the last native census follows all closing criteria and catches membership changes', async () => {
  const io = transport((page, index) => { if (page.url === inventoryURL && index === 2) page.html = JSON.stringify(JSON.parse(page.html).slice(1)) })
  await assert.rejects(run(io.options), /native.*(?:inventory|metadata|count)/)
  assert.equal(io.calls.filter(url => url === inventoryURL).length, 3)
})

test('caller caps apply only after the complete closing and final census', async () => {
  const io = transport()
  const jobs = await run({ ...io.options, maxJobs: 1 })
  assert.equal(jobs.length, 1); assert.equal(io.calls.length, 45)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 44)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})
