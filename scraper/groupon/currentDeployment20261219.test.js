import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as native from './nativeModels.js'
import {run} from './script.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data-20261219/current-declarations.json.gz', import.meta.url))))
const graph = new Map(fixture.responses.map(row => [row.url, row]))
const text = row => Buffer.from(row.bodyBase64, 'base64').toString('utf8')
const expected = {
  main: {path: 'index-O8E_XDIH.js', sha: '6c9d6ad1b6fbf43294c09ddb09a4b5f70d543597eecb4b6f55e43e2e61692eea'},
  origins: {path: 'src-Bdr4EBTz.js', sha: '944f739fb6a6810e7813661abf769794f565de579321f02278e5496db869c779'},
  roles: {path: 'page-o5jEEvw0.js', sha: '5bddaca2302945eaa579a24db6b5943675086a2fb2c441f0e0d9dcc2c327b624'},
  detail: {path: 'useJob-BrMpAdpz.js', sha: '774cd6278556bd2c0efb6d54c2b7e26fee842ebcc80ac6959df95d7961789fbe'},
  locations: {path: 'locations-C3ZnT-yL.js', sha: 'f8cc099c0deb019e88e81611f1e496878de18723dcb971e5206b9d9ece35b971'},
}
const current = () => {
  const modules = native.profileForPublisher(native.publisher(text(graph.get(native.PRIMARY)))), programs = {}
  for (const key of Object.keys(expected)) programs[key] = native.program(text(graph.get(native.profileModuleURL(key, modules))), key, modules)
  return {modules, programs, contract: native.loadingContract(programs)}
}
function prefix(change) {
  const reads = []
  return {reads, fetchResponse: async (url, init) => {
    reads.push(url); assert.equal(init.method, 'GET'); assert.equal(init.body, null)
    if (url === native.API) throw Object.assign(Error('Reached current declared public inventory GET'), {abortRetries: true})
    const original = graph.get(url); assert.ok(original, 'Only genuine declared originals')
    const packet = {...original, bytes: Buffer.from(original.bodyBase64, 'base64')}
    delete packet.bodyBase64
    change?.(packet, url)
    return packet
  }}
}

test('current fixture preserves seven genuine declarations without claiming vacancy inventory', () => {
  assert.equal(fixture.synthetic, false); assert.equal(fixture.validCurrentCheck, false)
  assert.equal(fixture.responses.length, 7); assert.equal(graph.size, 7)
  for (const row of fixture.responses) {
    const bytes = Buffer.from(row.bodyBase64, 'base64')
    assert.equal(native.sha(bytes), row.bodySHA256); assert.equal(bytes.length, row.bytes)
    assert.equal(row.method, 'GET'); assert.equal(row.requestedURL, row.url); assert.equal(row.finalURL, row.url)
  }
})

test('current exact publisher selects its whole five-program public read graph', () => {
  const {modules, contract} = current()
  assert.deepEqual(modules, expected); assert.equal(modules, native.CURRENT_20261219_MODULES)
  assert.equal(contract.inventoryURL, native.API); assert.equal(contract.method, 'GET')
  assert.equal(contract.officeCountryModels.length, 11); assert.equal(contract.publisherProgramsExecuted, false)
})

test('current registered entry reaches only the declared inventory GET after seven original reads', async () => {
  const input = prefix()
  await assert.rejects(() => run(input), /Reached current declared public inventory GET/)
  assert.equal(input.reads.length, 8); assert.equal(input.reads.at(-1), native.API)
})

for (const key of Object.keys(expected)) test('whole current ' + key + ' program mutation stops before inventory', async () => {
  const input = prefix((packet, url) => {
    if (url === native.PRIMARY + 'assets/' + expected[key].path) {
      packet.bytes = Buffer.concat([packet.bytes, Buffer.from('\nvoid 0;')]); packet.bodySHA256 = native.sha(packet.bytes)
    }
  })
  await assert.rejects(() => run(input), new RegExp('declared ' + key + ' program changed'))
  assert.equal(input.reads.includes(native.API), false)
})

