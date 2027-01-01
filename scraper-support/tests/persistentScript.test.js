import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { getScraperCatalog, createCatalogScraper } from '../providers/index.js'
import { gunzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { buildJobDetailUrl, buildSearchPayload, createPersistentScraper, extractJobDetail, extractPaginationSummary, extractSearchResults } from '../../scraper/persistent/script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'persistent')
const text = name => gunzipSync(readFileSync(path.join(dir, name))).toString('utf8')
const json = name => JSON.parse(text(name))
const SEARCH = 'https://public.zwayam.com/jobs/search'
const DETAIL = 'https://public.zwayam.com/jobs-service/v1/jobs/careersite'
const row = () => json('current-search.json.gz').data.data[0]._source
const nativeDetail = () => json('current-detail.json.gz')
const clone = value => structuredClone(value)
const response = (rows, { total = rows.length, hasMore = false, size = 1 } = {}) => {
  const payload = json('current-search.json.gz')
  Object.assign(payload.data, { data: rows.map(_source => ({ _source: clone(_source) })), totalCount: total, hasMoreData: hasMore })
  payload.data.facetedSearchConfig.paginationHowMuch = String(size)
  payload.data.facets.Location = [{ key: 'India', doc_count: total }]
  return payload
}
const setup = ({ rows = [row()], detailTransform = d => d, readDetail, searchTransform = p => p, reqTransform = p => p, configTransform = p => p, mainTransform = t => t, shellTransform = t => t, officialTransform = r => r, beforeApi = () => {}, ...options } = {}) => {
  let searches = 0
  const details = rows.map((r, i) => { const d = nativeDetail(); Object.assign(d, { id: r.id, jobCode: r.jobCode, jobTitle: r.jobTitle, jobUrl: r.jobUrl, location: r.location, locationDisplayForManageJobs: r.locationDisplayForManageJobs, referenceNumber: r.referenceNumber }); d.jobConfigurationData.Location = r.location; d.jobConfigurationData['Job Code'] = String(r.jobCode); return detailTransform(d, i) })
  return createPersistentScraper({
    requestIntervalMs: 0,
    fetchTextImpl: async url => {
      if (url === 'https://www.persistent.com/careers/') return officialTransform({ text: shellTransform(text('current-careers.html.gz')), finalUrl: 'https://careers.persistent.com/' })
      if (url === 'https://careers.persistent.com/explore-opportunities') return { text: shellTransform(text('current-careers.html.gz')), finalUrl: url }
      if (url === 'https://careers.persistent.com/main.be21217dba32513f.js') return { text: mainTransform(text('current-main.js.gz')), finalUrl: url }
      throw new Error(`Unexpected document ${url}`)
    },
    fetchJsonImpl: async (url, request) => {
      request?.signal?.throwIfAborted()
      beforeApi(url, request)
      if (url === 'https://public.zwayam.com/data-service/v2/company/16344/careersite-configurations') return configTransform(json('current-company.json.gz'))
      if (url === SEARCH) {
        assert.equal(request.method, 'POST')
        assert.equal(request.body.get('companyId'), 'MTYzNDQ=')
        assert.equal(request.body.get('domain'), 'careers.persistent.com')
        const filter = JSON.parse(request.body.get('filterCri'))
        return searchTransform(response(rows.slice(filter.paginationStartNo, filter.paginationStartNo + 1), { total: rows.length, hasMore: filter.paginationStartNo + 1 < rows.length }), searches++, filter.paginationStartNo)
      }
      if (url === DETAIL) {
        assert.equal(request.method, 'POST')
        const body = JSON.parse(request.body)
        assert.equal(body.companyId, '16344')
        assert.equal(body.externalSource, 'CareerSite')
        const d = details[rows.findIndex(r => Number(r.id) === Number(body.jobId))]
        if (readDetail) return readDetail(clone(d), body)
        assert.equal(body.jobUrl, d.jobUrl)
        return clone(d)
      }
      if (/^https:\/\/public\.zwayam\.com\/requisition_service\/getReqFieldsForCareersSite\/\d+\/16344$/.test(url)) return reqTransform(json('current-requisition.json.gz'))
      throw new Error(`Unexpected API ${url}`)
    }, ...options,
  })
}
const withPostedDate = d => { d.jobConfigurationData['Posted On'] = '2026-10-25T00:00:00.000Z'; return d }
const indiaInForeignFacet = () => {
  const listing = row()
  listing.text1 = 'United States'
  listing.location = listing.jobLocationRecord[0].formattedLocation
  return listing
}
const reportedForeignFacet = payload => {
  payload.data.facets.Location = [{ key: 'United States', doc_count: 1 }]
  return payload
}

test('current Persistent public contract binds account16344 and native URL includes internal ID', () => {
  assert.equal(buildSearchPayload().companyId, 'MTYzNDQ=')
  assert.equal(JSON.parse(buildSearchPayload({ page: 2 }).filterCri).paginationStartNo, 9)
  assert.equal(buildJobDetailUrl('native-role', 1061575), 'https://careers.persistent.com/jobview/native-role?id=1061575')
})
test('current real search preserves explicit India country and native reference separately', () => {
  const jobs = extractSearchResults(json('current-search.json.gz'))
  assert.equal(jobs.length, 2)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].nativePostingId, '1061575')
  assert.equal(jobs[0].nativeReferenceNumber, 'PSLP_0000001R')
  assert.equal(jobs[0].requisitionId, null)
  assert.equal(jobs[0].postingDate, null)
})
test('country substring and familiar city never establish India authority', () => {
  const r = row(); r.text1 = 'Indian Ocean'; r.jobLocationRecord = [{ country: 'Indian Ocean', city: 'Pune' }]
  assert.equal(extractSearchResults(response([r])).length, 0)
  r.text1 = null; r.jobLocationRecord = [{ city: 'Pune' }]
  assert.equal(extractSearchResults(response([r])).length, 0)
})
test('current real detail reads the complete visible nested model and refuses created-date fallback', () => {
  const d = extractJobDetail(nativeDetail(), extractSearchResults(response([row()]))[0])
  assert.equal(d.title, 'Snowflake Data Engineer')
  assert.equal(d.postingDate, null)
  assert.equal(d.requisitionId, null)
  assert.deepEqual(d.requiredSkills, ['DevOps'])
  assert.equal(d.experienceRequired, '11-15 years')
  assert.match(d.jobDescription, /Design, develop, and manage scalable data ingestion/)
  assert.match(d.jobDescription, /prohibits discrimination and harassment of any kind/)
  assert.equal(d.sourceDetailComplete, true)
  assert.equal(d.sourcePublicationDateComplete, false)
})
test('only native visible Posted On is used as publication date and modified-date configuration invalidates it', () => {
  const d = withPostedDate(nativeDetail())
  assert.equal(extractJobDetail(d).postingDate, '2026-10-25')
  d.modifiedDateConfiguredForCareerSiteView = true
  assert.equal(extractJobDetail(d).postingDate, null)
})
test('pagination rejects absent count and non-boolean terminal markers', () => {
  assert.throws(() => extractPaginationSummary({ data: { data: [], hasMoreData: false } }), /count|contract/i)
  assert.throws(() => extractPaginationSummary({ data: { data: [], totalCount: 0, hasMoreData: 'false' } }), /pagination|contract/i)
})
test('unknown original publication date is explicit and does not defeat reconciled native inventory', async () => {
  const jobs = await setup().run()
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs[0].sourceScopeComplete, true)
  assert.equal(jobs[0].sourceListingComplete, true)
  assert.equal(jobs[0].sourcePublicationDateUnavailable, true)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
})
test('complete native details and matching closing enumeration establish inventory only with explicit dates', async () => {
  const jobs = await setup({ detailTransform: withPostedDate }).run()
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(jobs[0].sourceNativeInventory.pagesFetched, 2)
  assert.equal(jobs[0].sourceNativeInventory.detailsFetched, 1)
  assert.equal(jobs[0].sourceNativeInventory.closingStable, true)
})
test('caps apply after every native page and full detail and force partial evidence', async () => {
  const r2 = row(); Object.assign(r2, { id: 1061623, jobCode: 106851, jobUrl: 'salesforce-lead-india-salesforce-2024101615280278', jobTitle: 'Salesforce Health Cloud Developer', referenceNumber: 'PSLH_0000006Z' })
  const jobs = await setup({ rows: [row(), r2], detailTransform: withPostedDate }).run({ maxJobs: 1, maxPages: 1 })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceNativeInventory.detailsFetched, 2)
  assert.equal(jobs[0].sourceNativeInventory.pagesFetched, 4)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 2)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})
