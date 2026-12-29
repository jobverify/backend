import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { run as pearson } from './script.js'
import { run as pearsonplc } from '../pearsonplc.workday/script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { listingPage, listingRow } from './currentModel20261220.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-native-20261220.json.gz', import.meta.url)))).packets
const body = label => Buffer.from(fixture[label].bodyBase64, 'base64').toString('utf8')
const initial = JSON.parse(body('declared-initial-listing'))
const india = JSON.parse(body('declared-india-listing'))
const continuationPacket = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-continuation-20261220.json.gz', import.meta.url))))
const continuation = JSON.parse(Buffer.from(continuationPacket.bodyBase64, 'base64'))
const originalRow = india.jobs[0], originalRecord = JSON.parse(body('declared-native-record'))
const clone = value => structuredClone(value)
const recordURL = guid => `https://microsites.dejobs.org/pearson-jobs/data/${guid}.json`
const indiaURL = offset => `https://pearson.jobs/api/v1/solr/search?page=1&${offset ? `offset=${offset}&` : ''}location=ind&num_items=15`
const response = (url, content, status, headers) => {
  const value = new Response(content, { status, headers })
  Object.defineProperty(value, 'url', { value: url })
  return value
}

// Multi-row cases are explicitly synthetic copies of the complete saved role;
// identifiers/requisitions change together, while its real criteria are retained.
function scenario({ count = 1, changeRow, changeRecord, changePage, changePacket, failURL } = {}) {
  const rows = [], records = new Map(), calls = [], requests = [], visits = new Map()
  for (let index = 0; index < count; index++) {
    const row = clone(originalRow), record = clone(originalRecord)
    const guid = index === 0 ? row.guid : row.guid.slice(0, 24) + index.toString(16).toUpperCase().padStart(8, '0')
    const requisition = String(Number(row.reqid) + index)
    for (const value of [row, record]) {
      value.guid = guid; value.id = `seo.joblisting.${guid}`; value.reqid = requisition
      for (const key of ['description', 'html_description', 'text']) if (typeof value[key] === 'string') value[key] = value[key].replaceAll(originalRow.reqid, requisition)
    }
    record.link = `https://de.jobsyn.org/${guid.toLowerCase()}10`
    changeRow?.(row, index); changeRecord?.(record, index)
    rows.push(row); records.set(guid, record)
  }
  const global = clone(initial)
  global.filters.country.find(value => value.display === 'India').value = count
  const fetchImpl = async (input, init = {}) => {
    const url = String(input)
    calls.push(url)
    requests.push({ url, method: init.method, redirect: init.redirect, credentials: init.credentials })
    visits.set(url, (visits.get(url) ?? 0) + 1)
    assert.equal(init.method, 'GET')
    // The original generic HTML reader uses follow. Admit that harmless mock
    // envelope so the RED reaches the real unsupported careers contract.
    assert.ok(['manual', 'follow', 'error'].includes(init.redirect))
    assert.equal(init.credentials, 'omit')
    assert.ok(!init.body)
    if (url === failURL) throw TypeError('fetch failed')
    let content, headers
    if (url === 'https://pearson.jobs/jobs-map/') {
      // Synthetic legacy boundary matching the archived HTTP 404 diagnosis;
      // this is not represented as a newly captured response.
      return response(url, 'Legacy jobs-map route unavailable', 404, { 'content-type': 'text/html' })
    } else if (url === fixture['declared-initial-listing'].url) {
      assert.equal(init.headers['X-Origin'], 'pearson.jobs')
      content = JSON.stringify(global); headers = fixture['declared-initial-listing'].headers
    } else if (url.startsWith('https://pearson.jobs/api/v1/solr/search?')) {
      const parsed = new URL(url), offset = Number(parsed.searchParams.get('offset') ?? 0)
      assert.equal(url, indiaURL(offset))
      assert.equal(init.headers['X-Origin'], 'pearson.jobs')
      const page = clone(india)
      page.jobs = rows.slice(offset, offset + 15)
      page.pagination = { has_more_pages: offset + page.jobs.length < count, offset: offset ? String(offset) : 0, page: offset / 15 + 1, page_size: 15, total: count, total_pages: Math.max(1, Math.ceil(count / 15)) }
      const countryFacet = page.filters.country.find(value => value.display === 'India')
      if (countryFacet) countryFacet.value = count
      changePage?.(page, offset, visits.get(url))
      content = JSON.stringify(page); headers = fixture['declared-india-listing'].headers
    } else if (url.startsWith('https://microsites.dejobs.org/pearson-jobs/data/')) {
      const guid = /\/([A-F0-9]{32})\.json$/.exec(url)?.[1]
      assert.ok(records.has(guid), `Undeclared native record ${url}`)
      const record = clone(records.get(guid))
      changePacket?.(record, { url, visit: visits.get(url), kind: 'record' })
      content = JSON.stringify(record); headers = fixture['declared-native-record'].headers
    } else {
      const packet = Object.values(fixture).find(value => value.url === url)
      assert.ok(packet, `Unexpected public read ${url}`)
      content = Buffer.from(packet.bodyBase64, 'base64').toString('utf8'); headers = packet.headers
      const changed = changePacket?.(content, { url, visit: visits.get(url), kind: 'text' })
      if (typeof changed === 'string') content = changed
    }
    return response(url, content, 200, headers)
  }
  return { rows, records, calls, requests, options: { fetchImpl, requestIntervalMs: 0, sourceTimeoutMs: 5000, maxPages: 8, maxDetails: 80 } }
}

