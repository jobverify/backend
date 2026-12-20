import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import { parse } from 'acorn'
import { run, createExaScraper, CAREERS_URL, ASHBY_JOB_BOARD_URL } from './script.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'

const packets = ['careers', 'board', 'detail'].map(name => JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-' + name + '-20261220.json.gz', import.meta.url)))))
const ROLE_URL = packets[2].url, ID = ROLE_URL.split('/').at(-1)
function exchange(t, alter = value => value) {
  const reads = [], saved = globalThis.fetch
  const fetchImpl = async (input, init) => {
    const url = String(input), packet = packets.find(value => value.url === url)
    assert(packet, 'Only original configured/literal public routes'); assert(reads.length < 6); reads.push({ url, init })
    const body = alter(Buffer.from(packet.bodyBase64, 'base64').toString('utf8'), url, reads.length)
    return Object.defineProperty(new Response(body, { status: 200, headers: packet.headers }), 'url', { value: url })
  }
  globalThis.fetch = fetchImpl; t.after(() => { globalThis.fetch = saved })
  return { reads, fetchImpl }
}
const options = mock => ({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 })
function changeBoard(text, mutate) { const data = JSON.parse(text); mutate(data); return JSON.stringify(data) }
function changeDetail(html, mutate) {
  const doc = readNativeDocument(html, { sourceRanges: true }), node = doc.nodes(n => n.tag === 'script' && !n.attrs.src && /window\.__appData\s*=/.test(n.raw ?? ''))[0]
  assert(node)
  const ast = parse(node.raw, { ecmaVersion: 'latest' }), expression = ast.body.find(n => n.type === 'ExpressionStatement' && n.expression.type === 'AssignmentExpression' && n.expression.left.object?.name === 'window' && n.expression.left.property?.name === '__appData')?.expression
  assert(expression)
  const data = JSON.parse(node.raw.slice(expression.right.start, expression.right.end)); mutate(data)
  return html.replace(node.raw, node.raw.slice(0, expression.right.start) + JSON.stringify(data) + node.raw.slice(expression.right.end))
}

test('Exa current native API and role preserve the India vacancy absent from the corporate cards', async t => {
  const mock = exchange(t), jobs = await createExaScraper({ now: () => '2026-12-20T02:00:00.000Z' }).run(options(mock))
  assert.equal(jobs.length, 1); assert.equal(jobs[0].jobId, ID); assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].sourceDetailComplete, true); assert.equal(jobs[0].sourceListingComplete, true)
  assert.equal(jobs[0].postingDate, '2026-10-23T06:52:20.168+00:00'); assert.equal(jobs[0].scrapedAt, '2026-12-20T02:00:00.000Z')
  const row = JSON.parse(Buffer.from(packets[1].bodyBase64, 'base64')).jobs.find(j => j.id === ID)
  assert.equal(jobs[0].jobDescription, row.descriptionHtml); assert.equal(jobs[0].nativeSourceRecord.api.address, null)
  assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount, 70); assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.holds.filter(h => h.reason === 'country-unknown').length, 9)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap'); assert.equal(readInventoryEvidence(jobs).reportedTotal, 70)
  assert.deepEqual(mock.reads.map(r => r.url), [CAREERS_URL, ASHBY_JOB_BOARD_URL, ROLE_URL, CAREERS_URL, ASHBY_JOB_BOARD_URL, ROLE_URL])
  for (const { init } of mock.reads) { assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit') }
})

test('Exa registered pipeline retains one full India role without company completeness or cleanup', async t => {
  const mock = exchange(t), provider = getScraperCatalog().find(row => row.source === 'exa')
  const jobs = await createCatalogScraper(provider).run(options(mock)), assessed = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(jobs.length, 1); assert.equal(assessed.rawJobs, 1)
  assert.equal(assessed.cleanupOptions.replaceExisting, false); assert.equal(mock.reads.length, 6)
  assert.equal(jobs[0].jobDescription.includes('2+ years of hands-on presales'), true)
})

const identityCases = [
  ['foreign canonical', (html, url) => url === CAREERS_URL ? html.replace('rel="canonical" href="https://exa.ai/careers"', 'rel="canonical" href="https://example.org/careers"') : html],
  ['missing live tenant handoff', (html, url) => url === CAREERS_URL ? html.replaceAll('https://jobs.ashbyhq.com/exa/', 'https://jobs.ashbyhq.com/other/') : html],
  ['duplicate native ID', (html, url) => url === ASHBY_JOB_BOARD_URL ? changeBoard(html, p => p.jobs.push(p.jobs[0])) : html],
  ['foreign role URL', (html, url) => url === ASHBY_JOB_BOARD_URL ? changeBoard(html, p => { p.jobs[0].jobUrl = p.jobs[0].jobUrl.replace('/exa/', '/other/') }) : html],
  ['missing jobs array', (html, url) => url === ASHBY_JOB_BOARD_URL ? '{"apiVersion":"1"}' : html],
]
for (const [label, alter] of identityCases) test('Exa current publication rejects ' + label, async t => {
  let mutations = 0
  const mock = exchange(t, (html, url, n) => { const changed = alter(html, url, n); if (changed !== html) mutations++; return changed })
  await assert.rejects(run(options(mock)), /Exa|exa/i); assert(mutations > 0)
})

