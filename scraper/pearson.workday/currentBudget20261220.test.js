import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { run as pearson } from './script.js'
import { run as pearsonplc } from '../pearsonplc.workday/script.js'

const fixtures = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-native-20261220.json.gz', import.meta.url)))).packets
const text = label => Buffer.from(fixtures[label].bodyBase64, 'base64').toString('utf8')
const initial = JSON.parse(text('declared-initial-listing'))
const india = JSON.parse(text('declared-india-listing'))
const originalRow = india.jobs[0], originalRecord = JSON.parse(text('declared-native-record'))
const clone = value => structuredClone(value)
const HOME = fixtures['configured-homepage'].url
const recordURL = guid => `https://microsites.dejobs.org/pearson-jobs/data/${guid}.json`
const indiaURL = offset => `https://pearson.jobs/api/v1/solr/search?page=1&${offset ? `offset=${offset}&` : ''}location=ind&num_items=15`

// These are saved authority/criteria fixtures with synthetic coherent row-count
// variants. Only the monotonic elapsed-time observation is controlled; no live
// request or source Date substitution is used by these deadline controls.
function scenario(t, { count = 1, onRead } = {}) {
  const state = { elapsed: 0, calls: [], visits: new Map() }, rows = [], records = new Map()
  t.mock.method(performance, 'now', () => state.elapsed)
  for (let index = 0; index < count; index++) {
    const row = clone(originalRow), record = clone(originalRecord)
    const guid = index ? row.guid.slice(0, 24) + index.toString(16).toUpperCase().padStart(8, '0') : row.guid
    const requisition = String(Number(row.reqid) + index)
    for (const value of [row, record]) {
      value.guid = guid; value.id = `seo.joblisting.${guid}`; value.reqid = requisition
      for (const key of ['description', 'html_description', 'text']) {
        if (typeof value[key] === 'string') value[key] = value[key].replaceAll(originalRow.reqid, requisition)
      }
    }
    record.link = `https://de.jobsyn.org/${guid.toLowerCase()}10`
    rows.push(row); records.set(guid, record)
  }
  const globalListing = clone(initial)
  globalListing.filters.country.find(value => value.display === 'India').value = count
  const fetchImpl = async (input, init) => {
    const url = String(input), visit = (state.visits.get(url) ?? 0) + 1
    state.visits.set(url, visit); state.calls.push(url)
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    const override = onRead?.({ state, url, visit, init })
    if (override !== undefined) return override
    let content, headers
    if (url === fixtures['declared-initial-listing'].url) {
      content = JSON.stringify(globalListing); headers = fixtures['declared-initial-listing'].headers
    } else if (url.startsWith('https://pearson.jobs/api/v1/solr/search?')) {
      const offset = Number(new URL(url).searchParams.get('offset') ?? 0)
      assert.equal(url, indiaURL(offset))
      const page = clone(india)
      page.jobs = rows.slice(offset, offset + 15)
      page.pagination = { has_more_pages: offset + page.jobs.length < count, offset: offset ? String(offset) : 0,
        page: offset / 15 + 1, page_size: 15, total: count, total_pages: Math.max(1, Math.ceil(count / 15)) }
      const countryFacet = page.filters.country.find(value => value.display === 'India')
      if (countryFacet) countryFacet.value = count
      content = JSON.stringify(page); headers = fixtures['declared-india-listing'].headers
    } else if (url.startsWith('https://microsites.dejobs.org/pearson-jobs/data/')) {
      const guid = /\/([A-F0-9]{32})\.json$/.exec(url)?.[1]
      assert(records.has(guid), 'Only the fixture census native records may be requested')
      content = JSON.stringify(records.get(guid)); headers = fixtures['declared-native-record'].headers
    } else {
      const packet = Object.values(fixtures).find(value => value.url === url)
      assert(packet, 'No uncaptured authority route: ' + url)
      content = Buffer.from(packet.bodyBase64, 'base64'); headers = packet.headers
    }
    return Object.defineProperty(new Response(content, { status: 200, headers }), 'url', { value: url })
  }
  return { state, options: { fetchImpl, requestIntervalMs: 0 }, recordURL: recordURL(originalRow.guid) }
}

const twoCohortElapsed = ({ state, url, visit }) => {
  if (url === recordURL(originalRow.guid) && visit === 1) state.elapsed = 130000
  if (url === HOME && visit === 2) state.elapsed = 210000
}
for (const [source, run] of [['pearson', pearson], ['pearsonplc', pearsonplc]]) {
  test(`${source}: default total budget permits two individually bounded cohorts beyond 180 seconds`, async t => {
    const mock = scenario(t, { onRead: twoCohortElapsed }), jobs = await run(mock.options)
    assert.equal(jobs.length, 1)
    assert.equal(mock.state.calls.length, 26)
    assert.equal(jobs[0].sourceDetailComplete, true)
    assert.equal(jobs.nativeCollectionEvidence.opening.details.length, 1)
    assert.equal(jobs.nativeCollectionEvidence.closing.details.length, 1)
    assert.equal(jobs.nativeCollectionEvidence.sourceListingComplete, true)
    assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
    assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
  })
}