for (const [source, run] of [['pearson', pearson], ['pearsonplc', pearsonplc]]) {
  test(`${source}: current registered module retains native HTML, asset links, context and raw fields`, { timeout: 12000 }, async () => {
    const mock = scenario(), jobs = await run(mock.options)
    assert.equal(jobs.length, 1, JSON.stringify(jobs.nativeCollectionEvidence?.holds.map(hold => hold.reason)))
    const job = jobs[0]
    assert.equal(job.source, source)
    assert.equal(job.sourceDetailComplete, true)
    assert.equal(job.sourceListingComplete, true)
    assert.equal(job.sourceScopeComplete, false)
    assert.equal(job.lifecycleCleanupAllowed, false)
    assert.equal(job.nativeSourceRecord.is_posted, false)
    assert.equal(job.nativeSourceRecord.html_description, originalRecord.html_description)
    assert.deepEqual(job.nativeSourceRecord.assets, originalRecord.assets)
    assert.match(job.jobDescriptionHtml, /href="https:\/\/plc\.pearson\.com"/)
    assert.match(job.jobDescriptionHtml, /href="mailto:TalentExperienceGlobalTeam@grp\.pearson\.com"/)
    assert.match(job.jobDescription, /Required qualifications/)
    assert.match(job.jobDescription, /6\+ years/)
    assert.match(job.jobDescription, /Shift & Work Location/)
    assert.match(job.jobDescription, /personal email address that only you can access/)
    assert.equal(job.country, 'India')
    assert.equal(job.nativeSourceRecord.apply_info, '')
    const audit = jobs.nativeCollectionEvidence
    assert.equal(audit.observedVacancyCount, 1)
    assert.equal(audit.companyIndiaTotal, null)
    assert.equal(audit.companyGlobalTotal, null)
    assert.equal(audit.holds.length, 0)
    assert.equal(readInventoryEvidence(jobs).listingComplete, true)
    assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
    assert.equal(mock.calls.filter(url => url === recordURL(originalRow.guid)).length, 2)
    assert.ok(!mock.calls.some(url => /jobs-map|apply|oraclecloud/.test(url)))
    assert.ok(mock.requests.every(request => request.redirect === 'manual' && request.credentials === 'omit'))
  })
}

