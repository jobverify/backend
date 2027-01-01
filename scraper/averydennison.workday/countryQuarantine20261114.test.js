import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const client = JSON.parse(fs.readFileSync(new URL('./corporateClient20261114.fixture.json', import.meta.url)))
const corporate = '<html><script>' + gunzipSync(Buffer.from(client.gzipBase64, 'base64')).toString() + '</script></html>'
const API = 'https://api.smartrecruiters.com/v1/companies/AveryDennison/postings'
const now = '2026-11-14T12:53:05.671Z'
const row = (id, country = 'in') => ({ id, name: 'Manufacturing Software Engineer ' + id,
  refNumber: 'REQ-' + id, uuid: 'posting-' + id, jobAdId: 'ad-' + id, ref: API + '/' + id,
  releasedDate: '2026-11-13T00:00:00.000Z', visibility: 'PUBLIC',
  company: { identifier: 'AveryDennison', name: 'Avery Dennison' },
  location: { city: country === 'in' ? 'Bengaluru' : 'Boston', country,
    fullLocation: country === 'in' ? 'Bengaluru, India' : 'Boston, United States' },
  customField: [{ fieldId: 'COUNTRY', fieldLabel: 'Country/Region', valueId: country,
    valueLabel: country === 'in' ? 'India' : 'United States' },
  { fieldId: 'VACANCY', fieldLabel: 'Country of vacancy', valueLabel: country === 'in' ? 'India' : 'United States' }] })
const nativeDetail = record => ({ ...record, active: true, jobId: 'native-' + record.id,
  postingUrl: 'https://jobs.smartrecruiters.com/AveryDennison/' + record.id + '-software-engineer',
  applyUrl: 'https://jobs.smartrecruiters.com/AveryDennison/' + record.id + '-software-engineer?oga=true',
  jobAd: { sections: { companyDescription: { text: '<p>Avery Dennison manufactures labeling materials.</p>' },
    jobDescription: { text: '<p>Design and build dependable manufacturing information systems. Maintain production software, investigate incidents, collaborate with product teams, and document reliable operating procedures. Develop automated services and improve the performance and accuracy of supply chain reporting across engineering systems.</p>' },
    qualifications: { text: '<p>A degree in software engineering and experience maintaining production systems are required.</p>' } } } })

