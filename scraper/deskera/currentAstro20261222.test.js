import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { run, SOURCE } from './script.js'

const BASE = 'reports/scraper-fixes-20261220-latest/deskera-current-20261222'
const ROOT = 'https://www.deskera.com/', HOME = ROOT + 'in'
const NATIVE = 'https://www.linkedin.com/jobs/deskera-jobs'
const sha = value => createHash('sha256').update(value).digest('hex')
const readPacket = (relative, bytes, digest) => {
  const directory = path.join(BASE, relative), body = fs.readFileSync(directory + '/body.bin')
  assert.equal(body.length, bytes); assert.equal(sha(body), digest)
  const headers = JSON.parse(fs.readFileSync(directory + '/response-headers.json', 'utf8'))
  const receipt = JSON.parse(fs.readFileSync(directory + '/receipt.json', 'utf8'))
  assert.equal(receipt.bodyComplete, true); assert.equal(receipt.bodyBytes, bytes)
  assert.equal(receipt.bodySHA256, digest); assert.equal(headers.redirected, false)
  return { body, status: headers.status, headers: headers.headers, url: headers.responseUrl }
}
const root = readPacket('entry-v1/20261222T024201450Z-entry-v1-capture/response-1', 3,
  '86121fea66864109267c361a1fec880ab49dc5f619205b1f364ecb7ba31eb066')
const regional = readPacket('regional-v1/20261222T030503401Z-regional-v1-capture/response-1', 511048,
  '26b213e9a890a3588b865838bfd0b5df2d169a6569fc6d9933a6700d05674e0e')
assert.equal(root.url, ROOT); assert.equal(root.status, 307); assert.equal(root.headers.location, '/in')
assert.equal(regional.url, HOME); assert.equal(regional.status, 200); assert.equal(SOURCE, 'deskera')
assert(globalThis.__IDFY_OFFLINE_AUDIT__); assert(globalThis.__IDFY_REGISTERED_DATABASE_BOUNDARY__)
const closedFetch = globalThis.fetch, observations = []
const html = new TextDecoder('utf-8', { fatal: true }).decode(regional.body)
const changed = body => ({ ...regional, body: Buffer.from(body) })
const replaceOne = (before, replacement) => {
  assert.equal(html.split(before).length, 2, 'Mutation must identify exactly one genuine carrier')
  return html.replace(before, replacement)
}
const document = readNativeDocument(html, { sourceRanges: true })
const careers = document.nodes(node => node.tag === 'a' && document.text(node) === 'Careers')
assert.equal(careers.length, 2); assert(careers.every(node => node.attrs.href === NATIVE))
const foreignCareer = index => {
  const node = careers[index], opening = html.slice(node.sourceStart, node.sourceOpenEnd)
  assert.equal(opening.split(NATIVE).length, 2)
  return html.slice(0, node.sourceStart) + opening.replace(NATIVE, 'https://example.invalid/jobs') + html.slice(node.sourceOpenEnd)
}
const response = packet => {
  const value = new Response(packet.body, { status: packet.status, headers: packet.headers })
  Object.defineProperty(value, 'url', { value: packet.url })
  return value
}
// This keyword page is a synthetic guard control, never captured vacancy evidence.
const unboundNative = {
  url: NATIVE, status: 200, headers: { 'content-type': 'text/html' },
  body: Buffer.from('<html><body><li data-entity-urn="urn:li:jobPosting:123"><h4>Controlled Other Employer</h4><h3>Controlled role</h3></li></body></html>'),
}
async function exercise(name, { packets = [root, regional], boundary = true } = {}) {
  assert.equal(globalThis.fetch, closedFetch)
  const calls = [], stop = Object.assign(Error('Controlled stop before LinkedIn or any later read'), {
    code: 'DESKERA_TEST_NEXT_NATIVE_READ', abortRetries: true,
  })
  const owner = new AbortController(), timer = setTimeout(() => owner.abort(Error('Controlled test deadline')), 8000)
  let sourceError = null, returned = false
  globalThis.fetch = async (url, init) => {
    const index = calls.length, packet = packets[index]
    calls.push({ url, method: init.method, disposition: packet ? 'offline-retained-or-synthetic' : 'refused-before-network' })
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    assert(init.signal instanceof AbortSignal); init.signal.throwIfAborted()
    assert.deepEqual(init.headers, { Accept: 'text/html,application/xhtml+xml' })
    assert.equal(Object.hasOwn(init, 'body'), false)
    if (!packet) {
      assert(boundary, 'No request is allowed after the complete synthetic control')
      assert.equal(index, 2); assert.equal(url, NATIVE)
      throw stop
    }
    assert.equal(url, packet.url)
    return response(packet)
  }
  try { await run({ signal: owner.signal }); returned = true }
  catch (error) { sourceError = error }
  finally { clearTimeout(timer); globalThis.fetch = closedFetch }
  observations.push({ name, sourceEntry: 'script.js named run', sourceOptionsKeys: ['signal'],
    nativePacingUnchanged: true, calls, returned, error: sourceError && {
      name: sourceError.name, message: sourceError.message, code: sourceError.code ?? null,
      failureKind: sourceError.failureKind ?? null, abortRetries: sourceError.abortRetries ?? null,
      sourceScopeComplete: sourceError.sourceScopeComplete ?? null,
      lifecycleCleanupAllowed: sourceError.lifecycleCleanupAllowed ?? null,
    }, physicalRequests: 0 })
  assert.equal(returned, false); assert(sourceError, 'Expected a controlled source terminal result')
  return { calls, error: sourceError, stop }
}
const assertContract = (error, reason) => {
  assert.equal(error.message, 'Deskera current native contract: ' + reason)
  assert.equal(error.failureKind, 'parser_or_contract_error'); assert.equal(error.abortRetries, true)
  assert.equal(error.sourceScopeComplete, false); assert.equal(error.lifecycleCleanupAllowed, false)
}
async function expectBoundary(name, body = html) {
  const result = await exercise(name, { packets: [root, changed(body)] })
  assert.equal(result.error, result.stop); assert.deepEqual(result.calls.map(call => call.url), [ROOT, HOME, NATIVE])
}