test('current native More uses page 1 with offset 15 and reconciles both complete passes', { timeout: 12000 }, async () => {
  const mock = scenario({ count: 16 }), jobs = await pearson(mock.options)
  assert.equal(jobs.length, 16)
  assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount, 16)
  assert.equal(jobs.nativeCollectionEvidence.sourceListingComplete, true)
  assert.equal(mock.calls.filter(url => url === indiaURL(15)).length, 2)
  assert.ok(!mock.calls.some(url => /[?&]page=2\b/.test(url)))
})

test('genuine continuation retains string offset and logical response page without changing its native fields', () => {
  const before = clone(continuation)
  assert.equal(continuationPacket.url, indiaURL(15))
  assert.equal(continuation.pagination.offset, '15')
  assert.equal(continuation.pagination.page, 2)
  assert.equal(listingPage(continuation, 15, 62, { buids: [53296, 43695] }), continuation.jobs)
  assert.deepEqual(continuation, before)
  const numeric = clone(continuation)
  numeric.pagination.offset = 15
  assert.equal(listingPage(numeric, 15, 62, { buids: [53296, 43695] }), numeric.jobs)
})

test('continuation rejects coerced offsets, wrong logical pages and count drift', () => {
  for (const offset of ['015', '15.0', ' 15', '15 ', '1.5e1', '', null, false, 0, 30]) {
    const page = clone(continuation)
    page.pagination.offset = offset
    assert.throws(() => listingPage(page, 15, 62, { buids: [53296, 43695] }), /native continuation metadata changed/)
  }
  for (const pageNumber of [1, 3, '2', 2.5]) {
    const page = clone(continuation)
    page.pagination.page = pageNumber
    assert.throws(() => listingPage(page, 15, 62, { buids: [53296, 43695] }), /native continuation metadata changed/)
  }
  const changedCount = clone(continuation)
  changedCount.pagination.total = 61
  assert.throws(() => listingPage(changedCount, 15, 62, { buids: [53296, 43695] }), /native India scope\/count differs/)
})

test('all 15 genuine India rows retain current city-only and empty-state location facets', () => {
  for (const row of india.jobs) assert.equal(listingRow(row, { buids: [53296, 43695] }), row)
  assert.ok(india.jobs.some(row => !Object.hasOwn(row, 'city_exact') && row.location_exact === 'Virtual, IND'))
})

test('additional listing or native location context is held while the healthy sibling remains', { timeout: 12000 }, async () => {
  const mock = scenario({ count: 3,
    changeRow(row, index) { if (index === 1) row.all_locations.push('Singapore') },
    changeRecord(record, index) { if (index === 2) record.all_locations.push('Remote - multiple countries') },
  }), jobs = await pearson(mock.options)
  assert.equal(jobs.length, 1)
  assert.equal(jobs.nativeCollectionEvidence.holds.length, 2)
  assert.ok(jobs.nativeCollectionEvidence.holds.every(hold => /ambiguous native location context/.test(hold.reason)))
  assert.equal(jobs.nativeCollectionEvidence.holds[0].nativeListingRecord.all_locations.at(-1), 'Singapore')
  assert.equal(jobs.nativeCollectionEvidence.holds[1].opening.nativeRecord.all_locations.at(-1), 'Remote - multiple countries')
})

test('bounded partial pages preserve healthy read roles and never claim the 16-row scope complete', { timeout: 12000 }, async () => {
  const mock = scenario({ count: 16 }), jobs = await pearson({ ...mock.options, maxPages: 1, maxDetails: 1 })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs[0].sourceListingComplete, false)
  assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount, 15)
  assert.equal(jobs.nativeCollectionEvidence.advertisedIndiaTotal, 16)
  assert.equal(jobs.nativeCollectionEvidence.holds.length, 14)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('new native or other requirement context is held per record while the healthy sibling remains', { timeout: 12000 }, async () => {
  const mock = scenario({ count: 3, changeRecord(record, index) {
    if (index === 1) record.mandatoryLicense = 'A current specialist license is required'
    if (index === 2) record.other = JSON.stringify({ ...JSON.parse(record.other), 'Mandatory certificate': 'Required' })
  } }), jobs = await pearson(mock.options)
  assert.equal(jobs.length, 1)
  assert.equal(jobs.nativeCollectionEvidence.holds.length, 2)
  assert.match(JSON.stringify(jobs.nativeCollectionEvidence), /current specialist license|Mandatory certificate/)
})

