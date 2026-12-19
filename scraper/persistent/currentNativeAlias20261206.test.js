import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { createPersistentScraper } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./nativeEvidence/current-office-alias-20261206.json.gz', import.meta.url))))
const SEARCH = 'https://public.zwayam.com/jobs/search'
const DETAIL = 'https://public.zwayam.com/jobs-service/v1/jobs/careersite'
const REQUISITION = `https://public.zwayam.com/requisition_service/getReqFieldsForCareersSite/${fixture.roleId}/16344`
const text = row => {
  const bytes = Buffer.from(row.bodyBase64, 'base64')
  assert.equal(createHash('sha256').update(bytes).digest('hex'), row.sha256)
  return bytes.toString()
}
const byUrl = new Map(fixture.responses.map(row => [row.requestedURL, row]))
const originalPage = JSON.parse(text(byUrl.get(SEARCH)))
const originalRow = originalPage.data.data.find(row => row._source.id === fixture.roleId)._source
const originalDetail = JSON.parse(text(byUrl.get(DETAIL)))

async function replay(change = () => {}) {
  const row = structuredClone(originalRow), detail = structuredClone(originalDetail), requests = []
  change(row, detail)
  const read = async (url, options = {}) => {
    requests.push(url)
    if (url === REQUISITION) throw Error('test: required own requisition remains unobserved')
    if (url === SEARCH) {
      // Narrow the census for a parser regression; retain the role's original
      // country, offices, title, identity and display fields unchanged.
      const page = structuredClone(originalPage)
      Object.assign(page.data, { data: [{ _source: row }], totalCount: 1, hasMoreData: false })
      page.data.facets.Location = [{ key: 'India', doc_count: 1 }]
      return { text: JSON.stringify(page), finalUrl: url }
    }
    if (url === DETAIL) {
      assert.equal(JSON.parse(options.body).jobId, fixture.roleId)
      return { text: JSON.stringify(detail), finalUrl: url }
    }
    const response = byUrl.get(url)
    assert.ok(response, 'Uncaptured native request ' + url)
    return { text: text(response), finalUrl: response.finalURL }
  }
  const jobs = await createPersistentScraper({ requestIntervalMs: 0, fetchTextImpl: read,
    fetchJsonImpl: async (url, options) => JSON.parse((await read(url, options)).text) }).run()
  return { jobs, requests, evidence: readInventoryEvidence(jobs) }
}

test('Persistent accepts a city-only alias explicitly published in the same country-bound native office', async () => {
  const office = originalRow.jobLocationRecord.find(item => item.city === 'Bengaluru')
  assert.equal(office.location, 'Bangalore, Karnataka, India')
  assert.equal(office.country, 'India')
  assert.equal(originalDetail.jobConfigurationData.Location, 'PUNE / Hyderabad / Bangalore')
  const { jobs, requests, evidence } = await replay()
  assert.equal(requests.filter(url => url === REQUISITION).length, 1, 'The native alias must reach its own required criteria channel')
  assert.equal(jobs.length, 0, 'A missing actual requisition response must never be invented')
  assert.match(evidence.reason, /required own requisition remains unobserved/)
  assert.doesNotMatch(evidence.reason, /displayed-native-geography-or-location-mismatch/)
})

test('Persistent rejects a display city not supplied by any bound native office', async () => {
  const { requests, evidence } = await replay((_row, detail) => {
    detail.locationDisplayForManageJobs = 'PUNE / Hyderabad / Chennai'
    detail.jobConfigurationData.Location = detail.locationDisplayForManageJobs
  })
  assert.equal(requests.includes(REQUISITION), false)
  assert.match(evidence.reason, /displayed-native-geography-or-location-mismatch/)
})

test('Persistent rejects a publisher city alias carrying a contradictory explicit country', async () => {
  const { requests, evidence } = await replay(row => {
    row.jobLocationRecord.find(item => item.city === 'Bengaluru').location = 'Bangalore, Karnataka, Canada'
  })
  assert.equal(requests.includes(REQUISITION), false)
  assert.match(evidence.reason, /displayed-native-geography-or-location-mismatch/)
})
