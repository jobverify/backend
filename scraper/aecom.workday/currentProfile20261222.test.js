import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { parse } from 'acorn'
import { activeScripts } from '../../scraper-support/utils/activeNativeHtml.js'
import { run } from './script.js'
import { run as runIndia } from '../aecomindia.workday/script.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { withRetry, getRetryMetadata } from '../../scraper-support/utils/retry.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'

const BASE = 'reports/scraper-fixes-20261220-latest/aecom-current-20261222'
const CAREERS = 'https://aecom.com/careers/', BOARD = 'https://aecom.jobs/'
// Expected wire contract comes from retained active client/configuration bytes,
// independently of the source constants under test. No publisher JS is evaluated.
const FIRST_SEARCH = 'https://aecom.jobs/api/v1/solr/search?page=1&num_items=10'
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const retained = (relative, length, hash) => {
  const bytes = fs.readFileSync(path.join(BASE, relative))
  assert.equal(bytes.length, length)
  assert.equal(sha(bytes), hash)
  return bytes
}
const corporate = retained('registered-prefix-v1/20261222T003403136Z-prefix-v1-capture/response-1/body.bin',
  241037, 'f3587d44a1353876c15710d8454af60d3d7fb7e5c178a1afbb6c7587ab490fa2')
const board = retained('registered-prefix-v1/20261222T003403136Z-prefix-v1-capture/response-2/body.bin',
  23709, 'a3ffc75098da54303d97cfc2a13ea2404e78bdc375ce641bf75e29dc66b258d3')
