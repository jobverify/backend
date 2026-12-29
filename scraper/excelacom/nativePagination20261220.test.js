import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { BOARD_URL, COMPANY_CAREERS_URL, createExcelacomScraper, parseNativeListing } from './script.js'

// These are the exact four public bodies from the December 20 acquisition.
// No role details or closing inventory are supplied by this prefix fixture.
const read = (name, expected) => {
  const bytes = readFileSync(new URL('./test-data/2026-12-20-' + name + '.html', import.meta.url))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected)
  return bytes.toString('utf8')
}
const careers = read('careers', 'f5157ad40aa7ca9f6bbcad891ee552bc8633832f45259a455babcfdb0fbe9390')
const search = read('search', '19c9d8d81ff50812b8a0d90f97429c1522e5cea773382d948b230fa30702513b')
const listing = read('listing', '78ce50ac83732ba396f9f648ba946ff93994a382225a907ad7418ab41d627af2')
const fragment = read('continuation', '107fd4bca2866001d44ea08a905b6cf0c95fa2cc783e6f459c283c761a1fa959')
const ENTRY = 'https://phg.tbe.taleo.net/phg02/ats/careers/v2/jobSearch?act=redirectCwsV2&cws=38&org=EXCELACOM'
const NEXT = 'https://phg.tbe.taleo.net/phg02/ats/careers/v2/searchResults?next&rowFrom=10&act=null&sortColumn=null&sortOrder=null&currentTime=1797805161840'
const relativeNext = NEXT.replace('https://phg.tbe.taleo.net', '')
const roleUrl = id => 'https://phg.tbe.taleo.net/phg02/ats/careers/v2/viewRequisition?org=EXCELACOM&cws=38&rid=' + id
const context = { requestedUrl: NEXT, priorCount: 10, reportedTotal: 12 }
const cookie = 'JSESSIONID=offline-public-session; Path=/phg02/ats; Secure; HttpOnly'
const boundary = Error('Only genuine listing bodies were captured; role details are unavailable')

test('genuine first page preserves its literal session continuation and all ten employer-bound role identities', () => {
  const page = parseNativeListing(listing)
  assert.equal(page.reportedTotal, 12)
  assert.equal(page.nextUrl, NEXT)
  assert.deepEqual(page.jobs.map(row => row.jobId), ['3397', '3403', '3393', '3394', '3399', '3402', '3400', '3407', '3405', '3406'])
  for (const row of page.jobs) assert.equal(row.sourceUrl, roleUrl(row.jobId))
})

test('genuine continuation inherits the proven count and completes twelve distinct native role identities', () => {
  const first = parseNativeListing(listing), last = parseNativeListing(fragment, context)
  assert.equal(last.reportedTotal, 12)
  assert.equal(last.nextUrl, null)
  assert.deepEqual(last.jobs.map(row => row.jobId), ['3404', '3401'])
  assert.equal(new Set([...first.jobs, ...last.jobs].map(row => row.jobId)).size, 12)
  assert.equal(last.jobs[0].title, 'Principal Data Engineer – Telecommunication B2B Data Team')
})

test('a bare or incorrectly scoped fragment cannot establish a native inventory', () => {
  for (const supplied of [undefined, {}, { ...context, requestedUrl: BOARD_URL }, { ...context, priorCount: 9 }, { ...context, reportedTotal: null }]) {
    assert.throws(() => parseNativeListing(fragment, supplied), /Excelacom native/)
  }
})

test('session continuation rejects foreign host, employer keys, duplicate fields, invented offsets and unreviewed query values', () => {
  const bad = [
    NEXT.replace('phg.tbe.taleo.net', 'unrelated.example'), NEXT + '&org=OTHER', NEXT + '&org=EXCELACOM&cws=38',
    NEXT + '&rowFrom=10', NEXT.replace('rowFrom=10', 'rowFrom=11'), NEXT.replace('rowFrom=10', 'rowFrom=0'),
    NEXT.replace('act=null', 'act=search'), NEXT.replace('currentTime=1797805161840', 'currentTime=now'),
    NEXT + '&filter=India', NEXT + '#other',
  ]
  // The genuine page repeats this URL in a preceding HTML comment. Mutate the
  // actual link attribute, not that inert duplicate.
  const attribute = 'href="' + relativeNext + '"'
  assert.equal(listing.split(attribute).length, 2)
  for (const url of bad) assert.throws(() => parseNativeListing(listing.replace(attribute, 'href="' + url + '"')), /Excelacom native/, url)
})

test('a session-style URL needs the actual jscroll control and cannot be promoted from an unrelated next link', () => {
  assert.throws(() => parseNativeListing(listing.replace('class="jscroll-next"', 'class="other-next"')), /Excelacom native/)
})

test('fragment roles retain strict employer and native posting identity guards', () => {
  for (const replacement of ['org=OTHER&cws=38&rid=3404', 'org=EXCELACOM&cws=99&rid=3404', 'org=EXCELACOM&cws=38&rid=3404&rid=3401']) {
    assert.throws(() => parseNativeListing(fragment.replace('org=EXCELACOM&cws=38&rid=3404', replacement), context), /identity|posting/i)
  }
})

