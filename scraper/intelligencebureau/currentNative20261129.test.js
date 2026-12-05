import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { run, extractOpenings, VACANCIES_PAGE_URL } from './script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const ROOT = 'https://www.mha.gov.in/', BOARD = ROOT + 'vacancies'
const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261129.json.gz', import.meta.url))))
const packets = new Map(fixture.packets.map(packet => {
  const body = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(createHash('sha256').update(body).digest('hex'), packet.bodySHA256)
  assert.equal(packet.status, 200)
  return [packet.url, { ...packet, html: body.toString('utf8') }]
}))
const rootHtml = packets.get(ROOT).html, boardHtml = packets.get(BOARD).html
const title = '01 Vacancy in the Foreign Language Advisor rank through deputation basis in Intelligence Bureau.'
const noticeUrl = ROOT + 'files/vacancies_documents/Vacancy_04112026.pdf'
const reader = (calls, transform = (html) => html) => async url => {
  calls.push(url)
  // This branch models the original default Fetch-follow result for RED only.
  const packet = packets.get(url === VACANCIES_PAGE_URL ? ROOT : url)
  assert.ok(packet, 'No undeclared page, archive, PDF or application request: ' + url)
  return { status: 200, url: packet.url, html: transform(packet.html, packet.url) }
}

test('IB current9-page native graph returns notice observations with unknown vacancy inventory and no inferred jobs', async () => {
  const calls = []; let audit
  const jobs = await run({ fetchText: reader(calls), requestIntervalMs: 0, onAudit: value => { audit = value } })
  assert.equal(jobs.length, 0)
  assert.equal(calls.length, 10)
  assert.equal(calls[0], ROOT)
  assert.equal(new Set(calls).size, 10)
  assert.equal(audit.observedNativeNoticeCount, 105)
  assert.equal(audit.explicitIBNoticeCount, 1)
  assert.equal(audit.observedRecordCount, 1)
  assert.equal(audit.observedVacancyCount, 0)
  assert.equal(audit.vacancyTotal, null)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.companyGlobalTotal, null)
  assert.equal(audit.sourceScopeComplete, false)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(audit.pages.length, 9)
  assert.deepEqual(audit.pages.map(page => page.cards.length).sort((a, b) => a - b), [9, 12, 12, 12, 12, 12, 12, 12, 12])
  const notice = audit.sourceNativeRaw[0]
  assert.equal(notice.title, title)
  assert.equal(notice.descriptionText, title)
  assert.equal(notice.publishedDateText, '04.11.2026')
  assert.equal(notice.noticeUrl, noticeUrl)
  assert.ok(notice.sourceNativeHtml.includes('vacanciesBox'))
  for (const key of ['country', 'city', 'location', 'jobId', 'requisitionId', 'applyUrl', 'legalHiringEmployer', 'fullRoleCriteria']) assert.equal(notice[key], null)
  assert.equal(notice.noticeURLRead, false)
  assert.equal(audit.applicationURLRead, false)
  assert.equal(audit.websiteJavaScriptExecuted, false)
  assert.equal(readSourceObservationEvidence(jobs, 'intelligencebureau').recordKind, 'hiring-signals')
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'discovery-only')
  assert.equal(inventory.listingComplete, false)
  assert.equal(inventory.reportedTotal, null)
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('IB actual default transport starts at the proven TLS publisher and reads only current literal native GET links', async () => {
  const prior = globalThis.fetch, calls = []
  globalThis.fetch = async (url, init) => {
    calls.push(String(url))
    assert.equal(init.method ?? 'GET', 'GET')
    assert.ok(init.signal instanceof AbortSignal)
    const packet = packets.get(String(url) === VACANCIES_PAGE_URL ? ROOT : String(url))
    assert.ok(packet)
    return Object.defineProperty(new Response(packet.html, { status: 200, headers: { 'content-type': 'text/html' } }), 'url', { value: packet.url })
  }
  try {
    const jobs = await run()
    assert.equal(jobs.length, 0)
    assert.equal(jobs.nativeCollectionEvidence.observedNativeNoticeCount, 105)
    assert.equal(calls[0], ROOT)
    assert.equal(calls.length, 10)
    assert.ok(calls.every(url => url === ROOT || /^https:\/\/www\.mha\.gov\.in\/vacancies(?:\?page=[1-8])?$/.test(url)))
  } finally { globalThis.fetch = prior }
})