test('Exa changed closing API holds the changed India role without changing native dates', async t => {
  const mock = exchange(t, (html, url, n) => url === ASHBY_JOB_BOARD_URL && n === 5 ? changeBoard(html, p => { p.jobs.find(j => j.id === ID).publishedAt = '2026-10-24T06:52:20.168+00:00' }) : html)
  const jobs = await run(options(mock)); assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false); assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

for (const [label, mutate] of [
  ['native employer mismatch', app => { app.organization.hostedJobsPageSlug = 'other' }],
  ['native title mismatch', app => { app.posting.title = 'Different role' }],
  ['native criteria truncation', app => { app.posting.descriptionHtml = '<p>Apply for this role</p>' }],
  ['native country label mismatch', app => { app.posting.locationName = 'Singapore' }],
]) test('Exa holds ' + label + ' while retaining the original publication', async t => {
  const mock = exchange(t, (html, url) => url === ROLE_URL ? changeDetail(html, mutate) : html)
  const jobs = await run(options(mock)); assert.equal(jobs.length, 0); assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert(jobs.nativeCollectionEvidence.holds.some(h => h.jobId === ID)); assert.equal(jobs.nativeCollectionEvidence.observedRecordCount, 70)
})

test('Exa unrelated native theme changes do not discard a complete role', async t => {
  const mock = exchange(t, (html, url, n) => url === ROLE_URL && n === 6 ? changeDetail(html, app => { app.syntheticThemePreference = 'unrelated display setting' }) : html)
  const jobs = await run(options(mock)); assert.equal(jobs.length, 1); assert.equal(jobs[0].sourceDetailComplete, true)
})

test('Exa explicit native address contradiction withholds the India role', async t => {
  const mock = exchange(t, (html, url) => url === ROLE_URL ? changeDetail(html, app => { app.posting.locationAddress = { postalAddress: { addressCountry: 'United States' } } }) : html)
  const jobs = await run(options(mock)); assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Exa stale corporate card cannot discard an independently complete current API role', async t => {
  const mock = exchange(t, (html, url) => url === ASHBY_JOB_BOARD_URL ? changeBoard(html, p => { p.jobs.splice(0, 1) }) : html)
  const jobs = await run(options(mock)); assert.equal(jobs.length, 1); assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount, 69)
})

function appendDescription(html, url, extra) {
  if (url === ASHBY_JOB_BOARD_URL) return changeBoard(html, p => { p.jobs.find(j => j.id === ID).descriptionHtml += extra })
  if (url !== ROLE_URL) return html
  const changed = changeDetail(html, app => { app.posting.descriptionHtml += extra }), doc = readNativeDocument(changed)
  const schemaNode = doc.nodes(n => n.tag === 'script' && n.attrs.type === 'application/ld+json')[0], schema = JSON.parse(schemaNode.raw)
  schema.description += extra
  return changed.replace(schemaNode.raw, JSON.stringify(schema))
}
for (const [label, extra, expected] of [
  ['mandatory criteria document', '<p>The required qualifications must also satisfy the <a href="https://exa.ai/role-requirements.pdf">attached requirements document</a>.</p>', 0],
  ['unread criteria image', '<img src="https://exa.ai/requirements.png" alt="Required skills"/>', 0],
  ['informational company document', '<p>Learn about the company in our <a href="https://exa.ai/company.pdf">company overview PDF</a>.</p>', 1],
]) test('Exa handles ' + label + ' without visiting application or document endpoints', async t => {
  const mock = exchange(t, (html, url) => appendDescription(html, url, extra)), jobs = await run(options(mock))
  assert.equal(jobs.length, expected); assert.equal(mock.reads.length, 6)
})

test('Exa entry abort wins before legacy/default getters, preserving opaque identity', async () => {
  const caller = new AbortController(), reason = Object.freeze({ exa: 'preabort' }); caller.abort(reason); let getters = 0
  await assert.rejects(createExaScraper({ get now() { getters++; throw Error('unread default') } }).run({ signal: caller.signal, get fetchText() { getters++; throw Error('unread callback') } }), error => error === reason)
  assert.equal(getters, 0)
})

test('Exa entry timeout includes option getter cost before network', async t => {
  const mock = exchange(t)
  await assert.rejects(run({ ...options(mock), sourceTimeoutMs: 10, get requestTimeoutMs() { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); return 1000 } }), error => error.name === 'TimeoutError')
  assert.equal(mock.reads.length, 0)
})

test('Exa one metadata-free callback cannot select current acquisition', async t => {
  const mock = exchange(t); let invoked = 0
  await assert.rejects(run({ ...options(mock), fetchText: () => { invoked++; return '' } }), /historical|callback/i)
  assert.equal(invoked, 0); assert.equal(mock.reads.length, 0)
})

test('Exa registered default stops the first denial without entity access or retries', async t => {
  const saved = globalThis.fetch; let reads = 0, bodies = 0, cancellations = 0
  globalThis.fetch = async (url, init) => {
    reads++; assert.equal(url, CAREERS_URL); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    return { url, status: 403, headers: new Headers(), body: { getReader() { bodies++; throw Error('unread denial') }, cancel() { cancellations++; return Promise.resolve() } } }
  }
  t.after(() => { globalThis.fetch = saved })
  const provider = getScraperCatalog().find(row => row.source === 'exa')
  await assert.rejects(createCatalogScraper(provider).run(), error => error.httpStatus === 403 && error.nativeCollectionEvidence.source === 'exa')
  assert.equal(reads, 1); assert.equal(bodies, 0); assert.equal(cancellations, 1)
})
