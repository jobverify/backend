import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { withRetry, getRetryMetadata } from '../../scraper-support/utils/retry.js'

const HOME = 'https://www.smallcase.com/about', BOARD = 'https://binary.so/case'
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const root = new URL('./fixtures/current-home-20261222/', import.meta.url)
const manifestBytes = fs.readFileSync(new URL('manifest.json', root))
assert.equal(sha(manifestBytes), '25f48e6603184d0080558067a16591e82a3bdb8d90b4a1551ceffc8240dd1557')
const manifest = JSON.parse(manifestBytes.toString('utf8').replace(/^\uFEFF/, ''))
for (const pin of manifest.files) {
  const bytes = fs.readFileSync(new URL(pin.file, root))
  assert.equal(bytes.length, pin.bytes); assert.equal(sha(bytes), pin.sha256)
}
const original = gunzipSync(fs.readFileSync(new URL('home.html.gz', root)))
assert.equal(original.length, 126616)
assert.equal(sha(original), 'f50b729589b5eca83b6e6aec8bdfe3040636046a870b9630c0ca0ffeef43911c')
const html = new TextDecoder('utf-8', { fatal: true }).decode(original)
const headers = JSON.parse(fs.readFileSync(new URL('response.json', root), 'utf8').replace(/^\uFEFF/, ''))
assert.equal(headers.requestedUrl, HOME); assert.equal(headers.responseUrl, HOME)
assert.equal(headers.status, 200); assert.equal(headers.redirected, false)
const matches = html.match(/<a\b[^>]*href="https:\/\/binary\.so\/case"[^>]*>Careers<\/a>/g)
assert.equal(matches?.length, 1, 'One original current careers anchor')
const [anchor] = matches

const registered = options => {
  const matches = getScraperCatalog().filter(row => row.source === 'smallcase')
  assert.equal(matches.length, 1)
  const [provider] = matches
  assert.equal(provider.adapter, 'script'); assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.modulePath, path.resolve('scraper/smallcase/script.js'))
  assert.equal(provider.companyCareerPage, HOME); assert.equal(provider.authoritativeCurrentPublication, true)
  return createCatalogScraper(provider).run(options)
}

async function exercise(t, invoke, body, expectBoard) {
  const calls = [], stop = Object.assign(Error('Diagnostic stop before the Binary board response'), {
    abortRetries: true, failureKind: 'parser_or_contract_error', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
  let auditCallbacks = 0
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push(String(url))
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    assert.equal(init.body, undefined); assert.equal(init.cache, undefined)
    assert.deepEqual(init.headers, { Accept: 'text/html,application/xhtml+xml' })
    assert(init.signal instanceof AbortSignal); init.signal.throwIfAborted()
    if (calls.length > 1) {
      assert.equal(calls.length, 2, 'No continuation beyond the diagnostic boundary')
      assert.equal(String(url), BOARD)
      throw stop
    }
    assert.equal(String(url), HOME)
    const response = new Response(body, { status: headers.status, headers: headers.headers })
    Object.defineProperties(response, { url: { value: headers.responseUrl }, redirected: { value: headers.redirected } })
    return response
  })
  const signal = AbortSignal.timeout(10000)
  const error = await withRetry(() => invoke({ signal, onAudit: () => { auditCallbacks++ } }),
    { attempts: 4, baseDelayMs: 0, signal }).then(() => assert.fail('A homepage prefix cannot return jobs'), value => value)
  assert.equal(getRetryMetadata(error).attemptsUsed, 1)
  assert.equal(error.abortRetries, true)
  const native = error.cause ?? error
  const evidence = native.nativeEvidence
  assert(evidence, 'Native failure must preserve the original homepage')
  assert.equal(evidence.sourceScopeComplete, false); assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(evidence.originalResponses[0].bodyComplete, true)
  assert.equal(evidence.originalResponses[0].bodyBase64, Buffer.from(body).toString('base64'))
  assert.equal(evidence.originalResponses[0].sha256, sha(Buffer.from(body)))
  assert.equal(auditCallbacks, 0, 'No successful inventory callback from an incomplete prefix')
  if (expectBoard) {
    assert.deepEqual(calls, [HOME, BOARD])
    assert.equal(native, stop, 'Only the intentional saved-prefix stop is accepted')
  } else {
    assert.deepEqual(calls, [HOME], 'Changed authority/context must stop before the board')
    assert.notEqual(native, stop)
    assert.equal(native.failureKind, 'parser_or_contract_error')
  }
}

for (const [name, invoke] of [['source default', run], ['merged registered default', registered]]) {
  test('Smallcase ' + name + ' accepts the genuine current homepage only to the exact declared board boundary', async t => {
    await exercise(t, invoke, original, true)
  })
}

const replace = (from, to) => {
  assert.equal(html.split(from).length, 2, 'Unique genuine mutation target: ' + from.slice(0, 70))
  return html.replace(from, to)
}
for (const [name, change] of [
  ['changed title', () => replace('<title data-next-head="">About | smallcase</title>', '<title data-next-head="">Synthetic other publisher</title>')],
  ['changed canonical', () => replace('rel="canonical" href="https://www.smallcase.com/about"', 'rel="canonical" href="https://example.invalid/about"')],
  ['changed OG URL', () => replace('property="og:url" content="https://www.smallcase.com/about"', 'property="og:url" content="https://example.invalid/about"')],
  ['missing Careers link', () => replace(anchor, '')],
  ['different Careers target', () => replace(anchor, anchor.replace(BOARD, 'https://example.invalid/careers'))],
  ['hidden Careers link', () => replace(anchor, anchor.replace('<a ', '<a hidden '))],
  ['inert Careers ancestor', () => replace(anchor, '<div inert>' + anchor + '</div>')],
  ['commented Careers link', () => replace(anchor, '<!--' + anchor + '-->')],
  ['duplicate Careers authority', () => replace(anchor, anchor + anchor)],
  ['unreviewed inline program', () => replace('</head>', '<script>throw new Error("synthetic")</script></head>')],
  ['unreviewed chunk declaration', () => replace('/_next/static/chunks/39v864nzg94d-.js', '/_next/static/chunks/synthetic-unreviewed.js')],
  ['unreviewed literal build data', () => replace('"buildId":"zTk8KkDhzG8B6sM2QWPt2"', '"buildId":"synthetic-unreviewed"')],
  ['base delegation', () => replace('</head>', '<base href="https://example.invalid/"></head>')],
  ['extra frame', () => replace('</body>', '<iframe src="https://example.invalid/"></iframe></body>')],
]) test('Smallcase current homepage rejects ' + name + ' before a board read', async t => {
  const changed = change()
  assert.notEqual(changed, html)
  await exercise(t, run, Buffer.from(changed), false)
})