test('IB changed root title, canonical and neutral handoff fail before a board read', async () => {
  const mutations = [
    html => html.replace('Home | Ministry of Home Affairs', 'Other Publisher'),
    html => html.replace('rel="canonical" href="https://www.mha.gov.in/"', 'rel="canonical" href="https://foreign.invalid/"'),
    html => html.replaceAll('href="/vacancies"', 'href="/not-a-career"'),
    html => html.replaceAll('href="/vacancies"', 'href="/vacancies?filter=IB"'),
    html => html.replaceAll('href="/vacancies"', 'href="/vacancies#filtered"'),
    html => html.replaceAll('href="/vacancies"', 'href="https://user:secret@www.mha.gov.in/vacancies"'),
  ]
  for (const mutate of mutations) {
    const changed = mutate(rootHtml); assert.notEqual(changed, rootHtml)
    const calls = []
    await assert.rejects(run({ fetchText: reader(calls, (html, url) => url === ROOT ? changed : html), requestIntervalMs: 0 }))
    assert.deepEqual(calls, [ROOT])
  }
})

test('IB canonical and publisher copy cannot be borrowed from inert or foreign ancestry', async () => {
  for (const tag of ['template', 'object', 'svg', 'math']) {
    const calls = [], changed = '<html><head><title>Other</title></head><body><' + tag + '>' + rootHtml + '</' + tag + '></body></html>'
    await assert.rejects(run({ fetchText: reader(calls, (html, url) => url === ROOT ? changed : html), requestIntervalMs: 0 }))
    assert.deepEqual(calls, [ROOT])
  }
})

test('IB changed canonical, anonymous settings or filter defaults cannot confer the current native scope', async () => {
  const mutations = [
    html => html.replace('rel="canonical" href="https://www.mha.gov.in/vacancies"', 'rel="canonical" href="https://foreign.invalid/vacancies"'),
    html => html.replace('"uid":0', '"uid":1'),
    html => html.replace('"currentPath":"vacancies"', '"currentPath":"other"'),
    html => html.replace('name="field_vacancies_subtitle_value" value=""', 'name="field_vacancies_subtitle_value" value="IB"'),
  ]
  for (const mutate of mutations) {
    const changed = mutate(boardHtml); assert.notEqual(changed, boardHtml)
    const calls = []
    await assert.rejects(run({ fetchText: reader(calls, (html, url) => url === BOARD ? changed : html), requestIntervalMs: 0 }))
    assert.deepEqual(calls, [ROOT, BOARD])
  }
})

test('IB decorated, foreign or out-of-bound native pager links are rejected before further GETs', async () => {
  for (const href of ['https://foreign.invalid/vacancies?page=1', 'https://user:secret@www.mha.gov.in/vacancies?page=1', '?page=1&filter=IB', '?page=1#other', '?page=9']) {
    const changed = boardHtml.replaceAll('href="?page=1"', 'href="' + href + '"'); assert.notEqual(changed, boardHtml)
    const calls = []
    await assert.rejects(run({ fetchText: reader(calls, (html, url) => url === BOARD ? changed : html), requestIntervalMs: 0 }))
    assert.deepEqual(calls, [ROOT, BOARD])
  }
})

test('IB an unobserved card shape is held rather than discarded or turned into an empty inventory', async () => {
  const changed = boardHtml.replace(/(<div class="vacanciesTitle">)[\s\S]*?(<\/div>)/, '$1$2'); assert.notEqual(changed, boardHtml)
  const calls = []
  await assert.rejects(run({ fetchText: reader(calls, (html, url) => url === BOARD ? changed : html), requestIntervalMs: 0 }))
  assert.deepEqual(calls, [ROOT, BOARD])
})