test('company name/account mismatch fails before accepting listing records', async () => {
  await assert.rejects(setup({ configTransform: p => { p.reponseObject.company.companyName = 'Other Employer'; return p } }).run(), /identity|binding|employer/i)
})
test('untrusted native endpoint in first-party client cannot authorize POSTs', async () => {
  await assert.rejects(setup({ mainTransform: t => t.replaceAll('https://public.zwayam.com/', 'https://unrelated.example/') }).run(), /binding|endpoint|contract/i)
})
test('mismatching native detail identity never falls back to listing snippets', async () => {
  const jobs = await setup({ detailTransform: d => { d.id = 999; return d } }).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})
test('missing full visible description never falls back to the listing summary', async () => {
  const jobs = await setup({ detailTransform: d => { delete d.jobConfigurationData.Description; return d } }).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})
test('native extra requisition fields form part of full displayed detail', async () => {
  const jobs = await setup({ reqTransform: p => { p.reponseObject.customDetails = { 'Minimum Qualification': '<p>Bachelor of Technology</p>', 'Requisition ID': 'PSL-NATIVE-29' }; return p } }).run()
  assert.match(jobs[0].jobDescription, /Minimum Qualification: Bachelor of Technology/)
  assert.equal(jobs[0].minimumQualification, 'Bachelor of Technology')
  assert.equal(jobs[0].requisitionId, 'PSL-NATIVE-29')
})
test('changed closing country/status proof excludes the stale row and stays partial', async () => {
  const jobs = await setup({ detailTransform: withPostedDate, searchTransform: (p, i) => { if (i) p.data.data[0]._source.displayStatus = 'Closed'; return p } }).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

test('Persistent verifies the changed posting revision and confirms a stable roster without rereading the other role', async () => {
  const original = row()
  const unchanged = { ...row(), id: original.id + 1, jobCode: original.jobCode + 1, jobUrl: 'another-live-posting' }
  for (const office of unchanged.jobLocationRecord) office.jobId = unchanged.id
  const changed = { ...original, jobTitle: 'Updated Snowflake Data Engineer', modifiedDate: original.modifiedDate + 1000 }
  const detailRequests = []
  const jobs = await setup({
    rows: [original, unchanged],
    searchTransform: (payload, index, offset) => {
      if (index >= 2 && offset === 0) payload.data.data[0]._source = clone(changed)
      return payload
    },
    readDetail: (detail, { jobId }) => {
      const reread = detailRequests.includes(jobId)
      detailRequests.push(jobId)
      if (reread && jobId === changed.id) {
        Object.assign(detail, { jobTitle: changed.jobTitle, modifiedDate: changed.modifiedDate })
      }
      return detail
    },
  }).run()

  assert.deepEqual(detailRequests, [original.id, unchanged.id, changed.id])
  assert.deepEqual(jobs.map(job => job.title), [changed.jobTitle, unchanged.jobTitle])
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.pagesFetched, 6)
  assert.equal(audit.closingStable, true)
  assert.equal(audit.closingManifestSha256, audit.rosterReconciliation.firstClosingManifestSha256)
  assert.notEqual(audit.initialManifestSha256, audit.closingManifestSha256)
  assert.equal(audit.rosterReconciliation.verifiedIndiaPostings, 1)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
})

test('Persistent verifies a newly listed role and drops the posting removed from the roster', async () => {
  const original = row()
  const newer = { ...row(), id: original.id + 1, jobCode: original.jobCode + 1, jobUrl: 'new-live-posting', jobTitle: 'Data Warehouse Engineer' }
  for (const office of newer.jobLocationRecord) office.jobId = newer.id
  const jobs = await setup({
    searchTransform: (payload, index) => {
      if (index > 0) payload.data.data[0]._source = clone(newer)
      return payload
    },
    readDetail: (detail, { jobId }) => jobId === original.id ? detail : {
      ...nativeDetail(), id: newer.id, jobCode: newer.jobCode, jobTitle: newer.jobTitle, jobUrl: newer.jobUrl,
    },
  }).run()
  assert.deepEqual(jobs.map(job => job.nativePostingId), [String(newer.id)])
  assert.equal(jobs.nativeCollectionEvidence.droppedStaleClosingRows, 1)
  assert.equal(jobs.nativeCollectionEvidence.rosterReconciliation.newPostings, 1)
  assert.equal(jobs.nativeCollectionEvidence.rosterReconciliation.removedPostings, 1)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
})

test('Persistent does not accept cached detail for a newer listing revision', async () => {
  const jobs = await setup({
    searchTransform: (payload, index) => {
      if (index > 0) payload.data.data[0]._source.modifiedDate += 1000
      return payload
    },
  }).run()
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.closingStable, true)
  assert.equal(jobs.nativeCollectionEvidence.rosterReconciliation.detailRequests, 1)
  assert.match(readInventoryEvidence(jobs).reason, /listing-detail-revision-mismatch/)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Persistent drops a rechecked posting that changes again before the final roster confirms it', async () => {
  let detailReads = 0
  const jobs = await setup({
    searchTransform: (payload, index) => {
      payload.data.data[0]._source.modifiedDate += index * 1000
      return payload
    },
    readDetail: detail => ({ ...detail, modifiedDate: detail.modifiedDate + detailReads++ * 1000 }),
  }).run()
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.pagesFetched, 3)
  assert.equal(jobs.nativeCollectionEvidence.rosterReconciliation.detailRequests, 1)
  assert.equal(jobs.nativeCollectionEvidence.closingStable, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Persistent stops reconciliation at an access denial and keeps the independently verified posting', async () => {
  const original = row()
  const unchanged = { ...row(), id: original.id + 1, jobCode: original.jobCode + 1, jobUrl: 'another-live-posting' }
  for (const office of unchanged.jobLocationRecord) office.jobId = unchanged.id
  const requests = []
  const jobs = await setup({
    rows: [original, unchanged],
    searchTransform: (payload, index, offset) => {
      if (index >= 2 && offset === 0) payload.data.data[0]._source.modifiedDate += 1000
      return payload
    },
    beforeApi: (url, request) => {
      requests.push(url)
      if (url === DETAIL && JSON.parse(request.body).jobId === original.id
        && requests.filter(path => path === DETAIL).length > 2) {
        throw Object.assign(new Error('HTTP 403 access denied'), { status: 403 })
      }
    },
  }).run()
  assert.deepEqual(jobs.map(job => job.nativePostingId), [String(unchanged.id)])
  assert.equal(requests.at(-1), DETAIL)
  assert.equal(requests.filter(url => url === SEARCH).length, 4)
  assert.equal(jobs.nativeCollectionEvidence.rosterReconciliation.confirmationPages, 0)
  assert.equal(jobs.nativeCollectionEvidence.publicFailureStatus, 403)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Persistent withholds refreshed details when the confirming roster read is unavailable', async () => {
  let details = 0, searches = 0
  const jobs = await setup({
    searchTransform: (payload, index) => {
      if (index > 0) payload.data.data[0]._source.modifiedDate += 1000
      return payload
    },
    readDetail: detail => ({ ...detail, modifiedDate: detail.modifiedDate + details++ * 1000 }),
    beforeApi: url => {
      if (url === SEARCH && ++searches === 3) throw Object.assign(new Error('HTTP 503'), { status: 503 })
    },
  }).run()
  assert.equal(details, 2)
  assert.equal(searches, 3)
  assert.deepEqual(jobs, [])
  assert.equal(jobs.nativeCollectionEvidence.rosterReconciliation.verifiedIndiaPostings, 0)
  assert.equal(jobs.nativeCollectionEvidence.closingStable, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Persistent verifies a newly empty roster through two matching empty reads and holds cleanup', async () => {
  const calls = []
  const jobs = await setup({
    searchTransform: (payload, index) => index === 0 ? payload : response([]),
    beforeApi: url => calls.push(url),
  }).run()
  assert.equal(calls.filter(url => url === DETAIL).length, 1)
  assert.equal(calls.filter(url => url === SEARCH).length, 3)
  assert.deepEqual(jobs, [])
  assert.equal(jobs.nativeCollectionEvidence.rosterReconciliation.removedPostings, 1)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'verified-empty')
  assert.equal(evidence.reportedTotal, 0)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('unknown countries make a nonempty global inventory partial without guessed India rows', async () => {
  const r = row(); r.text1 = null; r.jobLocationRecord = [{ city: 'Pune' }]
  const jobs = await setup({ rows: [r] }).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})
test('own visible India geography and stable closing inventory recover a listing from a foreign facet', async () => {
  const listing = indiaInForeignFacet()
  assert.equal(extractSearchResults(reportedForeignFacet(response([listing]))).length, 0)
  const jobs = await setup({ rows: [listing], searchTransform: reportedForeignFacet }).run()

  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].sourceCountryEvidence.facetCountry, 'United States')
  assert.equal(jobs[0].sourceCountryEvidence.facetDisagreesWithVerifiedWorksite, true)
  assert.equal(jobs[0].sourceNativeListing.text1, 'United States')
  assert.equal(jobs.nativeCollectionEvidence.unknownCountries, 0)
  assert.equal(jobs.nativeCollectionEvidence.indiaRecordsRecoveredFromFacetConflict, 1)
  assert.equal(jobs.nativeCollectionEvidence.indiaDetailsUnattempted, 0)
  assert.equal(jobs.nativeCollectionEvidence.nativeIndiaFacetCount, 0)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('a conflicting facet requires explicit India in the role-owned rendered location', async () => {
  const jobs = await setup({ rows: [indiaInForeignFacet()], searchTransform: reportedForeignFacet, detailTransform: detail => {
    detail.jobConfigurationData.Location = 'Pune'
    return detail
  } }).run()

  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.facetConflictDetailsFetched, 1)
  assert.equal(jobs.nativeCollectionEvidence.unknownCountries, 1)
  assert.match(readInventoryEvidence(jobs).reason, /own-visible-india-worksite-unconfirmed/)
})

test('a candidate recovered from a foreign facet requires a complete closing listing check', async () => {
  const jobs = await setup({ rows: [indiaInForeignFacet()], searchTransform: (payload, index) => {
    if (index) delete payload.data.totalCount
    return reportedForeignFacet(payload)
  } }).run()

  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.completeDetails, 1)
  assert.equal(jobs.nativeCollectionEvidence.indiaRecordsRecoveredFromFacetConflict, 0)
  assert.equal(jobs.nativeCollectionEvidence.unknownCountries, 1)
})

