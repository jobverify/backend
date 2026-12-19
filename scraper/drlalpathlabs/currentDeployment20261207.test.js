import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {runCurrentDrLal, readDrLalDocument, readDrLalAsset, CV_URL, CAREERS_URL, LIST_URL} from './currentNative.js'
import {createCatalogScraper, getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence, sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/native-20261207.json.gz', import.meta.url))))
const historical = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/native-20261114.json.gz', import.meta.url))))
const api = 'https://admin-api.lalpathlabs.com/api/', tokenURL = api + 'public/guest-token', listURL = api + 'jobs/posts'
const token = 'never-issued-current-fixture-token', sha = value => createHash('sha256').update(value).digest('hex')
const provider = () => getScraperCatalog().find(row => row.source === 'drlalpathlabs')
const body = url => fixture.responses.find(row => row.url === url).body
const assetRows = fixture.responses.filter(row => row.url.includes('/_next/'))
function transport(change = (_url, row) => row) {
  const requests = [], counts = new Map()
  const fetch = async (value, init = {}) => {
    const url = String(value); init.signal?.throwIfAborted()
    const original = url === tokenURL ? {url, finalUrl: url, status: 200, method: 'POST',
      headers: {'content-type': 'application/json', 'set-cookie': 'never-issued-fixture-cookie'},
      body: JSON.stringify({Status: true, StatusCode: 200, Data: {token, expiresIn: 900}})}
      : fixture.responses.find(row => row.url === url)
    assert.ok(original, 'Undeclared offline request ' + url)
    assert.equal(init.method || 'GET', original.method)
    if (url === tokenURL) {
      assert.equal(init.body, '{}'); assert.equal(new Headers(init.headers).has('x-access-token'), false)
    } else if (url.startsWith(api)) assert.equal(new Headers(init.headers).get('x-access-token'), token)
    else assert.equal(new Headers(init.headers).has('x-access-token'), false)
    const count = (counts.get(url) || 0) + 1; counts.set(url, count); requests.push(url)
    const row = await change(url, structuredClone(original), count)
    const response = new Response(row.body, {status: row.status, headers: row.headers})
    Object.defineProperty(response, 'url', {value: row.finalUrl ?? row.url})
    return response
  }
  return {fetch, requests}
}

test('Dr Lal current deployment returns five qualified India roles', async () => {
  for (const row of fixture.responses) assert.equal(sha(row.body), row.sha256)
  const recorded = transport(), jobs = await runCurrentDrLal({fetchImpl: recorded.fetch})
  assert.deepEqual(jobs.map(job => job.jobId), ['58', '57', '37', '32', '31'])
  assert.ok(jobs.every(job => job.country === 'India' && job.sourceDetailComplete && job.sourceClosingReconciled))
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.reviewedDeploymentId, '20261207')
  assert.equal(audit.observedNativeBuildId, '60gKDReZpP374Fozws3w2')
  assert.equal(audit.observedRecordCount, 41); assert.equal(audit.unknownCountryCount, 35)
  assert.equal(audit.ambiguousIndiaIdentityCount, 1); assert.equal(audit.openingClosingRecordsMatch, true)
  assert.equal(audit.originalOpeningRecords.length, 41); assert.deepEqual(audit.originalClosingRecords, audit.originalOpeningRecords)
  for (const job of jobs) {
    const row = audit.originalOpeningRecords.find(row => String(row.Id) === job.jobId)
    assert.deepEqual(job.sourceNativeJobRecord, row)
    assert.deepEqual(job.sourceNativeCriteria, {JobDetails: row.JobDetails, JobPurpose: row.JobPurpose,
      Responsibility: row.Responsibility, JobDisclosed: row.JobDisclosed})
    assert.equal(job.postingDate, null); assert.equal(job.sourceExactBrandRoleScopeVerified, false)
  }
  assert.match(jobs.find(job => job.jobId === '32').sourceDescription, /Himachal Pradesh Para Medical Council Registration is mandatory/)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null); assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(JSON.stringify(jobs).includes(token), false)
  assert.equal(JSON.stringify(audit).includes('never-issued-fixture-cookie'), false)
})