test('native country conflict, identity drift and explicit expiry become individual holds', { timeout: 12000 }, async () => {
  const mock = scenario({ count: 4, changeRecord(record, index) {
    if (index === 1) record.country_short = 'USA'
    if (index === 2) record.reqid = 'unrelated'
    if (index === 3) record.deleted_at = '2026-12-19T00:00:00Z'
  } }), jobs = await pearson(mock.options)
  assert.equal(jobs.length, 1)
  assert.equal(jobs.nativeCollectionEvidence.holds.length, 3)
  assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount, 4)
  assert.equal(jobs[0].nativeSourceRecord.is_posted, false)
})

test('criteria attachments and nonempty unhandled application context are held without dropping healthy siblings', { timeout: 12000 }, async () => {
  const mock = scenario({ count: 3, changeRecord(record, index) {
    if (index === 1) record.html_description += '<p>Mandatory requirements: <a href="https://pearson.jobs/requirements.pdf">Read the required certification</a></p>'
    if (index === 2) record.apply_info = 'A separate applicant requirement is mandatory'
  } }), jobs = await pearson(mock.options)
  assert.equal(jobs.length, 1)
  assert.equal(jobs.nativeCollectionEvidence.holds.length, 2)
})

test('changed closing criteria prevent that role from being returned as complete', { timeout: 12000 }, async () => {
  const mock = scenario({ changePacket(value, context) {
    if (context.kind === 'record' && context.visit === 2) value.html_description += '<p>A new required professional license is mandatory.</p>'
  } }), jobs = await pearson(mock.options)
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.holds.length, 1)
  assert.match(JSON.stringify(jobs.nativeCollectionEvidence), /new required professional license/)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('duplicate native continuation identities do not certify a complete inventory', { timeout: 12000 }, async () => {
  const mock = scenario({ count: 16, changePage(page, offset) { if (offset === 15) page.jobs = [clone(originalRow)] } })
  await assert.rejects(pearson(mock.options), /duplicate|identity|reconcil/i)
})

test('a changed current request branch stops before any search or alternate POST', { timeout: 12000 }, async () => {
  const mock = scenario({ changePacket(value, context) {
    if (context.url === fixture['declared-request-branch'].url) return value.replace('function ge(){return!1}', 'function ge(){return!0}')
  } })
  await assert.rejects(pearson(mock.options), /integrity|branch|contract/i)
  assert.ok(!mock.calls.some(url => url.includes('/api/')))
})

test('a current official Careers identity change prevents external native discovery', { timeout: 12000 }, async () => {
  const mock = scenario({ changePacket(value, context) {
    if (context.url === fixture['configured-homepage'].url) return value.replaceAll('https://pearson.jobs/', 'https://unrelated.example/')
  } })
  await assert.rejects(pearson(mock.options), /official|identity|career|contract/i)
  assert.ok(!mock.calls.some(url => new URL(url).hostname === 'pearson.jobs'))
})

test('a physical native failure stops without retry, alternate route or empty success', { timeout: 12000 }, async () => {
  const mock = scenario({ failURL: recordURL(originalRow.guid) })
  await assert.rejects(pearson(mock.options), /fetch failed|public read|native/i)
  assert.equal(mock.calls.filter(url => url === recordURL(originalRow.guid)).length, 1)
  assert.equal(mock.calls.at(-1), recordURL(originalRow.guid))
})
