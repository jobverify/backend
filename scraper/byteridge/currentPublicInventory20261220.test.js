import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { run } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { CAREER_PAGE_URL, FRAME_URL, PROXY_URL } from './nativeContract.js'

const fixture = JSON.parse(readFileSync(new URL('./test-data/current-public-inventory-20261220.json', import.meta.url)))
const replay = (change = body => body, statusFor = () => 200) => {
  const calls = [], counts = new Map()
  return { calls, fetchImpl: async (url, init) => {
    const packet = fixture.packets.find(row => row.url === url && row.method === init.method)
    assert.ok(packet, 'Only declared captured public reads are allowed: ' + url)
    assert.equal(init.redirect, 'manual')
    calls.push({ url, method: init.method })
    const count = (counts.get(url) || 0) + 1
    counts.set(url, count)
    if (url === PROXY_URL) assert.equal(init.body, '{}')
    return Object.defineProperty(new Response(change(packet.body, url, count), { status: statusFor(url, count), headers: packet.headers }), 'url', { value: packet.responseURL })
  } }
}
const data = JSON.parse(fixture.packets.find(row => row.url === PROXY_URL).body)
const first = data.Result[0], firstURL = first.ApplyUrl
const changePosting = (html, change) => html.replace(/(<script\b[^>]*type=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi,
  (all, start, body, end) => { const value = JSON.parse(body); if (value['@type'] !== 'JobPosting') return all; change(value); return start + JSON.stringify(value) + end })
const options = io => ({ fetchImpl: io.fetchImpl, requestIntervalMs: 0, now: fixture.capturedAt })

test('current Byteridge five-role public feed and native criteria survive cosmetic deployment changes', async () => {
  const io = replay()
  const jobs = await run({ fetchImpl: io.fetchImpl, requestIntervalMs: 0, now: fixture.capturedAt })
  assert.equal(jobs.length, 5)
  assert.ok(jobs.every(job => job.country === 'India' && job.sourceDetailComplete === true))
  assert.ok(jobs.every(job => job.lifecycleCleanupAllowed === false && job.sourceScopeComplete === false))
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 5)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeInventoryEvidence.companyWideTotal, null)
  assert.equal(jobs.nativeInventoryEvidence.browserRenderingVerified, false)
  assert.equal(io.calls.length, 19)
  assert.equal(io.calls.some(call => call.url.includes('/api/token/') || call.url.includes('azurewebsites.net')), false)
  for (const job of jobs) {
    const original = data.Result.find(row => row.JobId === job.id)
    assert.equal(job.nativeDescriptionSections.JobDescriptionV2, original.JobDescriptionV2)
    assert.equal(job.nativeSourceRecord.nativePublicRoleHTML, fixture.packets.find(row => row.url === original.ApplyUrl).body)
    assert.equal(Object.hasOwn(job.nativeSourceRecord.corporateFeedRecord, 'IsPublic'), false)
    assert.equal(Object.hasOwn(job.nativeSourceRecord.corporateFeedRecord, 'JobStatus'), false)
    assert.equal(job.nativePublicationDate, original.PublishedDate)
  }
})