const clients = [
  ['DAtdo6R6.js', 'declared-entry-v1/20261222T005315428Z-entry-v1-capture/response/body.bin', 85790,
    '04c42fba4b6ad144ab03d2f625552bb4cd698d6e5be28d3bd4efadab760a9dc0'],
  ['Bj-k6y2n.js', 'router-config-v2/20261222T011408467Z-config-v2-capture/response/body.bin', 7894,
    '8be9ac61f1acb1d9f74201727a0e78b007842c87e90d5566dcf1a88234012a71'],
  ['CWeW3t5x.js', 'renderers-v3/20261222T012753965Z-renderers-v3-capture/response-1/body.bin', 2361,
    'bd91f0656be03034106990c43a3b0d0c6180fa28c4da46aac335df8e0470bbf2'],
  ['CbUIZfaG.js', 'renderers-v3/20261222T012753965Z-renderers-v3-capture/response-2/body.bin', 2041,
    '0ba27032dc46c265adbfe7b0eae00654c67b74d9c7e61bb97619652c95b98dbe'],
  ['DASvOQNj.js', 'renderers-v3/20261222T012753965Z-renderers-v3-capture/response-3/body.bin', 229903,
    'ee65c62867eeea1d911125b6369cc548e3bed966ae09c8412e50df65151793bd'],
  ['CAga2yW9.js', 'dependencies-v4/20261222T014250882Z-dependencies-v4-capture/response-1/body.bin', 31838,
    '4af0fa003e42618aff0661049a425b61451995b1a9f67998f8486e596df6f51b'],
  ['CAWFwBWf.js', 'dependencies-v4/20261222T014250882Z-dependencies-v4-capture/response-2/body.bin', 4460,
    '3649b1d26999bbd1d91f65238c85fecc10aa52665ba6af47d94969348fc083be'],
  ['BfULQbXb.js', 'dependencies-v4/20261222T014250882Z-dependencies-v4-capture/response-3/body.bin', 3874,
    '0435837b8c21635b43637506d1d0706ba18c0c7ad534abf75f38bd33f5287d64'],
].map(([file, relative, length, hash]) => ({ url: BOARD + '_nuxt/' + file, bytes: retained(relative, length, hash) }))
const prefix = [{ url: CAREERS, bytes: corporate }, { url: BOARD, bytes: board }, ...clients]
// Deliberately invalid synthetic search model stops the actual production source
// at its first JSON identity predicate. It is never current vacancy evidence.
const searchBoundary = { url: FIRST_SEARCH, bytes: Buffer.from('{"controlledTerminal":"first-search-boundary"}') }
const response = page => Object.defineProperty(new Response(page.bytes, { status: 200,
  headers: { 'content-type': page.url === FIRST_SEARCH ? 'application/json' : page.url.includes('/_nuxt/') ? 'application/javascript' : 'text/html' },
}), 'url', { value: page.url })
const rejected = promise => promise.then(() => assert.fail('Expected controlled terminal result'), error => error)
const registered = (source, options) => {
  const matches = getScraperCatalog().filter(provider => provider.source === source)
  assert.equal(matches.length, 1)
  const provider = matches[0]
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.parser, 'runtime-verified-recruitment')
  assert.equal(provider.companyCareerPage, CAREERS)
  assert.equal(provider.modulePath, path.resolve('scraper/' + source + '.workday/script.js'))
  return createCatalogScraper(provider).run(options)
}
async function exercise(t, invoke, source, pages, message) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const page = pages[calls.length % pages.length]
    calls.push(String(input))
    assert.equal(String(input), page.url, 'Request must follow the independently reviewed current declaration')
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.body, undefined)
    assert(init.signal instanceof AbortSignal)
    if (page.url === FIRST_SEARCH) assert.deepEqual(Object.fromEntries(new Headers(init.headers)), {
      accept: 'application/json', 'content-type': 'application/json', 'x-origin': 'aecom.jobs',
    })
    return response(page)
  })
  const signal = AbortSignal.timeout(10000)
  const error = await rejected(withRetry(() => invoke({ signal }), { attempts: 4, baseDelayMs: 0, signal }))
  t.diagnostic(JSON.stringify({ calls: calls.length, expectedCalls: pages.length,
    attempts: getRetryMetadata(error).attemptsUsed, reason: error.cause?.message, physicalRequests: 0 }))
  assert.equal(calls.length, pages.length, 'Only the expected retained prefix and controlled terminal response may be read')
  assert.equal(getRetryMetadata(error).attemptsUsed, 1)
  assert.equal(error.abortRetries, true)
  assert.deepEqual(classifyScraperError(error), { softFailure: false, upstreamOutage: false, failureKind: 'parser_or_contract_error' })
  assert.equal(error.sourceScopeComplete, false)
  assert.equal(error.lifecycleCleanupAllowed, false)
  assert.match(error.cause.message, message)
  const originals = error.cause.nativeOriginalResponses
  assert.equal(originals.length, pages.length)
  for (const [index, original] of originals.entries()) {
    const page = pages[index]
    assert.equal(original.source, source)
    assert.equal(original.requestedURL, page.url)
    assert.equal(original.finalURL, page.url)
    assert.equal(original.status, 200)
    assert.equal(original.originalBodyComplete, true)
    assert.equal(original.bodySHA256, sha(page.bytes))
    assert.equal(original.bodyBytes, page.bytes.length)
    assert.deepEqual(Buffer.from(original.bodyBase64, 'base64'), page.bytes)
  }
}
for (const [source, direct] of [['aecom', run], ['aecomindia', runIndia]]) {
  for (const [label, invoke] of [['source default', direct], ['registered default', options => registered(source, options)]]) {
    test(source + ' ' + label + ' follows the genuine current profile to the exact first search request', async t => {
      await exercise(t, invoke, source, [...prefix, searchBoundary], /^AECOM native global search identity differs$/)
    })
  }
}
for (const [index, client] of clients.entries()) {
  test('AECOM altered current ' + new URL(client.url).pathname + ' stops before later reads', async t => {
    const changed = { ...client, bytes: Buffer.concat([client.bytes, Buffer.from(' ')]) }
    const pages = [...prefix.slice(0, index + 2), changed]
    await exercise(t, run, 'aecom', pages, /^AECOM native published client contract changed: /)
  })
}
const changedConfig = mutation => {
  const html = board.toString('utf8'), scripts = activeScripts(html).filter(script => script.includes('window.__NUXT__.config'))
  assert.equal(scripts.length, 1)
  const script = scripts[0], ast = parse(script, { ecmaVersion: 'latest' })
  const assignments = ast.body.filter(row => row.type === 'ExpressionStatement'
    && row.expression.type === 'AssignmentExpression' && row.expression.operator === '='
    && script.slice(row.expression.left.start, row.expression.left.end) === 'window.__NUXT__.config')
  assert.equal(assignments.length, 1)
  const key = row => row.key.type === 'Identifier' ? row.key.name : row.key.value
  const property = (object, name) => {
    assert.equal(object.type, 'ObjectExpression')
    const rows = object.properties.filter(row => row.type === 'Property' && !row.computed && key(row) === name)
    assert.equal(rows.length, 1)
    assert.equal(rows[0].kind, 'init')
    return rows[0]
  }
  const publicObject = property(assignments[0].expression.right, 'public').value
  const proxy = property(publicObject, 'api-proxy')
  assert.equal(proxy.value.type, 'Literal')
  assert.equal(proxy.value.value, true)
  let start = proxy.value.start, end = proxy.value.end, replacement
  if (mutation === 'disabled proxy') replacement = 'false'
  else if (mutation === 'alternate proxy path') replacement = '"/controlled-api/"'
  else if (mutation === 'missing proxy') {
    const index = publicObject.properties.indexOf(proxy), next = publicObject.properties[index + 1], previous = publicObject.properties[index - 1]
    start = next || !previous ? proxy.start : previous.end
    end = next ? next.start : proxy.end
    replacement = ''
  } else {
    assert.equal(mutation, 'foreign API override')
    assert.equal(publicObject.properties.some(row => row.type === 'Property' && key(row) === 'api-url'), false)
    start = end = publicObject.end - 1
    replacement = ',"api-url":"https://example.invalid/"'
  }
  // Edit exact AST ranges; preserve all unrelated original script text. No
  // evaluation, strict JSON parsing, or bootstrap serialization is performed.
  const changed = script.slice(0, start) + replacement + script.slice(end)
  assert.notEqual(changed, script)
  assert.equal(html.split(script).length, 2)
  return Buffer.from(html.replace(script, changed))
}
for (const [name, reason] of [
  ['disabled proxy', /unreviewed native API proxy/],
  ['missing proxy', /unreviewed native API proxy/],
  ['alternate proxy path', /unreviewed native API proxy/],
  ['foreign API override', /unreviewed public search API override/],
]) test('AECOM current ' + name + ' is terminal before client/API reads', async t => {
  await exercise(t, run, 'aecom', [{ url: CAREERS, bytes: corporate }, { url: BOARD, bytes: changedConfig(name) }], reason)
})
