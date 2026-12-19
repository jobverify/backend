import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { run, JOBS_API_URL } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/own-workplace-20261207.json.gz', import.meta.url))))
const fieldURL = 'https://ammachilabs.org/job/field-investigator/'
const editSchema = (body, change) => body.replace(/(<script[^>]*type=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/,
  (_all, start, json, end) => { const schema = JSON.parse(json); change(schema); return start + JSON.stringify(schema) + end })
function replay(edit = (_url, body) => body) {
  const counts = new Map()
  return { fetchImpl: async (url, init) => {
    const index = counts.get(url) || 0; counts.set(url, index + 1)
    const packet = fixture.responses.filter(row => row.requestedUrl === url)[index]
    assert.ok(packet, 'Only the actual independently captured opening and closing public originals: ' + url)
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual')
    return { status: packet.status, url: packet.url, headers: new Headers(packet.headers), text: async () => edit(url, Buffer.from(packet.bodyBase64, 'base64').toString(), index) }
  } }
}

test('Ammachi resolves exactly three actual role-owned workplaces while preserving nineteen target country holds', async () => {
  let audit
  const jobs = await run({ ...replay(), onAudit: value => { audit = value } })
  assert.equal(jobs.length, 22)
  assert.deepEqual(jobs.filter(job => job.country === 'India').map(job => job.jobId), ['58601', '32465', '27488'])
  assert.equal(jobs.filter(job => job.country === null).length, 19)
  assert.equal(audit.unknownCountryRecords, 20)
  assert.equal(audit.scopeGapRecords.length, 1)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.ok(jobs.every(job => job.lifecycleCleanupAllowed === false && job.sourceListingComplete === false))
})

test('role-owned country evidence preserves blank native fields and the full original criteria', async () => {
  const jobs = await run(replay())
  const field = jobs.find(job => job.jobId === '58601'), district = jobs.find(job => job.jobId === '32465'), campus = jobs.find(job => job.jobId === '27488')
  assert.equal(field.country, 'India'); assert.equal(field.location, 'Wayanad district, Kerala')
  assert.equal(field.nativeLocationEvidence.positionJobLocation, '')
  assert.equal(field.nativeLocationEvidence.positionJobLocationComponents.addressCountry, '')
  assert.equal(field.sourceCountryEvidence.kind, 'own-role-workplace-with-primary-geography')
  assert.deepEqual(field.sourceCountryEvidence.geographySources, ['https://wayanad.gov.in/en/'])
  assert.equal(district.location, 'Ramanathapuram District')
  assert.match(district.jobDescription, /Must be willing to work locally within Ramanathapuram District/)
  assert.equal(campus.location, 'Ammachilabs, Amritapuri'); assert.equal(campus.city, null)
  assert.equal(campus.nativeLocationEvidence.apiCountry, null)
  assert.ok(jobs.every(job => job.sourceDetailComplete && job.jobDescription))
})

test('generic travel, audience geography and employer contact addresses remain insufficient', async () => {
  const jobs = await run(replay())
  for (const id of ['38806', '37593', '29746', '29695']) assert.equal(jobs.find(job => job.jobId === id).country, null, id)
  assert.equal(jobs.find(job => job.jobId === '39074').country, null)
})

test('removing the title workplace prevents a generic across-Kerala fieldwork sentence from establishing country', async () => {
  const jobs = await run(replay((url, body) => {
    if (url === JOBS_API_URL || url === fieldURL) return body.replaceAll('Field Investigator in Wayanad district, Kerala', 'Field Investigator')
    return body
  }))
  assert.equal(jobs.find(job => job.jobId === '58601').country, null)
})

test('removing the mandatory local-work criterion prevents a project market name from establishing country', async () => {
  const jobs = await run(replay((_url, body) => body.replaceAll('Must be willing to work locally within Ramanathapuram District.', 'Experience with the project is preferred.')))
  assert.equal(jobs.find(job => job.jobId === '32465').country, null)
})

test('an unresolved extra native workplace keeps its raw evidence and blocks inference', async () => {
  const jobs = await run(replay((url, body) => url === fieldURL ? editSchema(body, schema => {
    schema.jobLocation = [{ '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Toronto' } }]
  }) : body))
  const job = jobs.find(job => job.jobId === '58601')
  assert.equal(job.country, null)
  assert.equal(job.nativeLocationEvidence.detailWorkplaceAlternatives[0].rawAddress.addressLocality, 'Toronto')
})

test('an explicit foreign country cannot be overwritten by an India workplace inference', async () => {
  await assert.rejects(run(replay((url, body) => url === fieldURL ? editSchema(body, schema => {
    schema.jobLocation = { '@type': 'Place', address: { '@type': 'PostalAddress', addressCountry: 'CA' } }
  }) : body)), /country.*conflict|conflicting.*country/i)
})

test('an unbounded native remote flag does not become a geographically qualified onsite role', async () => {
  const jobs = await run(replay((url, body) => url === JOBS_API_URL ? JSON.stringify(JSON.parse(body).map(row => row.id === 58601
    ? { ...row, position_job_location_remote: 'yes' } : row)) : body))
  assert.equal(jobs.find(job => job.jobId === '58601').country, null)
})

test('a conflicting unqualified visible workplace prevents title-based country inference', async () => {
  const jobs = await run(replay((url, body) => {
    if (url !== fieldURL) return body
    const doc = readNativeDocument(body, { sourceRanges: true })
    const row = doc.nodes(node => doc.hasClass(node, 'position_job_location'))[0]
    const input = doc.nodes(node => doc.hasClass(node, 'jobs-row-input'), row)[0]
    assert.ok(input && Number.isInteger(input.sourceOpenEnd) && Number.isInteger(input.sourceCloseStart))
    return body.slice(0, input.sourceOpenEnd) + 'Dubai' + body.slice(input.sourceCloseStart)
  }))
  assert.equal(jobs.find(job => job.jobId === '58601').country, null)
})

test('a conflicting unqualified API workplace prevents title-based country inference', async () => {
  const jobs = await run(replay((url, body) => url === JOBS_API_URL ? JSON.stringify(JSON.parse(body).map(row => row.id === 58601
    ? { ...row, position_job_location: 'Dubai' } : row)) : body))
  assert.equal(jobs.find(job => job.jobId === '58601').country, null)
})

test('closing local-work criteria must still match before any newly qualified country is returned', async () => {
  await assert.rejects(run(replay((url, body, index) => index === 1 && url.includes('/job/')
    ? body.replaceAll('Must be willing to work locally within Ramanathapuram District.', 'Different closing requirement.') : body)), /closing/)
})
