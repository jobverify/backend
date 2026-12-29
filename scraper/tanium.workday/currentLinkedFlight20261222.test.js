import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { discoverTaniumFeeds } from './currentNative20261118.js'
import { run, CAREERS_URL } from './script.js'

const fixture = gunzipSync(fs.readFileSync(new URL('./fixtures/current-20261222/careers.html.gz', import.meta.url)))
const fixtureSHA = 'd500b1df88392a642f1403414e2c167d18ed6b0d7bd96f71021f542d4db9825e'
assert.equal(createHash('sha256').update(fixture).digest('hex'), fixtureSHA)
const job = (overrides = {}) => ({ id: 123, title: 'Controlled engineer', location: 'Controlled location',
  absoluteUrl: 'https://job-boards.greenhouse.io/tanium/jobs/123', regions: ['Controlled region'], ...overrides })
const jsx = (type, props) => ['$', type, null, props]
const frames = (rows = [job()]) => new Map([
  ['0', JSON.stringify({ c: ['', 'main', 'careers'], t: { t: { c: '$Q1' } } })],
  ['1', JSON.stringify([['children', { s: '__PAGE__', d: { r: '$L2' } }]])],
  ['2', JSON.stringify(jsx('section', { id: 'jobs', children: '$L3' }))],
  ['3', JSON.stringify(jsx('div', { children: [jsx('$L5', { categories: [
    { id: 'controlled', name: 'Controlled department', jobs: rows },
  ], regions: ['Controlled region'] })] }))],
  ['4', JSON.stringify('CareersJobBoardView')],
  ['5', 'I[777,[],"$4"]'],
])
const html = chunks => '<html><head><title>Tanium careers</title></head><body>' + chunks.map(chunk =>
  '<script>self.__next_f.push(' + JSON.stringify([1, chunk]).replace(/</g, '\\u003c') + ')</script>').join('') + '</body></html>'
const page = records => html([...records].map(([id, raw]) => id + ':' + raw + '\n'))
const read = records => discoverTaniumFeeds({ html: page(records) })
const terminal = operation => assert.throws(operation, error => {
  assert.equal(error.abortRetries, true)
  assert.equal(error.failureKind, 'parser_or_contract_error')
  assert.equal(error.sourceScopeComplete, false)
  assert.equal(error.lifecycleCleanupAllowed, false)
  return true
})
const change = (records, id, edit) => records.set(id, JSON.stringify(edit(JSON.parse(records.get(id)))))

test('Tanium retained current publisher binds all 70 rows through the linked careers view', () => {
  const [feed] = discoverTaniumFeeds({ html: fixture.toString('utf8') })
  assert.equal(feed.token, 'tanium')
  assert.equal(feed.inventoryURL, 'https://boards-api.greenhouse.io/v1/boards/tanium/jobs?content=true')
  const rows = feed.binding.currentPublisherRecords
  assert.equal(rows.length, 70)
  assert.equal(new Set(rows.map(row => row.id)).size, 70)
  assert.equal(rows[0].id, 8447668)
  assert.equal(rows.at(-1).id, 8458061)
  assert.deepEqual(feed.binding.matchedLinks, rows.map(row => row.absoluteUrl))
})

test('Tanium joins active frames but takes rows only from the linked view categories', () => {
  const records = frames([job(), job({ id: 124, absoluteUrl: 'https://job-boards.greenhouse.io/tanium/jobs/124' })])
  records.set('e', JSON.stringify({ jobs: [job({ absoluteUrl: 'https://other.invalid/jobs/123' })] }))
  change(records, '3', value => {
    value[3].children.push(jsx('aside', { categories: [{ jobs: [job({ title: 'Unrelated duplicate' })] }] }))
    return value
  })
  const [feed] = read(records)
  assert.deepEqual(feed.binding.currentPublisherRecords.map(row => row.id), [123, 124])
})

test('Tanium preserves length-framed text and UTF8 boundaries across active chunks', () => {
  const records = frames()
  const text = 'Unrelated multibyte text: α\nnot a Flight record'
  const stream = [...records].map(([id, raw]) => id + ':' + raw + '\n').join('')
    + 'f:T' + Buffer.byteLength(text).toString(16) + ',' + text
  const cut = stream.indexOf('α') + 1
  const [feed] = discoverTaniumFeeds({ html: html([stream.slice(0, 18), stream.slice(18, cut), stream.slice(cut)]) })
  assert.deepEqual(feed.binding.currentPublisherRecords, [job()])
})

test('Tanium exact repeated native row remains one identity', () => {
  const [feed] = read(frames([job(), job()]))
  assert.deepEqual(feed.binding.currentPublisherRecords, [job()])
})

for (const [label, nested] of [
  ['same-account related role', job({ id: 124, absoluteUrl: 'https://job-boards.greenhouse.io/tanium/jobs/124' })],
  ['foreign related role', job({ id: 124, absoluteUrl: 'https://job-boards.greenhouse.io/other/jobs/124' })],
]) test('Tanium linked category rows do not grant nested authority to ' + label, () => {
  const outer = job({ related: [nested] })
  const [feed] = read(frames([outer]))
  assert.deepEqual(feed.binding.currentPublisherRecords, [outer])
  assert.deepEqual(feed.binding.matchedLinks, [outer.absoluteUrl])
})

