import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import baselines from './native.scope.json' with { type: 'json' }
import { verifyGoogleSitesPublisher } from './publisherChain.js'
import { run } from './script.js'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261207/current-publisher.json.gz', import.meta.url))))
// This historical homepage is only a test bootstrap for the current publisher
// controls. It establishes no current inventory or current homepage receipt.
const historicalHome = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261119/current-native.json.gz', import.meta.url))))
  .responses.find(packet => packet.requestedUrl === 'https://www.kidvento.com/')
const official = 'https://www.kidvento.com/careers', shell = 'https://kidvento.keka.com/careers'
const base = fixture.responses[1].requestedUrl, bridge = fixture.responses[2].requestedUrl, controller = fixture.responses[3].requestedUrl
const sha = value => createHash('sha256').update(value).digest('hex')
const body = packet => Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
function replay(edit = text => text) {
  const calls = []
  return { calls, request: async url => { calls.push(url); const packet = fixture.responses.find(row => row.requestedUrl === url)
    assert.ok(packet, 'Only four captured current publisher entities: ' + url); return edit(body(packet), url) } }
}

test('Kidvento current publisher fixture preserves four complete original entities', () => {
  assert.equal(fixture.responses.length, 4)
  for (const packet of fixture.responses) {
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes); assert.equal(sha(bytes), packet.sha256); assert.equal(packet.status, 200)
  }
  assert.equal(fixture.responses[3].sha256, '49323aeccb7dffd167c40d9f2ba7e974f1674ea593bc7ed44a5305d7d025c14b')
})

test('Kidvento accepts the exact reviewed current classic controller and bridge binding', async () => {
  const io = replay(), result = await verifyGoogleSitesPublisher(io.request, baselines.$publisher)
  assert.deepEqual(io.calls, [official, base, bridge, controller])
  assert.equal(result.nativeShell, shell); assert.equal(result.websiteJavaScriptExecuted, false)
  assert.equal(result.controllerSha256, '49323aeccb7dffd167c40d9f2ba7e974f1674ea593bc7ed44a5305d7d025c14b')
})

for (const [label, changed] of [['base', base], ['bridge', bridge], ['controller', controller]]) {
  test('Kidvento current publisher rejects changed complete ' + label + ' bytes', async () => {
    let mutated = false
    const io = replay((text, url) => { if (url !== changed) return text; mutated = true; return text + '\n/* unreviewed deployment change */' })
    await assert.rejects(verifyGoogleSitesPublisher(io.request, baselines.$publisher), /controller bytes changed|bridge program changed/)
    assert.equal(mutated, true)
  })
}

async function stopped(t, { registered = false, defaultTransport = false, edit = text => text } = {}) {
  const calls = [], stop = Object.freeze({ reason: 'stop before uncaptured current native shell' })
  const fetchImpl = async (value, init = {}) => {
    const url = String(value); calls.push(url); assert.equal(init.method ?? 'GET', 'GET')
    if (url === shell) throw stop
    if (url === 'https://www.kidvento.com/') return Object.defineProperty(new Response(historicalHome.text, {
      status: historicalHome.status, headers: historicalHome.headers }), 'url', { value: historicalHome.finalUrl })
    const packet = fixture.responses.find(row => row.requestedUrl === url)
    assert.ok(packet, 'No speculative recovery acquisition: ' + url)
    return Object.defineProperty(new Response(edit(body(packet), url), { status: packet.status, headers: packet.headers }), 'url', { value: packet.url })
  }
  t.mock.method(globalThis, 'fetch', fetchImpl)
  let error
  try {
    const options = defaultTransport ? {} : { fetchImpl }
    await (registered ? createCatalogScraper(getScraperCatalog().find(row => row.source === 'kidvento')).run(options) : run(options))
  } catch (caught) { error = caught }
  return { calls, stop, error }
}

for (const [registered, defaultTransport, label] of [[false, false, 'source'], [true, false, 'registered explicit transport'], [true, true, 'registered default transport']]) {
  test('Kidvento ' + label + ' reaches its own native shell after current publisher verification', async t => {
    const result = await stopped(t, { registered, defaultTransport })
    assert.equal(result.error, result.stop)
    assert.deepEqual(result.calls, ['https://www.kidvento.com/', official, base, bridge, controller, shell])
    assert.equal(result.calls.some(url => url.includes('/api/')), false)
  })
}

for (const [label, edit, expected] of [
  ['unknown classic client', text => text.replace(base, base.replace('wgYPbm4e5xI', 'unreviewed')), /declared classic controller client changed/],
  ['foreign employer', text => text.replaceAll('data-url="https://kidvento.keka.com/careers"', 'data-url="https://foreign.keka.com/careers"'), /active and visible native embed missing/],
]) test('Kidvento registered default transport holds ' + label + ' without generic recovery', async t => {
  let mutated = false
  const result = await stopped(t, { registered: true, defaultTransport: true, edit: (text, url) => {
    if (url !== official) return text
    const changed = edit(text); assert.notEqual(changed, text); mutated = true; return changed
  } })
  assert.equal(mutated, true); assert.match(result.error?.message ?? '', expected)
  assert.deepEqual(result.calls, ['https://www.kidvento.com/', official])
  assert.equal(result.error?.softFailureRecruitmentRecovery, undefined)
})
