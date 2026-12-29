import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { parse } from 'acorn'
import { nativeDocument, readBoard, readDetail, BOARD_URL } from './native.js'
import { readLiteralModel } from '../../scraper-support/native-sources/literalModel.js'

const sha = value => createHash('sha256').update(value).digest('hex')
const copy = value => JSON.parse(JSON.stringify(value))
const fixtureRoot = new URL('./fixtures/current-layout3-20261222/', import.meta.url)
const manifestBytes = fs.readFileSync(new URL('manifest.json', fixtureRoot))
assert.equal(sha(manifestBytes), '168992ced2541a98bf57f785037de9a7045c27db5c727cace0050e36d10e4161')
const manifest = JSON.parse(manifestBytes.toString('utf8').replace(/^\uFEFF/, ''))
const fixture = name => {
  const pin = manifest.fixtures.find(item => item.name === name)
  assert(pin, 'Pinned original fixture ' + name)
  const compressed = fs.readFileSync(new URL(pin.file, fixtureRoot))
  assert.equal(compressed.length, pin.gzipBytes); assert.equal(sha(compressed), pin.gzipSHA256)
  const original = gunzipSync(compressed)
  assert.equal(original.length, pin.bytes); assert.equal(sha(original), pin.sha256)
  return original.toString('utf8')
}
const genuine = {
  publisherHtml: fixture('publisher.html'), publisherChunk: fixture('careers-chunk.js'),
  boardHtml: fixture('board.html'), program: fixture('common.js'), detailHtml: fixture('first-detail.html'),
  nativeRoleId: '89246000010545109',
  requestedUrl: 'https://ultraviolette.zohorecruit.in/jobs/Careers/89246000010545109/Engineering-Manager---VCU-and-Cluster?source=CareerSite',
  responseUrl: 'https://ultraviolette.zohorecruit.in/jobs/Careers/89246000010545109/Engineering-Manager---VCU-and-Cluster?source=CareerSite'
}
const canonical = 'https://ultraviolette.zohorecruit.in/jobs/Careers/89246000010545109/Engineering-Manager-VCU-and-Cluster?source=CareerSite'
const only = (values, label) => { assert.equal(values.length, 1, label); return values[0] }
const boardInput = (html, id) => {
  const doc = nativeDocument(html)
  const node = only(doc.nodes(item => item.tag === 'input' && item.attrs.id === id), 'fixture input ' + id)
  return { node, value: readLiteralModel(node.attrs.value).value }
}
const attribute = value => JSON.stringify(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
const mutateInput = (id, change, input = genuine) => {
  const { node, value } = boardInput(input.boardHtml, id), changed = copy(value)
  change(changed)
  return { ...input, boardHtml: input.boardHtml.slice(0, node.start) + '<input type="hidden" id="' + id + '" value="' + attribute(changed) + '">' + input.boardHtml.slice(node.end) }
}
const declaration = (html, name) => {
  const doc = nativeDocument(html)
  const node = only(doc.nodes(item => item.tag === 'script' && !item.attrs.src && /\bvar\s+jobs\s*=\s*JSON\.parse/.test(item.raw || '')), 'fixture detail model script')
  const program = parse(node.raw, { ecmaVersion: 'latest' })
  const item = only(program.body.filter(statement => statement.type === 'VariableDeclaration').flatMap(statement => statement.declarations).filter(value => value.id.name === name), 'fixture model declaration ' + name)
  const openEnd = html.indexOf('>', node.start) + 1
  return { item, start: openEnd + item.init.start, end: openEnd + item.init.end }
}
const literal = node => {
  if (node.type === 'Literal') return node.value
  if (node.type === 'ArrayExpression') return node.elements.map(literal)
  if (node.type === 'ObjectExpression') return Object.fromEntries(node.properties.map(item => [item.key.value ?? item.key.name, literal(item.value)]))
  if (node.type === 'CallExpression' && node.callee.object?.name === 'JSON' && node.callee.property?.name === 'parse') return readLiteralModel(node.arguments[0].value).value
  throw Error('Unreviewed test fixture literal')
}
const mutateDetailData = (name, change, input = genuine) => {
  const location = declaration(input.detailHtml, name), value = copy(literal(location.item.init))
  change(value)
  const encoded = (name === 'jobs' ? 'JSON.parse(' + JSON.stringify(JSON.stringify(value)) + ')' : JSON.stringify(value)).replaceAll('<', '\\u003c')
  return { ...input, detailHtml: input.detailHtml.slice(0, location.start) + encoded + input.detailHtml.slice(location.end) }
}
const mutateRole = (change, input = genuine) => {
  const before = boardInput(input.boardHtml, 'jobs').value[0]
  const changed = mutateDetailData('jobs', rows => change(rows[0]), mutateInput('jobs', rows => change(rows[0]), input))
  const after = boardInput(changed.boardHtml, 'jobs').value[0]
  const title = row => 'Ultraviolette Automotive Private Limited - ' + row.Posting_Title + ' in ' + row.City
  return { ...changed, detailHtml: changed.detailHtml.replaceAll(title(before), title(after)) }
}
const replaceOnce = (text, previous, next) => {
  assert.equal(text.split(previous).length, 2, 'Exact synthetic mutation target')
  return text.replace(previous, next)
}
const changeCanonical = value => {
  const changed = mutateDetailData('meta', meta => { meta.detail_url = value })
  return { ...changed, detailHtml: replaceOnce(changed.detailHtml, 'property="og:url" content="' + canonical + '"', 'property="og:url" content="' + value + '"') }
}

// A frozen test-only compatibility adapter produces genuine pre-change failures.
// Only ENOENT for this exact new module permits the unchanged legacy baseline.
// Existing-module import/syntax errors and missing transitive imports must fail.
const moduleURL = new URL('./currentNativeLayout320261222.js', import.meta.url)
const modulePath = fileURLToPath(moduleURL)
let absent = false
try { fs.statSync(modulePath) }
catch (error) {
  if (error.code !== 'ENOENT' || typeof error.path !== 'string' || path.resolve(error.path) !== modulePath) throw error
  absent = true
}
const current = absent ? {
  readCurrentLayout3Board: input => readBoard(input.boardHtml),
  readCurrentLayout3Detail: input => readDetail(input.detailHtml, boardInput(input.boardHtml, 'jobs').value.find(row => row.id === input.nativeRoleId))
} : await import(moduleURL.href)
const board = input => current.readCurrentLayout3Board(input)
const detail = input => current.readCurrentLayout3Detail(input)
const incomplete = value => {
  assert.equal(value.sourceListingComplete, false); assert.equal(value.sourceScopeComplete, false)
  assert.equal(value.lifecycleCleanupAllowed, false)
  assert.equal(value.companyGlobalTotal, null); assert.equal(value.companyIndiaTotal, null)
  assert.equal(value.storeRuntimeQualified, false); assert.equal(value.browserRenderingQualified, false)
}
const held = (input, reason) => {
  const result = detail(input)
  incomplete(result); assert.equal(result.eligibleIndiaRole, false)
  assert(result.holds.includes(reason), 'Explicit hold: ' + reason)
  return result
}

test('fixture inputs are five unchanged original responses, not a synthetic full cohort', t => {
  assert.equal(manifest.fixtures.length, 5)
  t.diagnostic(absent ? 'Exact new module absent: unchanged legacy readBoard/readDetail baseline' : 'Current source-local model loaded; no import-error fallback')
  assert.equal(boardInput(genuine.boardHtml, 'jobs').value.length, 112)
  assert.equal(literal(declaration(genuine.detailHtml, 'jobs').item.init).length, 1)
})

test('genuine current layout 3 yields original candidates and exact first native URL without inventory authority', () => {
  const result = board(genuine)
  incomplete(result)
  assert.equal(result.layout, 3); assert.equal(result.detailLayout, 2)
  assert.equal(result.rows.length, 112)
  assert.equal(result.urls[genuine.nativeRoleId], genuine.requestedUrl)
  assert.deepEqual(copy(result.rows), copy(boardInput(genuine.boardHtml, 'jobs').value))
  assert(result.observations.find(row => row.nativeRoleId === '89246000009717285').holds.includes('native-unpublished'))
  assert(result.observations.find(row => row.nativeRoleId === '89246000009100210').holds.includes('unreviewed-native-state'))
})

test('genuine first detail retains exact native identities and complete original criteria as partial source data', () => {
  const result = detail(genuine)
  incomplete(result)
  assert.equal(result.nativeRoleId, genuine.nativeRoleId)
  assert.equal(result.sourceUrl, genuine.requestedUrl); assert.equal(result.canonicalUrl, canonical)
  assert.equal(result.eligibleIndiaRole, true); assert.deepEqual(result.holds, [])
  assert.equal(result.country, 'India'); assert.equal(result.state, 'Karnataka')
  assert.equal(result.criteria.sourceDetailComplete, true)
  assert.match(result.criteria.sourceDescription, /10–14 years/)
  assert.match(result.criteria.sourceDescription, /3\+ years leading engineering teams/)
  assert.match(result.criteria.sourceDescription, /M\.Tech preferred/)
  assert.equal(sha(result.nativeDetailRecord.Job_Description), 'b4cd5a0f0d2a6822971783a262bb436603347ecf63395057212ecd7ece3ed047')
  assert.equal(result.nativeListingRecord.Job_Description.replace(/\s+/g, ' ').trim(), result.criteria.sourceDescription.replace(/\s+/g, ' ').trim())
  assert.equal(result.postingDate, null); assert.equal(result.nativeDateOpened, '2026-12-17')
  assert.equal(result.nativeDateOpenedIsPublicationDate, false); assert.equal(result.experienceRequired, null)
})

const boardRejections = [
  ['active publisher base', () => ({ ...genuine, publisherHtml: genuine.publisherHtml.replace('<head>', '<head><base href="https://example.invalid/">') })],
  ['changed publisher tenant', () => ({ ...genuine, publisherChunk: genuine.publisherChunk.replaceAll('ultraviolette.zohorecruit.in', 'other.zohorecruit.in') })],
  ['changed common program', () => ({ ...genuine, program: genuine.program + '\n/* synthetic mutation */' })],
  ['active board base', () => ({ ...genuine, boardHtml: genuine.boardHtml.replace('<head>', '<head><base href="https://example.invalid/">') })],
  ['changed body owner', () => ({ ...genuine, boardHtml: replaceOnce(genuine.boardHtml, 'class="cw-spmenu-push font-lato"', 'class="cw-spmenu-push font-lato" hidden') })],
  ['changed chatbot context', () => ({ ...genuine, boardHtml: genuine.boardHtml.slice(0, 1686460) + '<html data-synthetic="changed">' + genuine.boardHtml.slice(1686466) })],
  ['hidden jobs carrier', () => ({ ...genuine, boardHtml: genuine.boardHtml.slice(0, 1798682) + '<template>' + genuine.boardHtml.slice(1798682, 2245324) + '</template>' + genuine.boardHtml.slice(2245324) })],
  ['duplicate jobs carrier', () => ({ ...genuine, boardHtml: genuine.boardHtml.slice(0, 2245324) + genuine.boardHtml.slice(1798682, 2245324) + genuine.boardHtml.slice(2245324) })],
  ['layout 2 is not an alias', () => mutateInput('pageJson', page => { page.detail.section.data[0].layout = 2 })],
  ['remote layout branch', () => mutateInput('pageJson', page => { page.detail.section.data[0].remote = true })],
  ['detail layout changed', () => mutateInput('pageJson', page => { page.detail.section.data[0].detaillayout = 1 })],
  ['different native module', () => mutateInput('moduleMeta', modules => { modules[0].api_name = 'Candidates' })],
  ['different employer', () => mutateInput('meta', meta => { meta.org_info.company_name = 'Different employer' })],
  ['different public page', () => mutateInput('meta', meta => { meta.page_id = '89246000000256643' })],
  ['employee branch', () => mutateInput('meta', meta => { meta.employee_portal = true })],
  ['logged-in branch', () => mutateInput('meta', meta => { meta.portal_user.is_loggedin = true })],
  ['external route override', () => mutateInput('meta', meta => { meta.external_url = 'https://example.invalid/jobs' })],
  ['internal route override', () => mutateInput('meta', meta => { meta.internal_list_url = BOARD_URL })],
  ['row route override', () => mutateInput('jobs', rows => { rows[0].$url = genuine.requestedUrl })],
  ['row presence override', () => mutateInput('jobs', rows => { rows[0].$presence = true })],
  ['duplicate native role ID', () => mutateInput('jobs', rows => { rows[1].id = rows[0].id })],
  ['changed bootstrap default', () => ({ ...genuine, boardHtml: replaceOnce(genuine.boardHtml, '{"default":true}', '{"default":false}') })]
]
for (const [name, change] of boardRejections) test('current board rejects ' + name, () => {
  const input = change()
  assert.throws(() => board(input), /Ultraviolette (?:native contract|current layout3)/)
})

const detailRejections = [
  ['wrong requested tenant', () => ({ ...genuine, requestedUrl: genuine.requestedUrl.replace('ultraviolette.', 'other.') })],
  ['wrong requested role ID', () => ({ ...genuine, requestedUrl: genuine.requestedUrl.replace(genuine.nativeRoleId, '89246000010545110') })],
  ['wrong requested title path', () => ({ ...genuine, requestedUrl: genuine.requestedUrl.replace('Engineering-Manager', 'Different-Role') })],
  ['wrong requested source', () => ({ ...genuine, requestedUrl: genuine.requestedUrl.replace('CareerSite', 'OtherSite') })],
  ['requested fragment', () => ({ ...genuine, requestedUrl: genuine.requestedUrl + '#synthetic' })],
  ['changed response URL', () => ({ ...genuine, responseUrl: canonical })],
  ['changed detail employer', () => mutateDetailData('meta', meta => { meta.org_info.company_name = 'Different employer' })],
  ['changed detail tenant override', () => mutateDetailData('meta', meta => { meta.external_url = 'https://example.invalid/jobs' })],
  ['canonical tenant differs', () => changeCanonical(canonical.replace('ultraviolette.', 'other.'))],
  ['changed detail role ID', () => mutateDetailData('jobs', rows => { rows[0].id = '89246000010545110' })],
  ['duplicate detail roles', () => mutateDetailData('jobs', rows => { rows.push(copy(rows[0])) })],
  ['hidden detail model carrier', () => ({ ...genuine, detailHtml: genuine.detailHtml.slice(0, 1726799) + '<template>' + genuine.detailHtml.slice(1726799, 1781001) + '</template>' + genuine.detailHtml.slice(1781001) })],
  ['changed model initializer activation', () => ({ ...genuine, detailHtml: replaceOnce(genuine.detailHtml, 'initializeMeta(false,false);', 'initializeMeta(true,false);') })],
  ['data only inside an unused function', () => ({ ...genuine, detailHtml: genuine.detailHtml.slice(0, 1726799) + '<script>function unused(){' + genuine.detailHtml.slice(1726807, 1780992) + '}</script>' + genuine.detailHtml.slice(1781001) })],
  ['nonliteral native meta', () => { const location = declaration(genuine.detailHtml, 'meta'); return { ...genuine, detailHtml: genuine.detailHtml.slice(0, location.start) + 'readSomeOtherMeta()' + genuine.detailHtml.slice(location.end) } }],
  ['duplicate native data key', () => {
    const location = declaration(genuine.detailHtml, 'jobs')
    const value = location.item.init.arguments[0].value.replace('{', '{"id":"synthetic-duplicate",')
    return { ...genuine, detailHtml: genuine.detailHtml.slice(0, location.start) + 'JSON.parse(' + JSON.stringify(value).replaceAll('<', '\\u003c') + ')' + genuine.detailHtml.slice(location.end) }
  }],
  ['unsafe native data key', () => mutateDetailData('meta', meta => { meta.org_info.constructor = 'synthetic-unsafe-key' })]
]
for (const [name, change] of detailRejections) test('current detail rejects ' + name, () => {
  assert.throws(() => detail(change()), /Ultraviolette (?:native contract|current layout3)/)
})

test('unreviewed same-ID canonical pair stays held', () => held(changeCanonical(canonical.replace('Engineering-Manager', 'Different-Title')), 'unreviewed-native-canonical-pair'))
test('unpublished native role remains observed and held', () => held(mutateRole(row => { row.Publish = false; row.Keep_on_Career_Site = true }), 'native-unpublished'))
test('locked native role remains held', () => held(mutateRole(row => { row.Is_Locked = true }), 'native-locked'))
test('explicit foreign native country remains held without India inference', () => held(mutateRole(row => { row.Country = 'Canada'; row.City = 'Toronto'; row.State = 'Ontario' }), 'not-explicit-india'))
test('contradictory state and country remain held', () => held(mutateRole(row => { row.State = 'California' }), 'native-geography-contradiction'))
test('unknown native state remains held', () => held(mutateRole(row => { row.State = 'Karnata' }), 'unreviewed-native-state'))
test('unknown native geographic field remains held', () => held(mutateRole(row => { row.Region = 'India' }), 'unreviewed-native-geographic-field'))
test('changed shared native field remains held', () => held(mutateDetailData('jobs', rows => { rows[0].Industry = 'Different' }), 'native-list-detail-mismatch'))
test('complete criteria text mismatch remains held', () => held(mutateDetailData('jobs', rows => { rows[0].Job_Description = rows[0].Job_Description.replace('10–14 years', '1 year') }), 'native-full-criteria-mismatch'))
test('hidden original criteria remain held', () => held(mutateDetailData('jobs', rows => { rows[0].Job_Description = '<div hidden>' + rows[0].Job_Description + '</div>' }), 'native-criteria-unqualified'))
test('plain u does not authorize styled u', () => held(mutateDetailData('jobs', rows => { rows[0].Job_Description = rows[0].Job_Description.replace('<u>', '<u style="display:none">') }), 'native-criteria-unqualified'))
test('unread native criteria media remain held', () => held(mutateDetailData('jobs', rows => { rows[0].Job_Description += '<img src="https://example.invalid/criteria.png">' }), 'native-criteria-unqualified'))
test('executable native criteria remain held', () => held(mutateDetailData('jobs', rows => { rows[0].Job_Description += '<script>unreviewed()</script>' }), 'native-criteria-unqualified'))
test('unread public attachments remain held', () => {
  const location = declaration(genuine.detailHtml, 'public_attachments_info')
  const changed = { ...genuine, detailHtml: genuine.detailHtml.slice(0, location.start) + '[{"id":"synthetic-unread-attachment"}]' + genuine.detailHtml.slice(location.end) }
  held(changed, 'unread-native-attachments')
})
test('unknown criteria-bearing native detail field remains held', () => held(mutateDetailData('jobs', rows => { rows[0].Requirements = 'Additional required native qualification' }), 'unreviewed-native-detail-field'))
test('zero native candidates never certify an empty employer inventory', () => {
  const result = board(mutateInput('jobs', rows => { rows.length = 0 }))
  incomplete(result); assert.equal(result.rows.length, 0)
})
