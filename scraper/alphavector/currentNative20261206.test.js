import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { run } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-native-20261206.json.gz', import.meta.url))))
const HOME = 'https://www.outdoors91.com/'
const TERMS = HOME + 'terms'
const PAGE = HOME + 'career'
const CSS = HOME + 'public/build/91/web/css/bundle.css?id=798'
const CLIENT = HOME + 'public/build/91/web/js/bundle-min.js?id=823'
const expectedReads = [HOME, TERMS, PAGE, CSS, CLIENT, PAGE]
const originalNetworkFetch = globalThis.fetch
test.before(() => { globalThis.fetch = async () => { throw Error('Test blocked a non-injected network request') } })
test.after(() => { globalThis.fetch = originalNetworkFetch })

function transport({ mutate = (_url, body) => body, deny, closingChange } = {}) {
  const calls = []
  const fetchImpl = async (url, options = {}) => {
    calls.push(url)
    assert.equal(options.method || 'GET', 'GET', 'Reading roles must never submit the application form')
    const packet = fixture.packets.find(p => p.url === url)
    assert.ok(packet, 'Unexpected recruitment request: ' + url)
    let body = mutate(url, packet.body)
    if (closingChange && url === PAGE && calls.filter(u => u === PAGE).length === 2) body = closingChange(body)
    const status = deny?.url === url ? deny.status : 200
    const response = new Response(body, { status, headers: { 'Content-Type': packet.headers['content-type'] || 'text/html' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
  return { calls, fetchImpl }
}

test('current employer-declared careers replace the unreachable parked domain and recover only the two country-qualified published roles', async () => {
  const io = transport(), originalFetch = globalThis.fetch
  globalThis.fetch = io.fetchImpl
  try {
    const jobs = await run({ fetchImpl: io.fetchImpl })
    assert.deepEqual(jobs.map(job => job.title), ['Customer Service Associate', 'UX/UI/Web Designer'])
    assert.deepEqual(io.calls, expectedReads)
    for (const job of jobs) {
      assert.equal(job.country, 'India')
      assert.equal(job.sourceNativeCountry, null)
      assert.equal(job.sourceCountryEvidence.inferred, true)
      assert.equal(job.sourceCountryEvidence.officeCity, 'Ahmedabad')
      assert.equal(job.sourceCountryEvidence.officeState, 'Gujarat')
      assert.equal(job.sourceCountryEvidence.postalCode, '380009')
      assert.match(job.description, /Job Qualifications:/)
      assert.equal(job.postingDate, null)
      assert.equal(job.closingDate, null)
    }
    const audit = jobs.nativeCollectionEvidence
    assert.equal(audit.nativeInventoryCount, 3)
    assert.equal(audit.rawRoleCards, 4)
    assert.deepEqual(audit.excludedHiddenRoles.map(row => row.title), ['Product Designer (Packaging)'])
    assert.equal(audit.heldRecords.length, 1)
    assert.equal(audit.heldRecords[0].title, 'Graphic Designer')
    assert.match(audit.heldRecords[0].reason, /country/i)
    assert.equal(audit.lifecycleCleanupAllowed, false)
    assert.equal(readInventoryEvidence(jobs).listingComplete, false)
    assert.equal(readInventoryEvidence(jobs).status, 'discovery-only')
  } finally { globalThis.fetch = originalFetch }
})

test('the full native title and description survive editorial wording differences', async () => {
  const jobs = await run({ fetchImpl: transport().fetchImpl })
  const job = jobs.find(row => row.title === 'UX/UI/Web Designer')
  assert.match(job.description, /As the frontend Developer/)
  assert.match(job.description, /HTML, CSS, JavaScript, and jQuery/)
  assert.match(job.description, /Have good interpersonal skills/)
  assert.equal(job.sourceUrl, PAGE)
  assert.equal(job.applyUrl, PAGE + '#jobapply')
})

test('country cannot come from an Indian brand claim when the actual office address no longer corroborates the role city', async () => {
  const io = transport({ mutate: (url, body) => url === TERMS ? body.replaceAll('Ahmedabad', 'Mumbai') : body })
  const jobs = await run({ fetchImpl: io.fetchImpl })
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.heldRecords.length, 3)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('a matching city without the employer street, state and postal address is not country proof', async () => {
  const io = transport({ mutate: (url, body) => url === TERMS ? body.replaceAll('380009', '') : body })
  const jobs = await run({ fetchImpl: io.fetchImpl })
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.heldRecords.length, 3)
})

test('missing required criteria cannot be borrowed from another role or company benefits', async () => {
  const io = transport({ mutate: (url, body) => url === PAGE ? body.replaceAll('Job Qualifications:', 'Company Benefits:') : body })
  const jobs = await run({ fetchImpl: io.fetchImpl })
  assert.equal(jobs.length, 0)
  assert.ok(jobs.nativeCollectionEvidence.heldRecords.every(row => /criteria|qualifications/i.test(row.reason)))
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

test('an unreviewed stylesheet cannot turn a hidden role into a published vacancy', async () => {
  const io = transport({ mutate: (url, body) => url === CSS ? body.replace('.hide{display:none!important}', '.hide{display:block!important}') : body })
  await assert.rejects(run({ fetchImpl: io.fetchImpl }), /stylesheet|presentation/i)
  assert.deepEqual(io.calls, expectedReads.slice(0, 4))
})

test('an unreviewed controller cannot establish a static complete inventory', async () => {
  const io = transport({ mutate: (url, body) => url === CLIENT ? body + '\nfetch("/new-job-inventory")' : body })
  await assert.rejects(run({ fetchImpl: io.fetchImpl }), /controller/i)
  assert.deepEqual(io.calls, expectedReads.slice(0, 5))
})

test('missing current employer ownership cannot be replaced by matching brand text', async () => {
  const io = transport({ mutate: (url, body) => url === TERMS ? body.replaceAll('Alphavector', 'Another Company') : body })
  await assert.rejects(run({ fetchImpl: io.fetchImpl }), /publisher|employer|ownership/i)
  assert.deepEqual(io.calls, expectedReads.slice(0, 2))
})

test('a new recruitment handoff leaves public inventory scope unqualified', async () => {
  const io = transport({ mutate: (url, body) => url === PAGE ? body.replace('</main>', '<a href="https://newboard.example/jobs">More jobs</a></main>') : body })
  await assert.rejects(run({ fetchImpl: io.fetchImpl }), /scope|handoff|navigation/i)
})

test('inert copies cannot replace the active opening inventory', async () => {
  const io = transport({ mutate: (url, body) => url === PAGE ? body.replace('id="careerMain"', 'id="careerMain" hidden') : body })
  await assert.rejects(run({ fetchImpl: io.fetchImpl }), /active|inventory|main/i)
})

test('missing cards do not establish an explicit complete zero', async () => {
  const io = transport({ mutate: (url, body) => url === PAGE ? body.replace(/<div class="jobList">[\s\S]*?<\/section>/, '<div class="jobList"></div></div></section>') : body })
  await assert.rejects(run({ fetchImpl: io.fetchImpl }), /empty|inventory|cards/i)
})

test('changed closing titles prevent stable inventory completion', async () => {
  const io = transport({ closingChange: body => body.replaceAll('Customer Service Associate', 'Customer Experience Associate') })
  await assert.rejects(run({ fetchImpl: io.fetchImpl }), /closing|changed/i)
  assert.deepEqual(io.calls, expectedReads)
})

test('a configured result limit keeps the omitted qualified role in the audit and forbids cleanup', async () => {
  const jobs = await run({ fetchImpl: transport().fetchImpl, maxJobs: 1 })
  assert.equal(jobs.length, 1)
  assert.equal(jobs.nativeCollectionEvidence.heldRecords.length, 2)
  assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row => row.reason === 'source-result-bound-reached'))
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

for (const status of [403, 429]) for (const url of [HOME, TERMS, PAGE, CSS, CLIENT]) {
  test(`${status} at ${url} stops before any later public read`, async () => {
    const io = transport({ deny: { status, url } })
    await assert.rejects(run({ fetchImpl: io.fetchImpl }), error => error.status === status && error.abortRetries === true)
    assert.deepEqual(io.calls, expectedReads.slice(0, expectedReads.indexOf(url) + 1))
  })
}