test('registered default uses current public evidence and clears obsolete complete-company counts', async () => {
  const provider = getScraperCatalog().find(row => row.source === 'byteridge')
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  const io = replay(), jobs = await createCatalogScraper(provider).run(options(io))
  assert.equal(jobs.length, 5)
  assert.equal(jobs[0].companyCareerPage, CAREER_PAGE_URL)
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

for (const [name, change] of [
  ['foreign employer', value => { value.hiringOrganization.name = 'Different Employer' }],
  ['unknown country', value => { value.jobLocation.address.addressCountry = 'Unspecified' }],
  ['truncated full criteria', value => { value.description = 'Preview only' }],
  ['contradictory publication', value => { value.datePosted = '2026-12-20' }],
  ['unqualified applicant geography', value => { value.applicantLocationRequirements = { name: 'United States' } }],
]) test('current native ' + name + ' holds one role and retains healthy siblings', async () => {
  const io = replay((body, url) => url === firstURL ? changePosting(body, change) : body)
  const jobs = await run(options(io))
  assert.equal(jobs.length, 4)
  assert.equal(jobs.some(job => job.id === first.JobId), false)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.ok(jobs.nativeInventoryEvidence.heldNativeRecords.some(row => row.jobId === first.JobId && row.nativePublicRoleHTML))
})

test('a visible contradictory country cannot borrow the structured India address', async () => {
  const io = replay((body, url) => url === firstURL ? body.replace('</body>', '<div itemprop="addressCountry">United States</div></body>') : body)
  const jobs = await run(options(io))
  assert.equal(jobs.length, 4)
  assert.ok(jobs.nativeInventoryEvidence.heldNativeRecords.some(row => /visible\/native country disagrees/.test(row.reason)))
})

test('native criteria changing only during closing remains held', async () => {
  const io = replay((body, url, count) => url === firstURL && count === 2 ? changePosting(body, value => { value.description += ' Changed eligibility.' }) : body)
  const jobs = await run(options(io))
  assert.equal(jobs.length, 4)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

test('the final feed census catches late criteria changes after native details', async () => {
  const io = replay((body, url, count) => {
    if (url !== PROXY_URL || count !== 3) return body
    const value = JSON.parse(body); value.Result[0].JobDescriptionV2 += '<p>New qualification</p>'
    return JSON.stringify(value)
  })
  const jobs = await run(options(io))
  assert.equal(jobs.length, 4)
  assert.ok(jobs.nativeInventoryEvidence.heldNativeRecords.some(row => row.reason === 'native-role-criteria-changed-during-closing'))
})

test('unknown continuation metadata retains usable roles without asserting full inventory', async () => {
  const io = replay((body, url) => url === PROXY_URL ? JSON.stringify({ ...JSON.parse(body), nextCursor: 'unread' }) : body)
  const jobs = await run(options(io))
  assert.equal(jobs.length, 5)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('a hidden corporate handoff is rejected before the recruitment target', async () => {
  const io = replay((body, url) => url === CAREER_PAGE_URL ? body.replace('src="' + FRAME_URL + '"', 'hidden src="' + FRAME_URL + '"') : body)
  await assert.rejects(run(options(io)), /missing visible official careers iframe/)
  assert.equal(io.calls.length, 1)
})

test('public access denial stops immediately without retry or alternate endpoint', async () => {
  const io = replay(body => body, url => url === firstURL ? 403 : 200)
  await assert.rejects(run(options(io)), error => error.status === 403 && error.abortRetries === true && error.nativeReadFailure.bodyRead === false)
  assert.equal(io.calls.length, 5)
})

test('rejected public headers stop before body acquisition even when disposal stalls', async () => {
  for (const headers of [
    { status: 403, url: CAREER_PAGE_URL, contentType: 'text/html', error: /public HTTP 403/ },
    { status: 302, url: CAREER_PAGE_URL, contentType: 'text/html', error: /public HTTP 302/ },
    { status: 200, url: CAREER_PAGE_URL + '?redirected=true', contentType: 'text/html', error: /response redirect changed/ },
    { status: 200, url: CAREER_PAGE_URL, contentType: 'application/json', error: /response MIME changed/ },
  ]) {
    let requests = 0, readers = 0, cancels = 0
    await assert.rejects(run({ requestIntervalMs: 0, timeoutMs: 100, fetchImpl: async () => {
      requests++
      return { status: headers.status, url: headers.url, headers: new Headers({ 'content-type': headers.contentType }),
        body: { getReader() { readers++; throw Error('Rejected body must remain unread') }, cancel() { cancels++; return new Promise(() => {}) } } }
    } }), headers.error)
    assert.equal(requests, 1)
    assert.equal(readers, 0)
    assert.equal(cancels, 1)
  }
})

test('completed body cancellation cannot consume the source deadline or suppress the next denial', async () => {
  const body = new TextEncoder().encode(fixture.packets.find(row => row.url === CAREER_PAGE_URL).body)
  let requests = 0, reads = 0, cancels = 0, releases = 0
  await assert.rejects(run({ requestIntervalMs: 0, timeoutMs: 100, fetchImpl: async url => {
    requests++
    if (requests === 2) return { status: 403, url, headers: new Headers({ 'content-type': 'text/html' }), body: { cancel: () => Promise.reject(Error('Already disposed')) } }
    return { status: 200, url, headers: new Headers({ 'content-type': 'text/html' }), body: { getReader: () => ({
      read: async () => ++reads === 1 ? { done: false, value: body } : { done: true },
      cancel() { cancels++; return new Promise(() => {}) }, releaseLock() { releases++ },
    }) } }
  } }), error => error.status === 403 && error.failureKind === 'blocked_or_access_denied')
  assert.equal(requests, 2)
  assert.equal(cancels, 1)
  assert.equal(releases, 1)
})

test('physical public request starts remain at least 1100 ms apart', async () => {
  const starts = []
  await assert.rejects(run({ timeoutMs: 4000, fetchImpl: async url => {
    starts.push(performance.now())
    return { status: starts.length === 1 ? 200 : 403, url, contentType: 'text/html',
      body: fixture.packets.find(row => row.url === CAREER_PAGE_URL).body }
  } }), /public HTTP 403/)
  assert.equal(starts.length, 2)
  assert.ok(starts[1] - starts[0] >= 1100, 'physical interval was ' + (starts[1] - starts[0]))
})

test('request pacing waits again after an early timer wakeup', async t => {
  const clock = [0, 0, 1099, 1099, 1101, 1101]
  let clockReads = 0, requests = 0
  t.mock.method(performance, 'now', () => clock[Math.min(clockReads++, clock.length - 1)])
  await assert.rejects(run({ timeoutMs: 3000, fetchImpl: async url => {
    requests++
    return { status: requests === 1 ? 200 : 403, url, contentType: 'text/html',
      body: fixture.packets.find(row => row.url === CAREER_PAGE_URL).body }
  } }), /public HTTP 403/)
  assert.equal(requests, 2)
  assert.equal(clockReads, 6)
})

test('caller cap follows full reconciliation and cannot claim complete extraction', async () => {
  const io = replay(), jobs = await run({ ...options(io), maxJobs: 1 })
  assert.equal(jobs.length, 1)
  assert.equal(io.calls.length, 19)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})
