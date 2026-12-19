import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { verifyCurrentRegisteredCompletion } from '../riotgames.workday/currentCompletionTestSupport.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-contract-20261206.json.gz', import.meta.url))))
const career = 'https://www.claas.com/en-in/about-claas/career-light', board = 'https://recruiting.claas.com/'
const first = board + 'search/?createNewAlert=false&q='
const second = board + 'search/?q=&sortColumn=referencedate&sortDirection=desc&startrow=100'
const surfaces = { [career]: ['careers', fixture.careers], [board]: ['board', fixture.board], [first]: ['page1', fixture.page1], [second]: ['page2', fixture.page2],
 ...Object.fromEntries(fixture.details.map((item, index) => [item.url, ['detail' + index, item.body]])) }
globalThis.fetch = () => { throw Error('Unexpected live request in retained contract tests') }
const replay = (change = (_name, html) => html) => {
 const calls = []
 return { calls, fetchImpl: async url => {
  calls.push(url)
  assert.ok(surfaces[url], 'Only currently declared public inventory URLs may be read: ' + url)
  const [name, body] = surfaces[url]
  const response = new Response(change(name, body, calls), { status: 200, headers: { 'content-type': 'text/html' } })
  Object.defineProperty(response, 'url', { value: url }); return response
 } }
}
const options = change => ({ ...replay(change), requestIntervalMs: 0 })

test('CLAAS reconciles all 187 current global native records before qualifying zero India roles', async () => {
 const transport = options(), jobs = await run(transport), evidence = readInventoryEvidence(jobs)
 assert.equal(jobs.length, 0)
 assert.equal(evidence.status, 'complete-inventory')
 assert.equal(evidence.reportedTotal, 187)
 assert.equal(evidence.indiaFacetCount, 0)
 assert.equal(jobs.nativeCollectionEvidence.records.length, 187)
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete, true)
 assert.equal(transport.calls.length, 12)
 assert.equal(transport.calls.filter(url => url === first).length, 2)
 assert.equal(transport.calls.filter(url => url === second).length, 2)
 assert.ok(transport.calls.every(url => !url.includes('q=India') && !url.includes('facetValues')))
 verifyCurrentRegisteredCompletion(jobs, 'claas', new Date().toISOString(), 187)
})

test('CLAAS keeps native country-code provenance and does not mistake US state IN for India', async () => {
 const jobs = await run(options()), records = jobs.nativeCollectionEvidence.records
 const indiana = records.filter(row => /, IN, US,/.test(row.nativeLocation))
 assert.ok(indiana.length > 0)
 assert.ok(indiana.every(row => row.sourceNativeCountryCode === 'US' && row.countryEvidence === 'native-location-display-country-code'))
 const argentina = records.filter(row => row.countryEvidence === 'native-location-and-current-role-detail-corroboration')
 assert.equal(argentina.length, 2)
 assert.ok(argentina.every(row => row.sourceNativeCountryCode === 'AR' && row.roleCountryCorroboration.employer === 'CLAAS Argentina S.A.'))
})

test('CLAAS refuses a missing or hidden native row while the publisher total still includes it', async () => {
 for (const change of [html => html.replace(/<tr\b[^>]*class="data-row"[^>]*>[\s\S]*?<\/tr>/, ''), html => html.replace('class="data-row"', 'class="data-row" hidden')]) {
  assert.notEqual(change(fixture.page1), fixture.page1)
  await assert.rejects(run(options((name, html) => name === 'page1' ? change(html) : html)), /row|count|range|total/i)
 }
})

test('CLAAS requires every declared page and consistent total without duplicate identities', async () => {
 for (const change of [html => html.replaceAll('of <b>187</b>', 'of <b>188</b>'), html => html.replaceAll('1376682357', '754213402')]) {
  assert.notEqual(change(fixture.page1), fixture.page1)
  await assert.rejects(run(options((name, html) => name === 'page1' ? change(html) : html)), /total|count|duplicate|identity|page|range/i)
 }
})

test('CLAAS unknown country and new India inventory cannot become a verified zero', async () => {
 for (const replacement of ['Le Mans, ZZ, 72027', 'Bengaluru, IN, 560001']) {
  const changed = fixture.page1.replaceAll('Le Mans, FR, 72027', replacement)
  assert.notEqual(changed, fixture.page1)
  await assert.rejects(run(options((name, html) => name === 'page1' ? changed : html)), /country|India|location/i)
 }
})

test('CLAAS ambiguous postal text requires matching active native detail corroboration', async () => {
 for (const change of [html => html.replaceAll('CLAAS Argentina S.A.', 'Different employer'), html => html.replaceAll('Tandil, AR, Rotonda, C', 'Other place'), html => html.replaceAll('En Argentina estamos', 'En otro lugar estamos')]) {
  await assert.rejects(run(options((name, html) => name === 'detail0' ? change(html) : html)), /country|detail|employer|address|corroboration/i)
 }
})

test('CLAAS filtered keyword and selected country controls cannot qualify a global inventory', async () => {
 for (const change of [html => html.replace('name="q"', 'name="q" value="India"'), html => html + '<select name="country"><option value="IN" selected>India</option></select>']) {
  assert.notEqual(change(fixture.board), fixture.board)
  await assert.rejects(run(options((name, html) => name === 'board' ? change(html) : html)), /filter|query|unfiltered/i)
 }
})

test('CLAAS additional active openings handoff or iframe prevents public completeness', async () => {
 for (const [surface, extra] of [['careers', '<a href="/jobs/other">Other openings</a>'], ['page2', '<iframe src="https://example.com/jobs"></iframe>'], ['board', '<button onclick="window.open(\'https://example.com/jobs\')">View jobs</button>'], ['page1', '<iframe srcdoc="&lt;a href=/jobs&gt;Jobs&lt;/a&gt;"></iframe>']]) {
  await assert.rejects(run(options((name, html) => name === surface ? html + extra : html)), /handoff|frame|inventory/i)
 }
})

test('CLAAS rechecks the complete page and role country contracts before completion', async () => {
 const transport = options((name, html, calls) => name === 'page2' && calls.filter(url => url === second).length === 2 ? html.replaceAll('of <b>187</b>', 'of <b>188</b>') : html)
 await assert.rejects(run(transport), /closing|total|count|range/i)
})

test('CLAAS stops after the first denied public request', async () => {
 let count = 0
 await assert.rejects(run({ requestIntervalMs: 0, fetchImpl: async () => { count++; return new Response('denied', { status: 429, headers: { 'content-type': 'text/html' } }) } }), error => error.status === 429)
 assert.equal(count, 1)
})