test('Tanium length-framed text split across pushes does not consume the next model', () => {
  const text = 'Unrelated multibyte text: α\nnot a Flight record'
  const textFrame = 'f:T' + Buffer.byteLength(text).toString(16) + ',' + text
  const split = textFrame.indexOf('α') + 1
  const chunks = [textFrame.slice(0, split), textFrame.slice(split),
    ...[...frames()].map(([id, raw]) => id + ':' + raw + '\n')]
  const [feed] = discoverTaniumFeeds({ html: html(chunks) })
  assert.deepEqual(feed.binding.currentPublisherRecords, [job()])
})

test('Tanium a single push cannot grant authority to an unrendered modern view', () => {
  const records = frames()
  change(records, '2', value => { value[3].extraData = value[3].children; delete value[3].children; return value })
  terminal(() => discoverTaniumFeeds({ html: html([[...records].map(([id, raw]) => id + ':' + raw + '\n').join('')]) }))
})

for (const [label, type, props] of [
  ['template', 'template', {}], ['script', 'script', {}], ['noscript', 'noscript', {}],
  ['hidden subtree', 'div', { hidden: true }], ['inert subtree', 'div', { inert: true }],
]) test('Tanium a rendered model under ' + label + ' confers no authority', () => {
  const records = frames()
  change(records, '1', value => { value[0][1].d.r = '$L6'; return value })
  records.set('6', JSON.stringify(jsx(type, { ...props, children: '$L2' })))
  terminal(() => read(records))
})

for (const [label, modify] of [
  ['missing root', records => records.delete('0')],
  ['other page root', records => change(records, '0', value => ({ ...value, c: ['', 'main', 'about'] }))],
  ['unreachable owner model', records => change(records, '2', value => { value[3].children = 'No jobs here'; return value })],
  ['nonrendered props payload', records => change(records, '2', value => { value[3].extraData = value[3].children; delete value[3].children; return value })],
  ['different section', records => change(records, '2', value => { value[3].id = 'news'; return value })],
  ['missing imported export name', records => records.delete('4')],
  ['other component', records => records.set('4', JSON.stringify('OtherJobBoardView'))],
  ['cyclic export name', records => records.set('4', JSON.stringify('$4'))],
  ['missing rendered record', records => records.delete('3')],
  ['cyclic rendered record', records => records.set('3', JSON.stringify('$L3'))],
  ['duplicate careers sections', records => change(records, '2', value => [value, structuredClone(value)])],
  ['duplicate careers views', records => change(records, '3', value => { value[3].children.push(structuredClone(value[3].children[0])); return value })],
  ['malformed category', records => change(records, '3', value => { value[3].children[0][3].categories[0].jobs = {}; return value })],
  ['missing native role identity', records => change(records, '3', value => { delete value[3].children[0][3].categories[0].jobs[0].id; return value })],
  ['wrong native account', records => change(records, '3', value => { value[3].children[0][3].categories[0].jobs[0].absoluteUrl = 'https://job-boards.greenhouse.io/other/jobs/123'; return value })],
  ['URL userinfo', records => change(records, '3', value => { value[3].children[0][3].categories[0].jobs[0].absoluteUrl = 'https://user@job-boards.greenhouse.io/tanium/jobs/123'; return value })],
  ['conflicting role identity', records => change(records, '3', value => { value[3].children[0][3].categories[0].jobs.push(job({ title: 'Conflict' })); return value })],
]) test('Tanium linked view refuses ' + label, () => {
  const records = frames()
  modify(records)
  terminal(() => read(records))
})

for (const [label, wrap] of [
  ['data script', content => content.replaceAll('<script>', '<script type="application/json">')],
  ['HTML comment', content => '<!--' + content + '-->'],
  ['template', content => '<template>' + content + '</template>'],
  ['unreachable branch', content => content.replaceAll('<script>', '<script>if(false){').replaceAll('</script>', '}</script>')],
]) test('Tanium linked records in ' + label + ' confer no authority', () => {
  terminal(() => discoverTaniumFeeds({ html: wrap(page(frames())) }))
})

test('Tanium conflicting Flight frame identities remain terminal', () => {
  const content = page(frames()).replace('</body>', '<script>self.__next_f.push([1,"4:\\"OtherView\\"\\n"])</script></body>')
  terminal(() => discoverTaniumFeeds({ html: content }))
})

test('Tanium default source reaches only the declared native feed after the genuine publisher', async t => {
  const calls = []
  const nativeURL = 'https://boards-api.greenhouse.io/v1/boards/tanium/jobs?content=true'
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push(String(url))
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert(init.signal instanceof AbortSignal)
    assert(calls.length <= 2)
    const body = calls.length === 1 ? fixture : 'Controlled feed boundary'
    assert.equal(String(url), calls.length === 1 ? CAREERS_URL : nativeURL)
    return Object.defineProperty(new Response(body, { status: calls.length === 1 ? 200 : 403,
      headers: { 'content-type': calls.length === 1 ? 'text/html' : 'application/json' } }), 'url', { value: String(url) })
  })
  await assert.rejects(run({ sourceTimeoutMs: 5000 }), error => {
    const evidence = error.nativeCollectionEvidence
    assert.equal(evidence.receipts.length, 2)
    assert.equal(evidence.receipts[0].bodySHA256, fixtureSHA)
    assert.equal(evidence.receipts[1].status, 403)
    assert.equal(evidence.sourceScopeComplete, false)
    assert.equal(evidence.lifecycleCleanupAllowed, false)
    assert.equal(evidence.failures[0].stage, 'native-feed')
    return true
  })
  assert.deepEqual(calls, [CAREERS_URL, nativeURL])
})
