import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import * as native from './nativeModels.js'
import {run} from './script.js'
import {createCatalogScraper, getScraperCatalog} from '../../scraper-support/providers/index.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data-20261207/current-declarations.json.gz', import.meta.url))))
const graph = new Map(fixture.responses.map(row => [row.url, row]))
const text = row => Buffer.from(row.bodyBase64, 'base64').toString('utf8')
const expected = {
  main: {path: 'index-DinsqEQs.js', sha: '54c17bba11e06205aeffa40de06747c1dbb6bc0489fdda74465e3d639575eede'},
  origins: {path: 'src-CiJGicR7.js', sha: 'e38e272f19a91426e831f43ddab24aaa15ad75b63cc260fca8aeeaad5d9cfa27'},
  roles: {path: 'page-BzXtXv1S.js', sha: '2dcdf481df1398ba920800f07a7b2c40850676e3a1651fdd3bfc3333e8af10bc'},
  detail: {path: 'useJob-CVazzdYM.js', sha: 'c20255e92a546c535517e524be20fb8876c5f8eb9aaf53959e6e3622ca73348f'},
  locations: {path: 'locations-C3ZnT-yL.js', sha: 'f8cc099c0deb019e88e81611f1e496878de18723dcb971e5206b9d9ece35b971'},
}
const current = () => {
  const modules = native.profileForPublisher(native.publisher(text(graph.get(native.PRIMARY)))), programs = {}
  for (const key of Object.keys(expected)) programs[key] = native.program(text(graph.get(native.profileModuleURL(key, modules))), key, modules)
  return {modules, programs, contract: native.loadingContract(programs)}
}
const packet = row => ({bytes: Buffer.from(row.bodyBase64, 'base64'), requestedURL: row.url,
  finalURL: row.url, method: 'GET', body: null, status: row.status, headers: {...row.headers}, bodySHA256: row.bodySHA256})
function prefix(change) {
  const reads = []
  return {reads, fetchResponse: async (url, init) => {
    reads.push(url); assert.equal(init.method, 'GET'); assert.equal(init.body, null)
    if (url === native.API) throw Object.assign(Error('Reached current declared public careers inventory GET'), {abortRetries: true})
    const row = graph.get(url); assert.ok(row, 'Only genuine current declared originals')
    const result = packet(row); change?.(result, url); return result
  }}
}

test('seven genuine current declarations retain complete bodies and provenance without claiming inventory', () => {
  assert.equal(fixture.synthetic, false); assert.equal(fixture.validCurrentCheck, false)
  assert.equal(fixture.responses.length, 7); assert.equal(graph.size, 7)
  for (const row of fixture.responses) {
    const bytes = Buffer.from(row.bodyBase64, 'base64')
    assert.equal(createHash('sha256').update(bytes).digest('hex'), row.bodySHA256); assert.equal(bytes.length, row.bytes)
  }
  assert.equal(graph.get(native.ENTRY).status, 301); assert.equal(graph.get(native.ENTRY).headers.location, native.PRIMARY)
})

test('the exact current declaration selects its entire reviewed five-program profile', () => {
  const {modules, contract} = current()
  assert.deepEqual(modules, expected); assert.equal(native.CURRENT_20261207_MODULES, modules)
  assert.equal(contract.inventoryURL, native.API); assert.equal(contract.method, 'GET')
  assert.equal(contract.officeCountryModels.length, 11); assert.equal(contract.publisherProgramsExecuted, false)
})

test('the current graph reaches only the declared public inventory after all seven originals', async () => {
  const input = prefix()
  await assert.rejects(() => run(input), /Reached current declared public careers inventory GET/)
  assert.equal(input.reads.length, 8); assert.equal(input.reads.at(-1), native.API)
})

test('all eleven historical graph objects remain available alongside the new exact profile', () => {
  const historical = [native.MODULES, native.CURRENT_MODULES, native.CURRENT_20261110_MODULES,
    native.CURRENT_20261111_MODULES, native.CURRENT_20261113_MODULES, native.CURRENT_20261116_MODULES,
    native.CURRENT_20261117_MODULES, native.CURRENT_20261119_MODULES, native.CURRENT_20261120_MODULES,
    native.CURRENT_20261125_MODULES, native.CURRENT_20261128_MODULES]
  assert.equal(native.MODULE_PROFILES.length, 13)
  historical.forEach((profile, index) => assert.equal(native.MODULE_PROFILES[index], profile))
  assert.equal(native.MODULE_PROFILES[11], native.CURRENT_20261207_MODULES)
  assert.equal(native.MODULE_PROFILES[12], native.CURRENT_20261219_MODULES)
})