for (const [name, before, after] of [
  ['extra active program', '</head>', '<script src="https://example.org/unknown.js"></script></head>'],
  ['hidden application frame', '</body>', '<iframe hidden src="/unreviewed"></iframe></body>'],
  ['hidden root', '<div id="root">', '<div id="root" hidden>'],
  ['stylesheet declaration', 'index-Nf0D3_jE.css', 'index-unreviewed.css'],
  ['inline styling', '</head>', '<style>#root{display:none}</style></head>'],
  ['event handler', '<body class=', '<body onload="window.location.href=\'/unknown\'" class='],
]) test('current publisher rejects changed ' + name, () => {
  const html = text(graph.get(native.PRIMARY)); assert.ok(html.includes(before))
  assert.throws(() => native.publisher(html.replace(before, after)), name === 'hidden root' ? /current declared main module changed/ : /current whole publisher changed/)
})

for (const [name, key, before, after, message] of [
  ['roles route', 'main', 'path:`roles`,element:(0,A.jsx)(WA,{})', 'path:`roles`,element:(0,A.jsx)(GA,{})', 'roles route binding'],
  ['production factory', 'main', 'function UE(){return c(`production`,!0)}', 'function UE(){return c(`staging`,!0)}', 'production inventory client'],
  ['core client', 'main', 'function WE(){return s(`core`,UE())}', 'function WE(){return s(`internal`,UE())}', 'production inventory client'],
  ['inventory callback', 'main', 'async function SA(){return(await GE().careers.jobsList()).jobs}', 'async function SA(){return(await other().careers.jobsList()).jobs}', 'consumer binding'],
  ['inventory hook', 'main', 'xA(`careers-jobs`,SA,{revalidateOnFocus:!1})', 'xA(`careers-jobs`,other,{revalidateOnFocus:!1})', 'consumer binding'],
  ['exported client', 'main', 'GE as s', 'SA as s', 'consumer binding'],
  ['detail client import', 'detail', 'import{i as e,s as t}from"./index-O8E_XDIH.js"', 'import{i as e,r as t}from"./index-O8E_XDIH.js"', 'consumer binding'],
  ['same ID callback', 'detail', 'async function Q([,e]){return(await t().careers.jobGetById(e)).job}', 'async function Q([,e]){return(await t().careers.jobGetById(123)).job}', 'consumer binding'],
  ['detail hook import', 'roles', 'import{t as s}from"./useJob-BrMpAdpz.js"', 'import{n as s}from"./useJob-BrMpAdpz.js"', 'consumer binding'],
  ['core origin', 'origins', 'production:`api-core.livingsocial.com`', 'production:`foreign.example`', 'production core origin'],
  ['inventory GET', 'detail', 'callTypedAPI(`GET`,`/careers/jobs`)', 'callTypedAPI(`POST`,`/careers/jobs`)', 'GET declarations'],
  ['detail GET', 'detail', 'callTypedAPI(`GET`,`/careers/jobs/${encodeURIComponent(e)}`)', 'callTypedAPI(`POST`,`/careers/jobs/${encodeURIComponent(e)}`)', 'GET declarations'],
  ['whole criteria', 'roles', 'dangerouslySetInnerHTML:{__html:t.contentHtml}', 'children:t.title', 'role rendering contract'],
]) test('current static read plan rejects changed ' + name, () => {
  const {programs} = current(); assert.ok(programs[key].wholeProgram.includes(before))
  const changed = {...programs, [key]: {...programs[key], wholeProgram: programs[key].wholeProgram.replace(before, after)}}
  assert.throws(() => native.loadingContract(changed), new RegExp(message))
})

test('current and earlier program tuples cannot be mixed', () => {
  const {programs} = current()
  assert.throws(() => native.loadingContract({...programs, detail: {...programs.detail, url: native.profileModuleURL('detail', native.CURRENT_20261207_MODULES)}}), /mixed reviewed native program graphs/)
})