async function collect({ onlyConflict = false, change = () => {}, regional, recoverableLocation = {
  city: 'Bengaluru,', fullLocation: 'Bengaluru,, Karnataka, India',
} } = {}) {
  const records = [row('1001'), ...(onlyConflict ? [] : [row('1002')]), row('1003', 'us')]
  records[0].customField[0].valueId = 'my'
  records[0].customField[0].valueLabel = 'Malaysia'
  records[0].customField[1].valueLabel = 'Malaysia'
  const recoverable = records.find(record => record.id === '1002')
  if (recoverable) Object.assign(recoverable.location, recoverableLocation)
  const [regionalRow] = records
  const defaultRow = records.at(-1)
  const publicAd = nativeDetail(regionalRow).postingUrl
  if (regional) {
    regionalRow.defaultJobAd = false
    regionalRow.location = { city: 'Bengaluru', region: 'Karnataka', country: 'in', postalCode: '560058',
      address: 'Plot 1, Industrial Park', fullLocation: 'Bengaluru, Karnataka, India' }
    defaultRow.defaultJobAd = true
    defaultRow.refNumber = regionalRow.refNumber
    defaultRow.name = regionalRow.name
    defaultRow.customField = structuredClone(regionalRow.customField)
    defaultRow.location = { city: 'Kuala Lumpur', region: 'Kuala Lumpur', country: 'my', postalCode: '50050',
      address: '22 Industrial Road', fullLocation: 'Kuala Lumpur, Malaysia' }
  }
  const calls = [], counts = new Map()
  const fetchImpl = async (url, init) => {
    assert.equal(init.method, 'GET')
    calls.push(url)
    const count = (counts.get(url) || 0) + 1
    counts.set(url, count)
    if (!regional) assert.notEqual(url, API + '/1001', 'An unpaired location conflict cannot hydrate an India ad')
    let body
    if (url === client.sourceURL) body = corporate
    else if (url === publicAd && regional) {
      const addr = regional.shownAddress ?? [regionalRow.location.address, regionalRow.location.fullLocation].join(', ')
      body = `<link rel="canonical" href="${publicAd}"><meta name="sr:job-ad-id" content="${regionalRow.jobAdId}">
        <h1 itemprop="title">${regionalRow.name}</h1><li itemprop="jobLocation">
        <spl-job-location formattedAddress="${addr}"></spl-job-location>
        <meta itemprop="addressCountry" content="Malaysia">
        <meta itemprop="addressLocality" content="${defaultRow.location.city}">
        <meta itemprop="addressRegion" content="${defaultRow.location.region}">
        <meta itemprop="postalCode" content="${defaultRow.location.postalCode}">
        <meta itemprop="streetAddress" content="${defaultRow.location.address}"></li>`
    }
    else if (url.startsWith(API + '?')) {
      const offset = Number(new URL(url).searchParams.get('offset'))
      const payload = { offset, limit: 100, totalFound: records.length, content: structuredClone(records.slice(offset, offset + 100)) }
      change(payload, url, count)
      body = JSON.stringify(payload)
    } else {
      const record = records.find(record => record.ref === url)
      assert.ok(record, 'Unadvertised role URL ' + url)
      const payload = nativeDetail(structuredClone(record))
      if (regional && (record === regionalRow || record === defaultRow)) {
        payload.jobId = record === defaultRow && regional.differentJob ? 'different-job' : 'shared-native-job'
      }
      change(payload, url, count)
      body = JSON.stringify(payload)
    }
    const response = new Response(body, { headers: {
      'content-type': url === client.sourceURL || url === publicAd ? 'text/html' : 'application/json' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
  const provider = getScraperCatalog().find(record => record.source === 'averydennison')
  return { jobs: await createCatalogScraper(provider).run({ fetchImpl, now }), calls }
}

test('Avery quarantines an India/Malaysia contradiction and recovers only proven India roles', async () => {
  const { jobs, calls } = await collect()
  assert.deepEqual(jobs.map(job => job.jobId), ['1002'])
  assert.ok(jobs.every(job => job.country === 'India' && job.sourceDetailComplete === true))
  assert.equal(jobs[0].city, 'Bengaluru')
  assert.equal(jobs[0].location, 'Bengaluru, Karnataka, India')
  assert.equal(jobs[0].nativeLocationOriginal.city, 'Bengaluru,')
  assert.equal(jobs[0].nativeLocationOriginal.fullLocation, 'Bengaluru,, Karnataka, India')
  assert.ok(jobs.every(job => job.sourceScopeComplete === false && job.sourceListingComplete === false && job.lifecycleCleanupAllowed === false))
  assert.equal(jobs.nativeCollectionEvidence.observedNativeRecords, 3)
  assert.equal(jobs.nativeCollectionEvidence.observedTypedIndiaRecords, 2)
  assert.equal(jobs.nativeCollectionEvidence.verifiedIndiaRecords, 1)
  assert.equal(jobs.nativeCollectionEvidence.quarantinedCountryRoles.length, 1)
  const excluded = jobs.nativeCollectionEvidence.quarantinedCountryRoles[0]
  assert.equal(excluded.id, '1001')
  assert.equal(excluded.location.country, 'in')
  assert.equal(excluded.customField.find(field => field.fieldId === 'COUNTRY').valueId, 'my')
  assert.match(excluded.reason, /country|fullLocation/i)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.ok(calls.some(url => url.endsWith('offset=3')), 'The terminal page must still reconcile every native row')
})

test('Avery keeps the unresolved country audit and cleanup hold when no proven India roles remain', async () => {
  const { jobs } = await collect({ onlyConflict: true })
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.quarantinedCountryRoles.length, 1)
  assert.equal(jobs.nativeCollectionEvidence.verifiedIndiaRecords, 0)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('Avery normalizes a repeated native region when the India location fields agree', async () => {
  const location = {
    city: 'Bengaluru, Karnataka', region: 'Karnataka', fullLocation: 'Bengaluru, Karnataka, Karnataka, India',
  }
  const { jobs, calls } = await collect({ recoverableLocation: location })
  assert.deepEqual(jobs.map(job => job.jobId), ['1002'])
  assert.equal(jobs[0].city, 'Bengaluru')
  assert.equal(jobs[0].location, 'Bengaluru, Karnataka, India')
  assert.deepEqual(jobs[0].nativeLocationOriginal, { ...location, country: 'in' })
  assert.equal(jobs.nativeCollectionEvidence.quarantinedCountryRoles.length, 1)
  assert.equal(calls.filter(url => url === API + '/1002').length, 2)
})

test('Avery still holds a compound city label whose region conflicts with the typed worksite', async () => {
  const { jobs, calls } = await collect({ recoverableLocation: {
    city: 'Bengaluru, Tamil Nadu', region: 'Karnataka', fullLocation: 'Bengaluru, Karnataka, India',
  } })
  assert.deepEqual(jobs, [])
  assert.equal(jobs.nativeCollectionEvidence.quarantinedCountryRoles.length, 2)
  assert.ok(!calls.includes(API + '/1002'))
})

test('Avery still rejects listing drift in a quarantined row', async () => {
  await assert.rejects(collect({ change(payload, url, count) {
    if (url === API + '?limit=100&offset=0' && count === 2) payload.content[0].name += ' changed'
  } }), /listing fields changed/i)
})

test('Avery still rejects malformed native geography and listing/detail country disagreement', async () => {
  await assert.rejects(collect({ change(payload) {
    if (payload.content?.[0]) payload.content[0].location.country = null
  } }), /typed native geography/i)
  await assert.rejects(collect({ change(payload, url) {
    if (url === API + '/1002') payload.customField[0].valueId = 'my'
  } }), /geography|custom-field/i)
})

test('Avery reconciles an India job ad with the matching foreign default requisition', async () => {
  const { jobs, calls } = await collect({ regional: {} })
  assert.deepEqual(jobs.map(job => job.jobId), ['1001', '1002'])
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].sourceNativeRegionalAd.defaultCountry, 'Malaysia')
  assert.equal(jobs[0].sourceNativeRegionalAd.defaultPostingId, '1003')
  assert.equal(jobs[0].sourceListingComplete, true)
  assert.equal(jobs.nativeCollectionEvidence.quarantinedCountryRoles.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 3)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 2)
  assert.equal(calls.filter(url => url === jobs[0].sourceUrl).length, 2)
  assert.equal(calls.filter(url => url === API + '/1003').length, 2)
})

test('Avery keeps the conflicting ad on hold when its native job or published address disagrees', async () => {
  for (const regional of [{ differentJob: true }, { shownAddress: 'Kuala Lumpur, Malaysia' }]) {
    const { jobs } = await collect({ regional })
    assert.deepEqual(jobs.map(job => job.jobId), ['1002'])
    const [hold] = jobs.nativeCollectionEvidence.quarantinedCountryRoles
    assert.equal(hold.id, '1001')
    assert.match(hold.regionalAdFailure, /same native job|India worksite/)
    assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  }
})

test('Avery rejects a regional worksite proof that changes on the closing read', async () => {
  await assert.rejects(collect({
    regional: {},
    change(payload, url, count) {
      if (url === API + '/1003' && count === 2) payload.jobId = 'different-job'
    },
  }), /same native job/)
})
