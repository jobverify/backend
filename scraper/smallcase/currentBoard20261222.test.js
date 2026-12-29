import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
import { SMALLCASE_CATALOG } from './catalog.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { withRetry, getRetryMetadata } from '../../scraper-support/utils/retry.js'

const HOME = 'https://www.smallcase.com/about', BOARD = 'https://binary.so/case'
const PROGRAM = 'https://binary.so/_next/static/immutable/chunks/1vmhilba9pigy.js'
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
function fixture(name, digest, bodyName) {
  const root = new URL('./fixtures/' + name + '/', import.meta.url)
  const manifestBytes = fs.readFileSync(new URL('manifest.json', root))
  assert.equal(sha(manifestBytes), digest)
  const manifest = JSON.parse(manifestBytes.toString('utf8').replace(/^\uFEFF/, ''))
  for (const pin of manifest.files) {
    const bytes = fs.readFileSync(new URL(pin.file, root))
    assert.equal(bytes.length, pin.bytes); assert.equal(sha(bytes), pin.sha256)
  }
  const bytes = gunzipSync(fs.readFileSync(new URL(bodyName, root)))
  const headers = JSON.parse(fs.readFileSync(new URL('response.json', root), 'utf8').replace(/^\uFEFF/, ''))
  assert.equal(headers.status, 200); assert.equal(headers.redirected, false)
  return { bytes, headers }
}
const home = fixture('current-home-20261222', '25f48e6603184d0080558067a16591e82a3bdb8d90b4a1551ceffc8240dd1557', 'home.html.gz')
const board = fixture('current-board-20261222', '21174eda012e4c78eb0311f918b34e448da3a89033f490cd1a4c1329bacca0b8', 'board.html.gz')
assert.equal(board.bytes.length, 96738)
assert.equal(sha(board.bytes), 'a2311a08af695ce338396cc01d1c4b499820ffff9c9ac1fb1cb9ec7628779c9e')
const html = new TextDecoder('utf-8', { fatal: true }).decode(board.bytes)
const registered = options => {
  const providers = getScraperCatalog().filter(row => row.source === 'smallcase')
  assert.equal(providers.length, 1)
  const [provider] = providers
  assert.equal(provider.adapter, 'script'); assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.modulePath, path.resolve('scraper/smallcase/script.js'))
  assert.equal(provider.companyCareerPage, HOME); assert.equal(provider.authoritativeCurrentPublication, true)
  for (const key of ['atsPlatform', 'officialCareersHandoffUrl', 'paginationStrategy', 'extractionStrategy', 'verifiedSurfaceSummary']) {
    assert.equal(provider[key], SMALLCASE_CATALOG[key], 'Merged catalog must retain current source metadata: ' + key)
  }
  return createCatalogScraper(provider).run(options)
}

async function exercise(t, invoke, body, expectProgram) {
  const calls = [], stop = Object.assign(Error('Diagnostic stop before the first Binary program response'), {
    abortRetries: true, failureKind: 'parser_or_contract_error', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
  let callbacks = 0
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push(String(url))
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    assert.equal(init.body, undefined); assert.equal(init.cache, undefined)
    assert(init.signal instanceof AbortSignal); init.signal.throwIfAborted()
    if (calls.length > 2) {
      assert.equal(calls.length, 3); assert.equal(String(url), PROGRAM)
      assert.deepEqual(init.headers, { Accept: 'application/javascript,text/javascript' })
      throw stop
    }
    const packet = calls.length === 1 ? home : { ...board, bytes: body }
    assert.equal(String(url), calls.length === 1 ? HOME : BOARD)
    assert.deepEqual(init.headers, { Accept: 'text/html,application/xhtml+xml' })
    const response = new Response(packet.bytes, { status: packet.headers.status, headers: packet.headers.headers })
    Object.defineProperties(response, { url: { value: packet.headers.responseUrl }, redirected: { value: packet.headers.redirected } })
    return response
  })
  const signal = AbortSignal.timeout(10000)
  const error = await withRetry(() => invoke({ signal, onAudit: () => { callbacks++ } }),
    { attempts: 4, baseDelayMs: 0, signal }).then(() => assert.fail('A board prefix cannot return jobs'), value => value)
  assert.equal(getRetryMetadata(error).attemptsUsed, 1)
  assert.equal(error.abortRetries, true)
  const native = error.cause ?? error, evidence = native.nativeEvidence
  assert(evidence, 'Native failure retains both original documents')
  assert.equal(evidence.sourceScopeComplete, false); assert.equal(evidence.lifecycleCleanupAllowed, false)
  for (const [index, expected] of [home.bytes, Buffer.from(body)].entries()) {
    assert.equal(evidence.originalResponses[index].bodyComplete, true)
    assert.equal(evidence.originalResponses[index].bodyBase64, expected.toString('base64'))
    assert.equal(evidence.originalResponses[index].sha256, sha(expected))
  }
  assert.equal(callbacks, 0)
  if (expectProgram) {
    assert.deepEqual(calls, [HOME, BOARD, PROGRAM])
    assert.equal(native, stop, 'Only the exact intentional program boundary is accepted')
  } else {
    assert.deepEqual(calls, [HOME, BOARD], 'Changed board must stop before program reads')
    assert.notEqual(native, stop); assert.equal(native.failureKind, 'parser_or_contract_error')
  }
}
for (const [name, invoke] of [['source default', run], ['merged registered default', registered]]) {
  test('Smallcase ' + name + ' accepts the genuine current board only to its declared business program', async t => {
    await exercise(t, invoke, board.bytes, true)
  })
}
const replace = (from, to) => {
  assert.equal(html.split(from).length, 2, 'Unique genuine mutation target: ' + from.slice(0, 70))
  return html.replace(from, to)
}
const first = '<script src="/_next/static/immutable/chunks/2-bcthl56m1y_.js" async=""></script>'
const owner = '<script src="/_next/static/immutable/chunks/1vmhilba9pigy.js" async=""></script>'
for (const [name, change] of [
  ['changed title', () => replace('<title>CASE Platforms | Open Roles</title>', '<title>Synthetic other publisher</title>')],
  ['changed canonical', () => replace('rel="canonical" href="https://binary.so/case"', 'rel="canonical" href="https://example.invalid/case"')],
  ['changed OG URL', () => replace('property="og:url" content="https://binary.so/case"', 'property="og:url" content="https://example.invalid/case"')],
  ['changed current chunk', () => replace(first, first.replace('2-bcthl56m1y_.js', 'synthetic-changed.js'))],
  ['missing business program', () => replace(owner, '')],
  ['duplicate business program', () => replace(owner, owner + owner)],
  ['hidden business program', () => replace(owner, owner.replace('<script ', '<script hidden '))],
  ['inert business program', () => replace(owner, owner.replace('<script ', '<script inert '))],
  ['business program in template', () => replace(owner, '<template>' + owner + '</template>')],
  ['unreviewed inline program', () => replace('</head>', '<script>throw new Error("synthetic")</script></head>')],
  ['base delegation', () => replace('</head>', '<base href="https://example.invalid/"></head>')],
  ['extra frame', () => replace('</body>', '<iframe src="https://example.invalid/"></iframe></body>')],
]) test('Smallcase current board rejects ' + name + ' before program reads', async t => {
  const changed = change(); assert.notEqual(changed, html)
  await exercise(t, run, Buffer.from(changed), false)
})