test('IB employer binding uses its explicit native notice title without borrowing description or ministry identity', async () => {
  const changed = boardHtml.replace('<div class="vacanciesTitle">' + title + '</div>', '<div class="vacanciesTitle">Security Assistant in Another Agency</div>'); assert.notEqual(changed, boardHtml)
  const calls = []; let audit
  const jobs = await run({ fetchText: reader(calls, (html, url) => url === BOARD ? changed : html), requestIntervalMs: 0, onAudit: value => { audit = value } })
  assert.equal(jobs.length, 0)
  assert.equal(audit.observedNativeNoticeCount, 105)
  assert.equal(audit.explicitIBNoticeCount, 0)
  assert.deepEqual(audit.sourceNativeRaw, [])
  assert.equal(audit.vacancyTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('IB known error metadata keeps HTTP status before html consumption and preserves retry metadata', async () => {
  let reads = 0
  await assert.rejects(run({ requestIntervalMs: 0, fetchText: async () => ({ status: 503, url: ROOT, headers: new Headers({ 'retry-after': '42' }), get html() { reads++; throw Error('later body failure') } }) }), error => error.status === 503 && error.retryDelayMs === 42000)
  assert.equal(reads, 0)
})

test('IB caller pre-abort and simultaneous response-accessor abort preserve opaque reasons', async () => {
  for (const preAbort of [true, false]) {
    const controller = new AbortController(), reason = Object.freeze({ caller: 'IB cancellation', preAbort }); let calls = 0
    if (preAbort) controller.abort(reason)
    await assert.rejects(run({ signal: controller.signal, requestIntervalMs: 0, fetchText: async () => { calls++; return { get status() { controller.abort(reason); throw Error('later metadata failure') }, html: rootHtml } } }), error => error === reason)
    assert.equal(calls, preAbort ? 0 : 1)
  }
})

test('IB audit sync and async failures cannot replace simultaneous caller cancellation', async () => {
  for (const asynchronous of [false, true]) {
    const controller = new AbortController(), reason = Object.freeze({ caller: 'IB audit cancellation', asynchronous })
    const observer = () => { controller.abort(reason); if (asynchronous) return Promise.reject(Error('later observer rejection')); throw Error('later observer throw') }
    await assert.rejects(run({ signal: controller.signal, requestIntervalMs: 0, fetchText: reader([]), onAudit: observer }), error => error === reason)
  }
})

test('IB audit failures without caller cancellation retain observer identity and cannot mutate the retained audit', async () => {
  for (const asynchronous of [false, true]) {
    const failure = Object.freeze({ observer: 'IB observer failure', asynchronous })
    await assert.rejects(run({ requestIntervalMs: 0, fetchText: reader([]), onAudit: audit => { audit.sourceNativeRaw.length = 0; if (asynchronous) return Promise.reject(failure); throw failure } }), error => error === failure)
  }
  const jobs = await run({ requestIntervalMs: 0, fetchText: reader([]), onAudit: audit => { audit.sourceNativeRaw.length = 0 } })
  assert.equal(jobs.nativeCollectionEvidence.sourceNativeRaw.length, 1)
})

test('IB legacy notice extraction preserves serial and PDF as raw notice facts without invented qualification', () => {
  const legacy = '<html><title>Vacancies | Ministry of Home Affairs</title><body>Ministry of Home Affairs Vacancies<table><tr><th>SR-No</th><th>Keyword</th><th>Download/Link</th></tr><tr><td>11</td><td>' + title + '</td><td><a href="' + noticeUrl + '">Download</a></td></tr></table></body></html>'
  const records = extractOpenings(legacy)
  assert.equal(records.length, 1)
  for (const key of ['country', 'location', 'jobId', 'requisitionId', 'applyUrl', 'jobDescription']) assert.equal(records[0][key], null)
  assert.equal(records[0].sourceNativeSerial, '11')
  assert.equal(records[0].noticeUrl, noticeUrl)
  assert.equal(extractOpenings(legacy.replaceAll(title, 'Security Assistant in Another Agency')).length, 0)
})
