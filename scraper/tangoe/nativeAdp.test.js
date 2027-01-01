import assert from 'node:assert/strict'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { BOARD_URL, CAREERS_URL, collectTangoeRequisitions } from './nativeAdp.js'

const publisher = '<html><head><link rel="canonical" href="' + CAREERS_URL + '"></head>'
  + '<body><h1>Join Our Innovative Global Team</h1><a href="' + BOARD_URL + '">Search Careers</a></body></html>'
const clientPath = '/mascsr/default/mdf/recruitment/recruitment.0123456789abcdef.js'
const shell = '<html><head><title>Recruitment</title></head><body><div id="recruitment_root"></div>'
  + '<script>window.cfg={jsFiles:["' + clientPath + '"]};</script></body></html>'
const client = 'JobRequisition:"/v1/job-requisitions";appendQueryStringParam("$skip");appendQueryStringParam("$top");'
const prefix = '/mascsr/default/careercenter/public/events/staffing/v1/'
const listPath = prefix + 'job-requisitions'
const description = '<p>The engineering team maintains reliable applications and builds tools used by support staff.</p>'
const location = (shortName, cityName = '', region = '') => ({
  address: { cityName, countrySubdivisionLevel1: { codeValue: region } }, nameCode: { shortName },
})
const unitedStates = location(' US')
const indianapolis = location(' Indianapolis, IN, US', 'Indianapolis', 'IN')
const bangalore = location(' Bengaluru, KA, IN', 'Bengaluru', 'KA')
const buildRole = (id, nativeLocation) => ({
  itemID: '9200000000000_' + id,
  clientRequisitionID: String(600 + id),
  requisitionTitle: 'Software Engineer ' + id,
  postDate: '2026-12-01T03:04:00',
  requisitionLocations: [nativeLocation],
  workLevelCode: { shortName: 'Full Time' },
  customFieldGroup: {
    stringFields: [{ nameCode: { codeValue: 'ExternalJobID' }, stringValue: String(1000 + id) }],
    dateFields: [{ nameCode: { codeValue: 'PostingDate' }, dateValue: '2026-11-30T16:34Z' }],
    indicatorFields: [{ nameCode: { codeValue: 'InternalPostingFlag' }, indicatorValue: false }],
  },
})
const foreignRoles = [buildRole(1, unitedStates), buildRole(2, indianapolis)]

function transport(roles = foreignRoles, override = () => undefined) {
  const calls = []
  const fetchImpl = async (href, options) => {
    const url = new URL(href)
    assert.equal(options.method, 'GET')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    calls.push(url)
    const respond = (body, mime = 'application/json', status = 200) => {
      const response = new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': mime } })
      Object.defineProperty(response, 'url', { value: href })
      return response
    }
    const edited = override(url, calls, respond)
    if (edited) return edited
    if (href === CAREERS_URL) return respond(publisher, 'text/html')
    if (href === BOARD_URL) return respond(shell, 'text/html')
    if (url.pathname === clientPath) return respond(client, 'application/javascript')
    const board = new URL(BOARD_URL)
    assert.equal(url.origin, board.origin)
    assert.equal(url.searchParams.get('cid'), board.searchParams.get('cid'))
    assert.deepEqual(url.searchParams.getAll('ccId'), [board.searchParams.get('ccId'), board.searchParams.get('ccId')])
    if (url.pathname === prefix + 'content-links/career-center') return respond({
      contentLinks: [{ contentBody: { links: [{ title: 'Tangoe Home Page', href: 'https%3A%2F%2Fwww.tangoe.com%2F' }] } }],
    })
    if (url.pathname === listPath) {
      const start = Number(url.searchParams.get('$skip') || 1)
      const records = roles.slice(start - 1, start - 1 + Number(url.searchParams.get('$top')))
      return respond({ jobRequisitions: records, meta: { startSequence: start, totalNumber: roles.length } })
    }
    const id = url.pathname.slice(listPath.length + 1)
    const role = roles.find(row => row.customFieldGroup.stringFields[0].stringValue === id)
    assert.ok(url.pathname.startsWith(listPath + '/') && role, 'unexpected public route ' + url.pathname)
    return respond({ ...role, requisitionDescription: description })
  }
  return { calls, fetchImpl, requestIntervalMs: 0 }
}

test('Tangoe checks every public role before reporting a scoped zero, including Indianapolis IN', async () => {
  const provider = getScraperCatalog().find(entry => entry.source === 'tangoe')
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.equal(provider.jobsBoardUrl, BOARD_URL)
  const input = transport()
  const jobs = await createCatalogScraper(provider).run(input)
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.nativeBoardReportedTotal, 2)
  assert.deepEqual(jobs.nativeCollectionEvidence.reviewed.map(role => role.countries), [['United States'], ['United States']])
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(input.calls.filter(url => url.pathname === listPath).length, 2)
  assert.equal(input.calls.filter(url => url.pathname.startsWith(listPath + '/')).length, 2)
})

test('Tangoe follows one-based pagination and uses the advertised role identity for India', async () => {
  const roles = Array.from({ length: 11 }, (_, index) => buildRole(index + 1, index === 10 ? bangalore : unitedStates))
  const input = transport(roles)
  const jobs = await collectTangoeRequisitions(input)
  assert.deepEqual(input.calls.filter(url => url.pathname === listPath).map(url => url.searchParams.get('$skip')), [null, '11', null, '11'])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].jobId, '1011')
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].requisitionId, '611')
  assert.equal(jobs[0].postingDate, '2026-11-30T16:34:00.000Z')
  assert.equal(jobs[0].sourceUrl, BOARD_URL + '&jobId=1011')
  assert.match(jobs[0].jobDescription, /engineering team/)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Tangoe holds an unresolved worksite and a conflicting detail instead of verifying zero', async () => {
  const roles = [buildRole(1, location(' Remote')), buildRole(2, unitedStates)]
  const input = transport(roles, (url, calls, respond) => url.pathname === listPath + '/1002'
    && respond({ ...roles[1], requisitionLocations: [bangalore], requisitionDescription: description }))
  const jobs = await collectTangoeRequisitions(input)
  assert.equal(jobs.length, 0)
  assert.deepEqual(jobs.nativeCollectionEvidence.held.map(role => role.id), ['1001', '1002'])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('Tangoe rejects a changing closing roster', async () => {
  const input = transport(foreignRoles, (url, calls, respond) => url.pathname === listPath
    && calls.filter(request => request.pathname === listPath).length === 2
    && respond({ jobRequisitions: [foreignRoles[0]], meta: { totalNumber: 1, startSequence: 1 } }))
  await assert.rejects(collectTangoeRequisitions(input), /roster changed during collection/)
})
