import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { createComvivaScraper } from './script.js'
import { qualifyCurrentNativeDelegation } from './currentNativeView.js'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261207/current-widget.json.gz', import.meta.url))))
const nativeFixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261207/current-native-client.json.gz', import.meta.url))))
const referralFixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261207/current-referral-options.json.gz', import.meta.url))))
const scope = JSON.parse(fs.readFileSync(new URL('./native.scope.json', import.meta.url), 'utf8'))
const historical = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261113/current-native.json.gz', import.meta.url))))
const priorView = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261115/current-native-role-view.json.gz', import.meta.url))))
const careers = 'https://www.comviva.com/careers/explore-opportunity/', widget = 'https://jobsapi.ceipal.com/APISource/widget.js'
const currentSHA = 'e5a17b66c93df0d6e07a94e8acad6072cb6f56fb5ae56ed4aeb9cd4c7f875bc9'
const oldSHA = 'a8c5d103b7fc491fdaa4c712d4c9d868601d4ad59731e523fa77a4e849909aa0'
const nativeClient = 'https://jobsapi.ceipal.com/APISource/v2/js/app.min.js'
const currentClientSHA = 'a9a08fb2964a6c739e15c4cb6f906491ad8713151c833b9b225b14f88e15a790'
const currentAssetSetSHA = '497d98d6a1f57d0c7daabf1f8f39ae9578207a3cfed3f8a1f7b7571d9ac567e0'
const handoff = 'https://careerapi.ceipal.com/careerPortalWidget/?themeid=&bgcolor=&job_id=&apikey=VkZUbnpKcFNPaUFzWitxQUNzU25sZz09&cp_id=Z3RkUkt2OXZJVld2MjFpOVRSTXoxZz09'
const sha = value => createHash('sha256').update(value).digest('hex')
const text = packet => Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
const currentFormFields = JSON.parse(text(referralFixture.responses[0])).form_fields
const active = () => ({ ...scope, assets: { ...scope.assets, [widget]: currentSHA, [nativeClient]: currentClientSHA } })
const registered = () => createCatalogScraper(getScraperCatalog().find(row => row.source === 'comviva'))
const currentPacket = url => fixture.responses.find(row => row.requestedUrl === url) ?? nativeFixture.responses.find(row => row.requestedUrl === url)
function receipt(packet) {
  return { url: packet.requestedUrl ?? packet.requestedURL, sha256: packet.sha256 ?? packet.bodySHA256,
    responseHeadersObserved: true, headers: Object.fromEntries(new Headers(packet.headers)) }
}

test('Comviva current fixture retains two complete genuine carrier entities only', () => {
  assert.equal(fixture.responses.length, 2)
  for (const packet of fixture.responses) {
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes); assert.equal(sha(bytes), packet.sha256); assert.equal(packet.status, 200)
  }
  assert.equal(currentPacket(widget).sha256, currentSHA)
})

test('Comviva native-client fixture retains all seventeen genuine entities before the held API boundary', () => {
  assert.equal(nativeFixture.synthetic, false); assert.equal(nativeFixture.responses.length, 17)
  for (const packet of nativeFixture.responses) {
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes); assert.equal(sha(bytes), packet.sha256); assert.equal(packet.status, 200)
    assert.doesNotMatch(packet.requestedUrl, /CareerPortalJobPostings/)
  }
  assert.equal(currentPacket(nativeClient).sha256, currentClientSHA)
})

test('Comviva referral fixture retains one complete original current detail entity', () => {
  assert.equal(referralFixture.synthetic, false); assert.equal(referralFixture.responses.length, 1)
  const packet = referralFixture.responses[0], bytes = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(bytes.length, packet.bytes); assert.equal(sha(bytes), packet.sha256); assert.equal(packet.status, 200)
  assert.deepEqual(currentFormFields.standard_fields[16].options.slice(23), [{ id: 49, name: 'Indeed Organic Jobs' }, { id: 50, name: 'Indeed Unknown Product Source' }])
})

test('Comviva selects each complete reviewed widget without mutating the primary asset map', async () => {
  const { selectReviewedWidgetScope } = await import('./reviewedWidgetRelease.js')
  for (const value of [oldSHA, currentSHA]) {
    const selected = selectReviewedWidgetScope(scope, value)
    assert.ok(selected); assert.equal(selected.assets[widget], value)
    assert.notEqual(selected, scope); assert.notEqual(selected.assets, scope.assets)
    assert.deepEqual(selected.assets, { ...scope.assets, [widget]: value, ...(value === currentSHA ? { [nativeClient]: currentClientSHA } : {}) })
  }
  assert.equal(scope.assets[widget], oldSHA)
  assert.equal(selectReviewedWidgetScope(scope, 'f'.repeat(64)), null)
})

