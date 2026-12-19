import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { createPersistentScraper, classifyPersistentCountry, extractSearchResults, extractJobDetail } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./nativeEvidence/current-public-renderer-20261206.json.gz', import.meta.url))))
const SEARCH = 'https://public.zwayam.com/jobs/search', DETAIL = 'https://public.zwayam.com/jobs-service/v1/jobs/careersite'
const text = row => {
  const bytes = Buffer.from(row.bodyBase64, 'base64')
  assert.equal(createHash('sha256').update(bytes).digest('hex'), row.sha256)
  return bytes.toString()
}
const parse = row => JSON.parse(text(row))
const original = id => {
  const page = parse(fixture.responses.find(row => row.requestedURL === SEARCH && parse(row).data.data.some(item => item._source.id === id)))
  const row = page.data.data.find(item => item._source.id === id)._source
  const detail = parse(fixture.responses.find(row => row.requestedURL === DETAIL && row.requestBody.jobId === id))
  return { page, row, detail }
}
async function replay(id, mutate = () => {}, clientMutate = value => value) {
  const { page, row, detail } = original(id), requests = []
  mutate(row, detail)
  const read = async (url, options = {}) => {
    requests.push(url)
    if (url.includes('/getReqFieldsForCareersSite/')) throw Error('test: required own requisition remains unobserved')
    if (url === SEARCH) {
      Object.assign(page.data, { data: [{ _source: row }], totalCount: 1, hasMoreData: false })
      page.data.facets.Location = [{ key: row.text1, doc_count: 1 }]
      return { text: JSON.stringify(page), finalUrl: url }
    }
    if (url === DETAIL) {
      assert.equal(JSON.parse(options.body).jobId, id)
      return { text: JSON.stringify(detail), finalUrl: url }
    }
    const response = fixture.responses.find(item => item.requestedURL === url)
    assert.ok(response, 'Uncaptured native request ' + url)
    return { text: url.endsWith('.js') ? clientMutate(text(response)) : text(response), finalUrl: response.finalURL }
  }
  const jobs = await createPersistentScraper({ requestIntervalMs: 0, fetchTextImpl: read,
    fetchJsonImpl: async (url, options) => JSON.parse((await read(url, options)).text) }).run()
  return { jobs, requests, evidence: readInventoryEvidence(jobs) }
}

test('retained current Persistent renderer uses public canonical and configured locations, never management text', () => {
  const client = text(fixture.responses.find(row => row.requestedURL.endsWith('.js')))
  assert.match(client, /\w+\.job\._source\.location\b/)
  assert.match(client, /"innerHTML",\w+\.jobData\.jobConfigurationData\[\w+\]/)
  assert.match(client, /Object\.keys\(this\.jobDetails\.jobConfigurationData\)/)
  assert.equal(client.includes('locationDisplayForManageJobs'), false)
})

for (const id of fixture.roleIds) test('captured public location and bound offices reach required own criteria for ' + id, async () => {
  const { requests, jobs, evidence } = await replay(id)
  assert.equal(requests.filter(url => url.includes('/getReqFieldsForCareersSite/')).length, 1)
  assert.equal(jobs.length, 0, 'Actual missing requisition criteria must still be read before publication')
  assert.match(evidence.reason, /required own requisition remains unobserved/)
  assert.doesNotMatch(evidence.reason, /displayed-native-geography-or-location-mismatch/)
})

test('blank publisher display retains explicit role-bound office provenance without inventing a displayed location', () => {
  const { page, row, detail } = original(1202046)
  assert.equal(row.location, '')
  assert.equal(Object.hasOwn(detail.jobConfigurationData, 'Location'), false)
  const listing = extractSearchResults(page).find(item => item.nativePostingId === '1202046')
  const parsed = extractJobDetail(detail, listing)
  assert.equal(parsed.location, 'Bengaluru, Karnataka, India')
  assert.equal(parsed.sourceNativeDisplayedLocation, null)
  assert.equal(parsed.sourceLocationField, 'listing.jobLocationRecord')
  assert.deepEqual(parsed.sourceLocationOfficeIds, ['1871683'])
})

test('unused management country text remains audit metadata rather than overriding native public India authority', async () => {
  const { row, detail, page } = original(1136550)
  row.locationDisplayForManageJobs = 'Toronto, Ontario, Canada'
  detail.locationDisplayForManageJobs = 'Toronto, Ontario, Canada'
  assert.equal(classifyPersistentCountry(row).india, true)
  const listing = extractSearchResults(page).find(item => item.nativePostingId === String(row.id))
  const parsed = extractJobDetail(detail, listing)
  assert.equal(parsed.location, 'Pune, Maharashtra, India')
  assert.equal(parsed.sourceNativeManagementLocation.listing, 'Toronto, Ontario, Canada')
  assert.equal(parsed.sourceNativeManagementLocation.detail, 'Toronto, Ontario, Canada')
  const { requests } = await replay(1136550, (r, d) => { r.locationDisplayForManageJobs = row.locationDisplayForManageJobs; d.locationDisplayForManageJobs = detail.locationDisplayForManageJobs })
  assert.ok(requests.some(url => url.includes('/getReqFieldsForCareersSite/')))
})

for (const [name, mutate] of [
  ['foreign country on actual public canonical location', (row, detail) => { row.location = detail.location = 'Pune, Maharashtra, Canada' }],
  ['unbound actual configured city', (_row, detail) => { detail.jobConfigurationData.Location = 'Chennai' }],
  ['foreign country on actual configured location', (_row, detail) => { detail.jobConfigurationData.Location = 'Pune, Maharashtra, Canada' }],
  ['foreign typed office against public India facet', row => { row.jobLocationRecord[0].country = 'Canada' }],
  ['office country conflicting with its formatted country', row => { row.jobLocationRecord[0].formattedLocation = 'Pune, Maharashtra, Canada' }],
]) test('public renderer reconciliation still rejects ' + name, async () => {
  const { jobs, requests, evidence } = await replay(1136550, mutate)
  assert.equal(jobs.length, 0)
  assert.equal(requests.some(url => url.includes('/getReqFieldsForCareersSite/')), false)
  assert.equal(evidence.status, 'coverage-gap')
})

test('blank-display fallback rejects an office bound to another role', async () => {
  const { requests } = await replay(1202046, row => { row.jobLocationRecord[0].jobId = 999 })
  assert.equal(requests.some(url => url.includes('/getReqFieldsForCareersSite/')), false)
})

test('captured country-wide India office does not require the publisher to specify a city', async () => {
  const { row, detail } = original(fixture.countryWideRoleId)
  assert.equal(row.location, 'India')
  assert.equal(detail.jobConfigurationData.Location, 'India')
  assert.equal(row.jobLocationRecord[0].country, 'India')
  assert.equal(row.jobLocationRecord[0].city, '')
  const { requests, evidence } = await replay(fixture.countryWideRoleId)
  assert.ok(requests.some(url => url.includes('/getReqFieldsForCareersSite/')))
  assert.doesNotMatch(evidence.reason, /displayed-native-geography-or-location-mismatch/)
})

test('a changed client that starts rendering management location requires renewed public contract review', async () => {
  await assert.rejects(replay(1136550, undefined, client => client + ';function changedPublicLocation(q){return q.job._source.locationDisplayForManageJobs}'), /public location renderer contract/)
})