test('native empty response still requires employer binding and stable closing count', async () => {
  const jobs = await setup({ rows: [], searchTransform: payload => {
    delete payload.data.facets.Location
    return payload
  } }).run()
  assert.equal(jobs.length, 0)
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'verified-empty')
  assert.equal(inventory.reportedTotal, 0)
  assert.equal(inventory.indiaFacetCount, 0)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.closingStable, true)
})
test('run forwards cancellation before public access', async () => {
  const controller = new AbortController(); controller.abort(new Error('persistent-cancelled'))
  await assert.rejects(setup().run({ signal: controller.signal }), /persistent-cancelled/)
})

test('access denial stops further detail scheduling and preserves partial evidence without a closing retry', async () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ ...row(), id: 1061575 + i, jobCode: 106803 + i, jobUrl: `native-role-${i}` }))
  const jobs = await setup({ rows, beforeApi: (url, request) => {
    if (url === DETAIL && JSON.parse(request.body).jobId > 1061575) { const error = new Error('HTTP 403 access denied'); error.status = 403; throw error }
  } }).run()
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.match(readInventoryEvidence(jobs).reason, /public.*403|denied/i)
  // No completion is inferred when public permission ended; all omitted roles stay unresolved.
  assert.ok(jobs.length <= 1)
  if (jobs.length) { assert.ok(jobs[0].sourceNativeInventory.detailsFetched <= 5); assert.equal(jobs[0].sourceNativeInventory.closingStable, false) }
})