test('continuation rejects duplicated roles, an impossible remaining count and a fabricated full-page count', () => {
  assert.throws(() => parseNativeListing(fragment.replaceAll('rid=3401', 'rid=3404'), context), /duplicate|identity/)
  assert.throws(() => parseNativeListing(fragment, { ...context, reportedTotal: 11 }), /count|total/)
  assert.throws(() => parseNativeListing('<div id="oracletaleocwsv2-wrapper"><span class="oracletaleocwsv2-panel-number">12</span>' + fragment + '</div>', context), /fragment|continuation/)
})

const mockPrefix = (t, { issue = cookie, responseStatus = 200, fragmentBody = fragment, rotation = null } = {}) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    init.signal?.throwIfAborted()
    const headers = new Headers(init.headers)
    calls.push({ url, cookie: headers.get('cookie'), redirect: init.redirect, credentials: init.credentials, method: init.method })
    if (url === roleUrl('3397')) throw boundary
    const body = new Map([[COMPANY_CAREERS_URL, careers], [ENTRY, search], [BOARD_URL, listing], [NEXT, fragmentBody]]).get(url)
    assert.notEqual(body, undefined, 'Only currently declared public GETs may be requested')
    const responseHeaders = new Headers({ 'content-type': 'text/html;charset=UTF-8' })
    if (url === ENTRY && issue) for (const value of [issue].flat()) responseHeaders.append('set-cookie', value)
    if (url === BOARD_URL && rotation) responseHeaders.append('set-cookie', rotation)
    const status = url === BOARD_URL ? responseStatus : 200
    const response = new Response(body, { status, headers: responseHeaders })
    Object.defineProperty(response, 'url', { value: url })
    return response
  })
  return calls
}

test('default runtime carries only its own public session through the genuine continuation before reaching the first uncaptured detail', async t => {
  const calls = mockPrefix(t)
  await assert.rejects(createExcelacomScraper().run(), error => error === boundary)
  assert.deepEqual(calls.map(row => row.url), [COMPANY_CAREERS_URL, ENTRY, BOARD_URL, NEXT, roleUrl('3397')])
  assert.deepEqual(calls.map(row => row.cookie), [null, null, 'JSESSIONID=offline-public-session', 'JSESSIONID=offline-public-session', 'JSESSIONID=offline-public-session'])
  for (const row of calls) {
    assert.equal(row.method, 'GET'); assert.equal(row.redirect, 'manual'); assert.equal(row.credentials, 'omit')
    assert(!row.url.includes('applyRequisition'))
  }
})

test('anonymous session state is discarded between runs including reuse of one scraper instance', async t => {
  const calls = mockPrefix(t), scraper = createExcelacomScraper()
  await assert.rejects(scraper.run(), error => error === boundary)
  await assert.rejects(scraper.run(), error => error === boundary)
  assert.equal(calls.filter(row => row.url === ENTRY).length, 2)
  assert(calls.filter(row => row.url === ENTRY || row.url === COMPANY_CAREERS_URL).every(row => row.cookie === null))
})

test('a missing issued public session stops before any identity-free continuation request', async t => {
  const calls = mockPrefix(t, { issue: null })
  await assert.rejects(createExcelacomScraper().run(), /anonymous.*session/i)
  assert.deepEqual(calls.map(row => row.url), [COMPANY_CAREERS_URL, ENTRY, BOARD_URL])
})

for (const [label, issue] of [
  ['Domain broadening', cookie + '; Domain=.tbe.taleo.net'],
  ['path broadening', cookie.replace('/phg02/ats', '/')],
  ['missing Secure', cookie.replace('; Secure', '')],
  ['missing HttpOnly', cookie.replace('; HttpOnly', '')],
  ['duplicate session', [cookie, cookie.replace('offline-public-session', 'another-public-session')]],
]) test('anonymous session refuses ' + label + ' without continuing', async t => {
  const calls = mockPrefix(t, { issue })
  await assert.rejects(createExcelacomScraper().run(), /session.*(scope|cookie|ambiguous)|anonymous.*session/i)
  assert.deepEqual(calls.map(row => row.url), [COMPANY_CAREERS_URL, ENTRY])
})

test('unexplained public-session rotation remains an explicit failure', async t => {
  const calls = mockPrefix(t, { rotation: cookie.replace('offline-public-session', 'different-public-session') })
  await assert.rejects(createExcelacomScraper().run(), /session.*changed|session.*rotation/i)
  assert.deepEqual(calls.map(row => row.url), [COMPANY_CAREERS_URL, ENTRY, BOARD_URL])
})

test('HTTP denial stops with its status and never requests the continuation', async t => {
  const calls = mockPrefix(t, { responseStatus: 403 })
  await assert.rejects(createExcelacomScraper().run(), /HTTP 403/)
  assert.deepEqual(calls.map(row => row.url), [COMPANY_CAREERS_URL, ENTRY, BOARD_URL])
})

test('a continuation duplicate across pages stops before role details', async t => {
  const calls = mockPrefix(t, { fragmentBody: fragment.replaceAll('rid=3404', 'rid=3397') })
  await assert.rejects(createExcelacomScraper().run(), /count|identity|duplicate/i)
  assert.deepEqual(calls.map(row => row.url), [COMPANY_CAREERS_URL, ENTRY, BOARD_URL, NEXT])
})