test('an explicit 180-second caller budget still stops the same controlled two-cohort input', async t => {
  const mock = scenario(t, { onRead: twoCohortElapsed })
  await assert.rejects(pearson({ ...mock.options, sourceTimeoutMs: 180000 }), /source deadline exceeded/)
  assert.equal(mock.state.calls.length, 14)
  assert.equal(mock.state.calls.at(-1), HOME)
})

test('a caller budget exhausted by the first response prevents every later dispatch', async t => {
  const mock = scenario(t, { onRead({ state }) { state.elapsed = 1001 } })
  await assert.rejects(pearson({ ...mock.options, sourceTimeoutMs: 1000 }), /source deadline exceeded/)
  assert.deepEqual(mock.state.calls, [HOME])
})

test('the 270-second ceiling is finite and invalid budgets never dispatch', async t => {
  const mock = scenario(t)
  for (const sourceTimeoutMs of [0, -1, 270001, Infinity, NaN, '270000']) {
    await assert.rejects(pearson({ ...mock.options, sourceTimeoutMs }), /invalid source deadline/)
  }
  assert.equal(mock.state.calls.length, 0)
  const jobs = await pearson({ ...mock.options, sourceTimeoutMs: 270000 })
  assert.equal(jobs.length, 1)
})

test('time spent reading options consumes the caller budget before any transport is created', async t => {
  const mock = scenario(t)
  const options = { requestIntervalMs: 0, sourceTimeoutMs: 5000,
    get fetchImpl() { mock.state.elapsed = 5001; return mock.options.fetchImpl } }
  await assert.rejects(pearson(options), /source deadline exceeded/)
  assert.equal(mock.state.calls.length, 0)
})

test('closing does not reset the overall deadline after the opening cohort', async t => {
  const mock = scenario(t, { onRead(context) {
    twoCohortElapsed(context)
    if (context.url === recordURL(originalRow.guid) && context.visit === 2) context.state.elapsed = 270001
  } })
  await assert.rejects(pearson(mock.options), error => {
    assert.match(error.message, /source deadline exceeded/)
    assert.equal(error.nativeCollectionEvidence.opening.details[0].model.native.guid, originalRow.guid)
    assert.equal(error.nativeCollectionEvidence.closing.details.length, 1)
    assert.equal(error.lifecycleCleanupAllowed, false)
    return true
  })
  assert.equal(mock.state.calls.length, 26)
})

test('the actual eight-page/eighty-detail path is capped at 198 dispatches across both cohorts', async t => {
  const mock = scenario(t, { count: 120, onRead({ state }) { state.elapsed += 1100 } })
  const jobs = await pearson(mock.options)
  assert.equal(mock.state.calls.length, 198)
  assert.equal(mock.state.calls.filter(url => url.startsWith('https://microsites.dejobs.org/')).length, 160)
  assert.equal(mock.state.calls.filter(url => url.includes('location=ind')).length, 16)
  assert.equal(jobs.length, 80)
  assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount, 120)
  assert.equal(jobs.nativeCollectionEvidence.holds.length, 40)
  assert(jobs.nativeCollectionEvidence.holds.every(hold => hold.reason === 'bounded native detail not read'))
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
})

test('a real tight caller deadline aborts a pending read rather than inheriting the longer default', { timeout: 3000 }, async () => {
  let calls = 0, signal
  const fetchImpl = (url, init) => {
    calls++; signal = init.signal
    return new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
  }
  await assert.rejects(pearson({ fetchImpl, requestIntervalMs: 0, sourceTimeoutMs: 40 }), /source deadline exceeded/)
  assert.equal(calls, 1); assert.equal(signal.aborted, true)
})

test('the closing transport receives only the remaining caller budget and aborts a stalled read', { timeout: 3000 }, async t => {
  const controller = new AbortController(), cleanupReason = Error('Test cleanup: the remaining-time boundary did not abort')
  let cleanupTimer, closingSignal
  const mock = scenario(t, { onRead({ state, url, visit, init }) {
    if (url === recordURL(originalRow.guid) && visit === 1) state.elapsed = 4990
    if (url === HOME && visit === 2) {
      closingSignal = init.signal
      cleanupTimer = setTimeout(() => controller.abort(cleanupReason), 200)
      return new Promise((resolve, reject) => {
        closingSignal.addEventListener('abort', () => reject(closingSignal.reason), { once: true })
      })
    }
  } })
  try {
    await assert.rejects(pearson({ ...mock.options, sourceTimeoutMs: 5000, signal: controller.signal }), /source deadline exceeded/)
    assert.equal(controller.signal.aborted, false)
    assert.equal(closingSignal.aborted, true)
    assert.equal(mock.state.calls.length, 14)
  } finally { clearTimeout(cleanupTimer); controller.abort(cleanupReason) }
})

test('caller cancellation retains its exact reason across the closing cohort boundary', async t => {
  const controller = new AbortController(), reason = Error('Explicit caller stop during closing authority')
  const mock = scenario(t, { onRead({ url, visit }) { if (url === HOME && visit === 2) controller.abort(reason) } })
  await assert.rejects(pearson({ ...mock.options, signal: controller.signal }), error => error === reason)
  assert.equal(mock.state.calls.length, 14)
})