test('Dr Lal registered current deployment retains complete native evidence and coverage holds', async t => {
  const recorded = transport(); t.mock.method(globalThis, 'fetch', recorded.fetch)
  const jobs = await createCatalogScraper(provider()).run()
  assert.deepEqual(jobs.map(job => job.jobId), ['58', '57', '37', '32', '31'])
  assert.equal(jobs.nativeCollectionEvidence.reviewedDeploymentId, '20261207')
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(provider().authoritativeCurrentPublication, true)
  assert.equal(provider().sourceScopeComplete, false)
  assert.equal(provider().lifecycleCleanupAllowed, false)
  assert.equal(provider().verifiedJobCount, null)
})

for (const row of assetRows) test('Dr Lal current deployment pins the complete program ' + new URL(row.url).pathname, () => {
  assert.doesNotThrow(() => readDrLalAsset(row.url, row.body))
  assert.throws(() => readDrLalAsset(row.url, row.body + '\n/* unreviewed change */'), /program bytes.*review/)
})

for (const url of [CV_URL, CAREERS_URL, LIST_URL, CAREERS_URL + '/job-opening/phlebotomist']) {
  test('Dr Lal current document binds complete page data and program declarations at ' + url, () => {
    const original = body(url)
    assert.ok(readDrLalDocument(original, url).some(value => value.endsWith('/_app-6b7292494f43f96b.js')))
    assert.throws(() => readDrLalDocument(original.replaceAll('60gKDReZpP374Fozws3w2', 'unreviewed-build'), url), /deployment.*review/)
    assert.throws(() => readDrLalDocument(original.replaceAll('60gKDReZpP374Fozws3w2', 'E9KQC0EiB74sBCg9QwRS8'), url), /deployment.*review/)
    assert.throws(() => readDrLalDocument(original.replace('</head>', '<script>window.additionalCriteria=true</script></head>'), url), /deployment.*review/)
  })
}

test('Dr Lal rejects a different reviewed deployment after the opening corporate page', async () => {
  const recorded = transport((url, row) => {
    if (url === CAREERS_URL) row.body = historical.responses.find(packet => packet.url === url).body
    return row
  })
  await assert.rejects(runCurrentDrLal({fetchImpl: recorded.fetch}), /mixed.*deployment|deployment.*changed/i)
  assert.equal(recorded.requests.includes(tokenURL), false)
})

test('Dr Lal withholds a run whose closing corporate document switches to the historical deployment', async () => {
  const recorded = transport((url, row, count) => {
    if (url === LIST_URL && count === 2) row.body = historical.responses.find(packet => packet.url === url).body
    return row
  })
  await assert.rejects(runCurrentDrLal({fetchImpl: recorded.fetch}), /mixed.*deployment|deployment.*changed/i)
})

test('Dr Lal current deployment accepts complete consistently updated criteria and holds closing-only criteria drift', async () => {
  const recorded = transport((url, row, count) => {
    if (url === listURL || url.startsWith(api + 'jobs/details/')) {
      const value = JSON.parse(row.body), rows = Array.isArray(value.Data) ? value.Data : [value.Data]
      for (const model of rows) {
        if (model.Id === 58) model.JobDisclosed += '<p>Additional authored eligibility condition retained completely.</p>'
        if (model.Id === 57 && url === listURL && count === 2) model.JobPurpose += '<p>Changed at closing.</p>'
      }
      row.body = JSON.stringify(value)
    }
    return row
  })
  const jobs = await runCurrentDrLal({fetchImpl: recorded.fetch})
  assert.deepEqual(jobs.map(job => job.jobId), ['58', '37', '32', '31'])
  assert.match(jobs.find(job => job.jobId === '58').sourceDescription, /Additional authored eligibility condition retained completely/)
  assert.equal(jobs.nativeCollectionEvidence.openingClosingRecordsMatch, false)
  assert.equal(jobs.nativeCollectionEvidence.holds.find(row => row.nativeId === '57').reason,
    'native-record-missing-inactive-ambiguous-or-changed-at-closing')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
})