test('a refused first search leaves the India vacancy count unknown and retains audit evidence', async () => {
  const requests = []
  const jobs = await setup({ beforeApi: url => {
    requests.push(url)
    if (url === SEARCH) throw Object.assign(new Error('HTTP 403 public search denied'), { status: 403 })
  } }).run()
  const inventory = readInventoryEvidence(jobs)
  assert.equal(jobs.length, 0)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.publicFailureStatus, 403)
  assert.equal(requests.filter(url => url === SEARCH).length, 1)
  assert.equal(requests.at(-1), SEARCH)
})
test('closing search failure preserves previously complete details as partial and never certifies closure', async () => {
  let searches = 0
  const jobs = await setup({ beforeApi: url => { if (url === SEARCH && ++searches === 2) { const error = new Error('HTTP 503 closing unavailable'); error.status = 503; throw error } } }).run()
  assert.equal(jobs.length, 1)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(jobs[0].sourceNativeInventory.closingStable, false)
})

test('an invalid closing listing keeps verified roles and records incomplete inventory', async () => {
  const jobs = await setup({ searchTransform: (payload, index) => {
    if (index > 0) delete payload.data.totalCount
    return payload
  } }).run()
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs[0].sourceListingComplete, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(jobs.nativeCollectionEvidence.closingEnumerationComplete, false)
  assert.ok(jobs.nativeCollectionEvidence.reasons.some(reason => reason.startsWith('native-listing-response-unqualified:')))
})
test('known non-India global inventory is complete with zero India count without a bare empty certificate', async () => {
  const r = clone(json('current-search.json.gz').data.data[3]._source)
  const jobs = await setup({ rows: [r], searchTransform: p => { p.data.facets.Location = [{ key: 'United States', doc_count: 1 }]; return p } }).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 0)
})
test('configured description shorter than native full body is unresolved instead of silently truncated', async () => {
  const jobs = await setup({ detailTransform: d => { d.jobConfigurationData.Description = '<p>A public summary copied here with more than one hundred characters to resemble a plausible but incomplete role description.</p>'; return d } }).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('global country contradictions are counted even after early native access denial', async () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ ...row(), id: 1061575 + i, jobCode: 106803 + i, jobUrl: `native-role-${i}` }))
  rows[19].text1 = 'United States'
  const jobs = await setup({ rows, beforeApi: (url, request) => {
    if (url === DETAIL && JSON.parse(request.body).jobId > 1061575) { const error = new Error('HTTP 403 access denied'); error.status = 403; throw error }
  } }).run()
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceNativeInventory.unknownCountries, 1)
  assert.equal(jobs[0].sourceNativeInventory.nonIndia, 1)
})