test('Comviva rejects ambiguous widget releases and invalid or foreign asset overrides', async () => {
  const { selectReviewedWidgetScope } = await import('./reviewedWidgetRelease.js')
  const release = scope.corporateWidgetProgramReleases[0]
  assert.equal(selectReviewedWidgetScope({ ...scope, corporateWidgetProgramReleases: [release, release] }, currentSHA), null)
  for (const assetOverrides of [{ 'https://foreign.invalid/app.js': currentClientSHA }, { [nativeClient]: 'unreviewed' }]) {
    assert.equal(selectReviewedWidgetScope({ ...scope, corporateWidgetProgramReleases: [{ ...release, assetOverrides }] }, currentSHA), null)
  }
})

test('Comviva current declaration binds the actual selected complete asset identity while corporate UI stays held', () => {
  const packet = currentPacket(careers), result = qualifyCurrentNativeDelegation(text(packet), [receipt(packet)], active())
  assert.equal(result.complete, true); assert.equal(result.corporateUIQualified, false)
  assert.equal(result.profileID, 'comviva-declared-independent-native-role-view-20261207-widget-client')
  assert.equal(result.contractIdentity.nativeAssetSetSHA256, currentAssetSetSHA)
})

for (const [label, packet, nativeScope] of [
  ['current declaration with old widget', currentPacket(careers), scope],
  ['old declaration with current widget', priorView.packets.find(row => row.requestedURL === careers), active()],
]) test('Comviva rejects mixed declaration and widget: ' + label, () => {
  const result = qualifyCurrentNativeDelegation(text(packet), [receipt(packet)], nativeScope)
  assert.equal(result.complete, false); assert.ok(result.holds.length > 0)
})

async function stopped(t, { catalog = false, defaultTransport = false, edit = value => value } = {}) {
  const calls = [], stop = Object.freeze({ reason: 'stop before uncaptured current public widget handoff' })
  const fetchImpl = async (value, init = {}) => {
    const url = String(value); calls.push(url); assert.equal(init.method ?? 'GET', 'GET')
    if (url === handoff) throw stop
    const packet = currentPacket(url); assert.ok(packet, 'Only captured carriers; no generic discovery: ' + url)
    return Object.defineProperty(new Response(edit(text(packet), url), { status: packet.status, headers: packet.headers }), 'url', { value: packet.url })
  }
  t.mock.method(globalThis, 'fetch', fetchImpl)
  let error
  try { await (catalog ? registered() : createComvivaScraper()).run(defaultTransport ? {} : { fetchImpl }) } catch (caught) { error = caught }
  return { calls, error, stop }
}

for (const [catalog, defaultTransport, label] of [[false, false, 'source'], [true, false, 'registered explicit transport'], [true, true, 'registered default transport']]) {
  test('Comviva ' + label + ' passes the exact current widget and preserves the handoff stop', async t => {
    const result = await stopped(t, { catalog, defaultTransport })
    assert.equal(result.error, result.stop); assert.deepEqual(result.calls, [careers, widget, handoff])
  })
}

test('Comviva changed whole widget bytes stop before handoff without generic recovery', async t => {
  let mutated = false
  const result = await stopped(t, { catalog: true, defaultTransport: true, edit: (value, url) => {
    if (url !== widget) return value
    mutated = true; return value + '\n/* unreviewed program change */'
  } })
  assert.equal(mutated, true); assert.match(result.error?.message ?? '', /declared corporate widget program changed/)
  assert.deepEqual(result.calls, [careers, widget]); assert.equal(result.error.softFailureRecruitmentRecovery, undefined)
})

test('Comviva foreign employer declaration remains held before widget acquisition', async t => {
  const result = await stopped(t, { catalog: true, defaultTransport: true, edit: (value, url) => url === careers
    ? value.replaceAll('data-ceipal-career-portal-id="Z3RkUkt2OXZJVld2MjFpOVRSTXoxZz09"', 'data-ceipal-career-portal-id="foreign-employer"') : value })
  assert.match(result.error?.message ?? '', /native employer identifiers changed/)
  assert.deepEqual(result.calls, [careers])
})

// This integration uses a labeled synthetic one-row listing envelope around an
// unchanged historical role/detail/view and remaining stylesheet. Corporate,
// widget and captured native-client entities are current. This is not a live
// company inventory or current role-availability claim.
function controlled({ switchAtClosing = false, useHistoricalDeployment = false, currentForm = false, formEdit = () => {}, edit = value => value } = {}) {
  const groups = new Map()
  for (const fixture of [historical, priorView]) {
    const incoming = new Map()
    for (const packet of fixture.packets) {
      const bytes = Buffer.from(packet.bodyBase64, 'base64')
      assert.equal(bytes.length, packet.bodyBytes); assert.equal(sha(bytes), packet.bodySHA256)
      if (!incoming.has(packet.requestedURL)) incoming.set(packet.requestedURL, [])
      incoming.get(packet.requestedURL).push(packet)
    }
    for (const [url, packets] of incoming) groups.set(url, packets)
  }
  const firstURL = [...groups.keys()].find(url => /\/CareerPortalJobPostings\/\?page=1$/.test(url))
  const row = JSON.parse(text(groups.get(firstURL)[0])).results.find(row => row.job_code === '4528')
  assert.ok(row)
  const seen = new Map(), calls = []
  return { row, calls, options: { fetchImpl: async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET' })
    const index = seen.get(url) ?? 0; seen.set(url, index + 1)
    let packet = currentPacket(url)
    if (!packet || useHistoricalDeployment || switchAtClosing && index > 0) {
      const packets = groups.get(url); assert.ok(packets, 'Only genuine controls: ' + url)
      packet = packets[Math.min(index, packets.length - 1)]
    }
    let value = text(packet)
    if (url === firstURL) value = JSON.stringify({ ...JSON.parse(value), count: 1, num_pages: 1, page_count: 1, next: null, results: [structuredClone(row)] })
    // This is an explicit synthetic substitution of the complete genuine
    // current form model into the unchanged historical same-job detail.
    if (currentForm && url.includes('/CareerPortalJobPostings/') && !url.includes('?page=')) {
      const model = JSON.parse(value); model.form_fields = structuredClone(currentFormFields); formEdit(model.form_fields); value = JSON.stringify(model)
    }
    return Object.defineProperty(new Response(edit(value, url), { status: packet.status, headers: packet.headers }), 'url', { value: packet.url ?? packet.finalURL })
  } } }
}