for (const key of Object.keys(expected)) test('unknown whole current ' + key + ' bytes stop before API reads', async () => {
  const input = prefix((row, url) => {
    if (url === native.PRIMARY + 'assets/' + expected[key].path) {
      row.bytes = Buffer.concat([row.bytes, Buffer.from('\nvoid 0;')]); row.bodySHA256 = native.sha(row.bytes)
    }
  })
  await assert.rejects(() => run(input), new RegExp('declared ' + key + ' program changed'))
  assert.equal(input.reads.includes(native.API), false)
})

for (const [name, key, before, after, message] of [
  ['roles route binding', 'main', 'path:`roles`,element:(0,P.jsx)(yS,{})', 'path:`roles`,element:(0,P.jsx)(nS,{})', 'roles route binding'],
  ['production factory', 'main', 'function yv(){return c(`production`,!0)}', 'function yv(){return c(`staging`,!0)}', 'production inventory client'],
  ['core client', 'main', 'function bv(){return s(`core`,yv())}', 'function bv(){return s(`internal`,yv())}', 'production inventory client'],
  ['inventory callback', 'main', 'async function Zx(){return(await xv().careers.jobsList()).jobs}', 'async function Zx(){return(await other().careers.jobsList()).jobs}', 'consumer binding'],
  ['exported client', 'main', 'xv as s', 'Zx as s', 'consumer binding'],
  ['detail imported client', 'detail', 'import{i as e,s as t}from"./index-DinsqEQs.js"', 'import{i as e,r as t}from"./index-DinsqEQs.js"', 'consumer binding'],
  ['detail callback', 'detail', 'async function Q([,e]){return(await t().careers.jobGetById(e)).job}', 'async function Q([,e]){return(await other().careers.jobGetById(e)).job}', 'consumer binding'],
  ['role detail import', 'roles', 'import{t as s}from"./useJob-CVazzdYM.js"', 'import{n as s}from"./useJob-CVazzdYM.js"', 'consumer binding'],
  ['core origin', 'origins', 'production:`api-core.livingsocial.com`', 'production:`foreign.example`', 'production core origin'],
  ['inventory GET', 'detail', 'callTypedAPI(`GET`,`/careers/jobs`)', 'callTypedAPI(`POST`,`/careers/jobs`)', 'GET declarations'],
  ['detail GET', 'detail', 'callTypedAPI(`GET`,`/careers/jobs/${encodeURIComponent(e)}`)', 'callTypedAPI(`POST`,`/careers/jobs/${encodeURIComponent(e)}`)', 'GET declarations'],
  ['complete criteria renderer', 'roles', 'dangerouslySetInnerHTML:{__html:t.contentHtml}', 'children:t.title', 'role rendering contract'],
]) test('the current-only reviewed consumer plan rejects changed ' + name, () => {
  const {programs} = current(); assert.ok(programs[key].wholeProgram.includes(before))
  const changed = {...programs, [key]: {...programs[key], wholeProgram: programs[key].wholeProgram.replace(before, after)}}
  assert.throws(() => native.loadingContract(changed), new RegExp(message))
})

test('current and historical program graphs cannot be mixed', () => {
  const {programs} = current()
  const mixed = {...programs, detail: {...programs.detail, url: native.profileModuleURL('detail', native.CURRENT_20261128_MODULES)}}
  assert.throws(() => native.loadingContract(mixed), /mixed reviewed native program graphs/)
})

for (const [name, replacement] of [['unknown', '/assets/index-unreviewed.js'], ['foreign', 'https://foreign.example/assets/index-DinsqEQs.js']]) {
  test('a ' + name + ' main declaration cannot authorize the current graph', () => {
    const html = text(graph.get(native.PRIMARY)).replace('/assets/index-DinsqEQs.js', replacement)
    assert.throws(() => native.publisher(html), /main module changed/)
  })
}

test('registered unknown current native holds cannot initiate generic discovery', async t => {
  const reads = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    reads.push(String(url)); assert.equal(init.method, 'GET'); assert.equal(init.credentials, 'omit')
    const row = graph.get(String(url)); assert.ok(row, 'No other publisher route may be requested')
    const body = String(url) === native.PRIMARY
      ? text(row).replace('/assets/index-DinsqEQs.js', '/assets/index-unreviewed.js') : Buffer.from(row.bodyBase64, 'base64')
    return Object.defineProperty(new Response(body, {status: row.status, headers: row.headers}), 'url', {value: String(url)})
  })
  const catalog = getScraperCatalog().find(row => row.source === 'groupon')
  await assert.rejects(() => createCatalogScraper(catalog).run(), /current declared main module changed/)
  assert.deepEqual(reads, [native.ENTRY, native.PRIMARY])
})