test('registered Persistent path replays exact captured622-role native inventory and stops on retained403 evidence', async () => {
  const captured = json('current-native-capture.json.gz')
  const key = (url, method, body) => JSON.stringify([url, method, body])
  const grouped = new Map(), reads = new Map()
  for (const { response, rawBody } of captured) {
    assert.equal(createHash('sha256').update(rawBody).digest('hex'), response.sha256)
    const k = key(response.url, response.method, response.requestBody)
    grouped.set(k, [...(grouped.get(k) || []), { response, rawBody }])
  }
  const replay = async (url, options = {}) => {
    const body = !options.body ? null : options.body instanceof FormData ? Object.fromEntries(options.body.entries()) : JSON.parse(options.body)
    const k = key(url, options.method || 'GET', body), index = reads.get(k) || 0
    reads.set(k, index + 1)
    const entry = grouped.get(k)?.[index]
    assert.ok(entry, `Missing captured response for ${url}`)
    if (entry.response.status !== 200) { const error = new Error(`HTTP ${entry.response.status} for ${url}`); error.status = entry.response.status; throw error }
    return entry
  }
  const provider = getScraperCatalog().find(p => p.source === 'persistent')
  const jobs = await createCatalogScraper(provider).run({ requestIntervalMs: 0,
    fetchTextImpl: async (url, options) => { const e = await replay(url, options); return { text: e.rawBody, finalUrl: e.response.finalUrl } },
    fetchJsonImpl: async (url, options) => JSON.parse((await replay(url, options)).rawBody),
  })
  assert.equal(jobs.length, 2)
  assert.deepEqual(jobs.map(j => j.nativePostingId), ['1061575', '1061623'])
  assert.equal(jobs[0].sourceNativeInventory.reportedTotal, 622)
  assert.equal(jobs[0].sourceNativeInventory.indiaFacetCount, 585)
  assert.equal(jobs[0].sourceNativeInventory.indiaRecords, 584)
  assert.equal(jobs[0].sourceNativeInventory.unknownCountries, 3)
  assert.equal(jobs[0].sourceNativeInventory.nonIndia, 38)
  // Seven earlier rows have explicit foreign country records. Their criteria
  // are excluded without altering the retained native403 or India detail reads.
  assert.equal(jobs[0].sourceNativeInventory.detailsSkippedForeign, 7)
  assert.equal(jobs[0].sourceNativeInventory.completeDetails, 2)
  assert.equal(jobs[0].sourceNativeInventory.detailsFetched, 3)
  assert.equal(jobs[0].sourceNativeInventory.detailBodiesFetched, 3)
  assert.equal(jobs[0].sourceNativeInventory.requisitionBodiesFetched, 2)
  assert.equal(jobs[0].sourceNativeInventory.detailsUnattempted, 619)
  assert.equal(jobs[0].sourceNativeInventory.publicFailureStatus, 403)
  assert.equal(jobs[0].sourceNativeInventory.closingStable, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.ok(jobs.every(j => j.postingDate === null && j.requisitionId === null && j.sourceDetailComplete === true && j.lifecycleCleanupAllowed === false))
})

test('native future closing date survives while impossible publication dates remain unknown', () => {
  const detail = nativeDetail()
  detail.jobConfigurationData['Closing Date'] = '2026-12-31'
  detail.jobConfigurationData['Posted On'] = '2026-02-31'
  const job = extractJobDetail(detail)
  assert.equal(job.closingDate, '2026-12-31')
  assert.equal(job.postingDate, null)
})
test('unknown structured requisition attributes remain unresolved instead of becoming object strings', async () => {
  const jobs = await setup({ reqTransform: p => { p.reponseObject.customDetails = { 'Native Qualification': { required: ['A', 'B'] } }; return p } }).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

for (const [name, wrap] of [
  ['hidden attribute', html => `<div hidden>${html}</div>`],
  ['inert container', html => `<div inert>${html}</div>`],
  ['CSS-hidden container', html => `<style>.native-jd { display:none }</style><div class="native-jd">${html}</div>`],
]) test(`hidden native full descriptions cannot establish completeness: ${name}`, async () => {
  const jobs = await setup({ detailTransform: d => { d.jobConfigurationData.Description = wrap(d.jobConfigurationData.Description); d.longDescription = wrap(d.longDescription); return d } }).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})
test('displayed nested foreign location contradicting typed India geography is unresolved', async () => {
  const jobs = await setup({ detailTransform: d => { d.jobConfigurationData.Location = 'Toronto, Ontario, Canada'; return d } }).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.match(readInventoryEvidence(jobs).reason, /geography|location/)
})
test('expired native visible closing date excludes role and retains a partial source result', async () => {
  const jobs = await setup({ detailTransform: d => { d.jobConfigurationData['Closing Date'] = '2025-01-01'; return d } }).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.match(readInventoryEvidence(jobs).reason, /expir/)
})
test('expired bound native endtDate is honored even without a visible closing label', async () => {
  const r = row(); r.endtDate = '2025-01-01'
  const jobs = await setup({ rows: [r] }).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.match(readInventoryEvidence(jobs).reason, /expir/)
})
test('closing enumeration changes to native expiry cannot retain a stale role', async () => {
  const jobs = await setup({ searchTransform: (p, i) => { if (i) p.data.data[0]._source.endtDate = '2025-01-01'; return p } }).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})
test('arbitrary nonempty country labels cannot certify zero India coverage', async () => {
  const r = row(); r.text1 = 'Unknown'; r.jobLocationRecord = [{ country: 'Unknown', city: 'Pune' }]
  const jobs = await setup({ rows: [r], searchTransform: p => { p.data.facets.Location = [{ key: 'Unknown', doc_count: 1 }]; return p } }).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.match(readInventoryEvidence(jobs).reason, /country/)
})
for (const [kind, snippet] of [
  ['anchor', '<a href="https://persistent.wd5.myworkdayjobs.com/External">Careers</a>'],
  ['script', '<script src="https://persistent.wd5.myworkdayjobs.com/External/embed.js"></script>'],
  ['iframe', '<iframe src="https://persistent.wd5.myworkdayjobs.com/External"></iframe>'],
]) test(`additional active ATS ${kind} prevents empty inventory certification`, async () => {
  const jobs = await setup({ rows: [], shellTransform: html => html.replace('</body>', `${snippet}</body>`) }).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.match(readInventoryEvidence(jobs).reason, /additional.*scope|unaccounted/)
})
test('inert ATS template cannot create an active employer scope', async () => {
  const snippet = '<template><a href="https://persistent.wd5.myworkdayjobs.com/External">Careers</a><iframe src="https://persistent.wd5.myworkdayjobs.com/External"></iframe></template>'
  const jobs = await setup({ rows: [], shellTransform: html => html.replace('</body>', `${snippet}</body>`) }).run()
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
})

test('additional ATS on an official handoff document remains unresolved even when the native shell is unchanged', async () => {
  const jobs = await setup({ rows: [], officialTransform: () => ({ finalUrl: 'https://www.persistent.com/careers/', text: '<a href="https://careers.persistent.com/">Persistent jobs</a><a href="https://persistent.wd5.myworkdayjobs.com/External">Other careers</a>' }) }).run()
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.match(readInventoryEvidence(jobs).reason, /additional.*scope|unaccounted/)
})