test('Comviva current coherent scope reaches independently read same-job native views in a labeled synthetic integration', async () => {
  const io = controlled(), jobs = await registered().run(io.options)
  assert.equal(jobs.length, 1); assert.equal(jobs[0].sourceNativeId, io.row.id); assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].sourceCorporateUIQualified, false); assert.equal(jobs[0].sourceScopeComplete, false)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false); assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  const proof = jobs.nativeCollectionEvidence.nativeIndiaDetailProofs[0]
  assert.equal(proof.nativeRoleViewQualified, true)
  assert.equal(proof.openingNativeRoleView.contractIdentity.nativeAssetSetSHA256, currentAssetSetSHA)
  assert.equal(proof.closingNativeRoleView.contractIdentity.nativeAssetSetSHA256, proof.openingNativeRoleView.contractIdentity.nativeAssetSetSHA256)
})

for (const [label, change] of [
  ['unknown whole native client', (value, url) => url === nativeClient ? value + '\n/* unreviewed program change */' : value],
  ['current widget with old native client', (value, url) => url === nativeClient ? text(historical.packets.find(row => row.requestedURL === nativeClient)) : value],
  ['old widget with current native client', (value, url) => url === widget ? text(historical.packets.find(row => row.requestedURL === widget)) : value],
]) test('Comviva rejects ' + label + ' before vacancy API reads', async () => {
  const io = controlled({ edit: change })
  await assert.rejects(registered().run(io.options), /declared native renderer or stylesheet changed/)
  assert.equal(io.calls.some(row => /CareerPortalJobPostings/.test(row.url)), false)
})

test('Comviva closing deployment switch cannot mix individually reviewed widget releases', async () => {
  const io = controlled({ switchAtClosing: true })
  await assert.rejects(registered().run(io.options), /closing current native application contract changed/)
})

for (const useHistoricalDeployment of [false, true]) test('Comviva accepts the exact current optional referral model with ' + (useHistoricalDeployment ? 'historical' : 'current') + ' reviewed programs in a labeled synthetic role', async () => {
  const io = controlled({ currentForm: true, useHistoricalDeployment }), jobs = await registered().run(io.options)
  assert.equal(jobs.length, 1); assert.equal(jobs[0].sourceNativeId, io.row.id)
  const proof = jobs.nativeCollectionEvidence.nativeIndiaDetailProofs[0]
  assert.equal(proof.complete, true); assert.equal(proof.nativeRoleViewQualified, true)
  assert.deepEqual(proof.openingNativeDetail.form_fields, currentFormFields)
  assert.equal(proof.openingProof.application.requiredSchemaSHA256, '7a1ca35fc3b5681461359f048ca6b265d83a33dcea17608b225e00b3a0748baf')
  assert.equal(jobs[0].sourceScopeComplete, false); assert.equal(jobs[0].lifecycleCleanupAllowed, false)
})

for (const [label, formEdit] of [
  ['additional referral option', form => form.standard_fields[16].options.push({ id: 51, name: 'Unreviewed option' })],
  ['changed required flag', form => { form.standard_fields[16].is_required = '1' }],
  ['changed applicant-country option', form => { form.standard_fields.find(field => field.key === 'country').options[0].name = 'Unreviewed country' }],
]) test('Comviva keeps the whole form held for a ' + label, async () => {
  const io = controlled({ currentForm: true, formEdit }), jobs = await registered().run(io.options)
  assert.equal(jobs.length, 0)
  const proof = jobs.nativeCollectionEvidence.nativeIndiaDetailProofs[0]
  assert.equal(proof.complete, false); assert.equal(proof.nativeRoleViewQualified, false)
  assert.ok(proof.openingProof.holds.includes('unreviewed-native-form_fields'))
  assert.ok(proof.closingProof.holds.includes('unreviewed-native-form_fields'))
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null); assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
})