test('genuine current Astro corporate prefix reaches only the refused native read', async () => {
  await expectBoundary('genuine-current-prefix')
})
test('current root must retain the declared 307 status', async () => {
  const result = await exercise('root-status', { packets: [{ ...root, status: 200, headers: { 'content-type': 'text/html' } }] })
  assertContract(result.error, 'literal current own regional redirect'); assert.equal(result.calls.length, 1)
})
test('current root must retain exact /in Location with original HTTP classification', async () => {
  const result = await exercise('root-location', { packets: [{ ...root, headers: { ...root.headers, location: '/sg' } }] })
  assert.equal(result.error.httpStatus, 307); assert.equal(result.error.failureKind, 'parser_or_contract_error')
  assert.equal(result.error.sourceScopeComplete, false); assert.equal(result.error.lifecycleCleanupAllowed, false)
  assert.equal(result.calls.length, 1)
})
for (const [name, body, reason] of [
  ['title', html.replace('<title>', '<title>Controlled change '), 'effective current own title/base identity'],
  ['canonical', replaceOne('<link rel="canonical" href="' + HOME + '">', '<link rel="canonical" href="' + ROOT + '">'), 'exact current regional canonical'],
  ['base', html.replace('<head>', '<head><base href="https://example.invalid/">'), 'effective current own title/base identity'],
  ['module', replaceOne('/_astro/RegionFallback.astro_astro_type_script_index_0_lang.B-9BgqMZ.js', '/_astro/CONTROLLED.js'), 'whole current corporate declaration graph'],
  ['inline-byte', html.replace('<script>', '<script> '), 'whole current corporate declaration graph'],
  ['first-Careers', foreignCareer(0), 'active exact current own Careers handoff'],
  ['second-Careers', foreignCareer(1), 'active exact current own Careers handoff'],
  ['extra-Careers', html.replace('</body>', '<a href="https://example.invalid/">Careers</a></body>'), 'active exact current own Careers handoff'],
]) test('actual default source rejects changed ' + name + ' before native read', async () => {
  assert.notEqual(body, html)
  const result = await exercise(name, { packets: [root, changed(body)] })
  assertContract(result.error, reason); assert.deepEqual(result.calls.map(call => call.url), [ROOT, HOME])
})
for (const [name, decoy] of [
  ['comment', '<!-- <script src="https://example.invalid/comment.js"></script> -->'],
  ['template', '<template><script src="https://example.invalid/template.js"></script></template>'],
]) test('actual default source keeps ' + name + ' script decoy inactive', async () => {
  await expectBoundary(name + '-decoy', html.replace('</body>', decoy + '</body>'))
})
test('synthetic other-employer keyword row still produces an inventory hold after matching closing context', async () => {
  const result = await exercise('synthetic-other-employer', { packets: [root, regional, unboundNative, root, regional], boundary: false })
  assert.equal(result.error.failureKind, 'source_inventory_unavailable'); assert.equal(result.error.abortRetries, true)
  assert.equal(result.error.sourceScopeComplete, false); assert.equal(result.error.lifecycleCleanupAllowed, false)
  const evidence = result.error.nativeCollectionEvidence
  assert.equal(evidence.sourceEmployerBindingsProven, false); assert.equal(evidence.companyIndiaTotal, null)
  assert.equal(evidence.companyGlobalTotal, null); assert.equal(evidence.observedVacancyCount, null)
  assert.equal(evidence.verifiedEmpty, false); assert.equal(evidence.closingCorporateModelMatches, true)
  assert.equal(evidence.unqualifiedNativeCandidates.length, 1)
  assert.deepEqual(evidence.unqualifiedNativeCandidates[0].employer, ['Controlled Other Employer'])
  assert.equal(evidence.unqualifiedNativeCandidates[0].sourceEmployerBound, false)
  assert.deepEqual(result.calls.map(call => call.url), [ROOT, HOME, NATIVE, ROOT, HOME])
})
test('synthetic native row cannot hide a changed full closing corporate response', async () => {
  const closing = changed(html.replace('</body>', '<p>Controlled closing change</p></body>'))
  const result = await exercise('synthetic-changed-closing', { packets: [root, regional, unboundNative, root, closing], boundary: false })
  assertContract(result.error, 'whole current corporate passive context changed at closing'); assert.equal(result.calls.length, 5)
})
test('synthetic empty keyword page remains a hard unqualified result, never verified empty', async () => {
  const empty = { ...unboundNative, body: Buffer.from('<html><body>No controlled candidate</body></html>') }
  const result = await exercise('synthetic-empty-keyword', { packets: [root, regional, empty], boundary: false })
  assertContract(result.error, 'current keyword page has no reviewable candidate rows; no empty certification')
  assert.equal(result.calls.length, 3)
})
after(() => {
  assert.equal(globalThis.fetch, closedFetch)
  globalThis.__IDFY_REGISTERED_DATABASE_BOUNDARY__.assertClean()
  fs.writeFileSync(path.join(globalThis.__IDFY_OFFLINE_AUDIT__.directory, 'source-observations.json'),
    JSON.stringify({ cases: observations.length, physicalRequests: 0, observations,
      regionalRoutingQualified: false, externalProgramsFetched: 0, currentLinkedInResponseCaptured: false }, null, 2) + '\n', { flag: 'wx' })
})
