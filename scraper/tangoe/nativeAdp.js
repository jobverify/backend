import { nativeCountryName, nativeDate } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const CAREERS_URL = 'https://www.tangoe.com/careers/'
const origin = 'https://workforcenow.adp.com'
const portalPath = '/mascsr/default/mdf/recruitment/'
const tenant = '8fe93d67-5db8-4388-b0f6-e02a189fed78'
const center = '19000101_000001'
export const BOARD_URL = origin + portalPath + 'recruitment.html?lang=en_US&cid=' + tenant + '&ccId=' + center + '&selectedMenuKey=CareerCenter'
const api = origin + '/mascsr/default/careercenter/public/events/staffing/v1/'
const requisitions = api + 'job-requisitions'
const contentLinks = api + 'content-links/career-center'
const pageSize = 10
const maxRecords = 65

const need = (ok, message) => {
  if (!ok) throw new Error('Tangoe public careers: ' + message)
}
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right)
const text = value => typeof value === 'string' ? value.trim() : ''

function requireHandoff(html) {
  const doc = readNativeDocument(html)
  const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const handoffs = doc.nodes(node => node.tag === 'a' && /^(?:search careers|search jobs|view (?:all )?(?:jobs|open roles))$/i.test(doc.text(node)))
  need(!doc.nodes(node => node.tag === 'base').length && canonicals.length === 1 && canonicals[0].attrs.href === CAREERS_URL
    && doc.nodes(node => node.tag === 'h1' && doc.text(node) === 'Join Our Innovative Global Team').length === 1
    && handoffs.length > 0 && handoffs.every(node => node.attrs.href === BOARD_URL), 'corporate employer or careers handoff changed')
}

function declaredClient(shell) {
  const doc = readNativeDocument(shell)
  need(same(activeHead(shell).titles, ['Recruitment'])
    && doc.nodes(node => node.attrs.id === 'recruitment_root').length === 1
    && !doc.nodes(node => node.tag === 'base').length, 'ADP recruitment page identity changed')
  const paths = doc.nodes(node => node.tag === 'script' && !node.attrs.src).flatMap(node => {
    const files = /\bjsFiles:\s*\[([^\]]+)\]/.exec(node.raw || '')?.[1]
    return [...(files || '').matchAll(/['"](\/mascsr\/default\/mdf\/recruitment\/recruitment\.[a-f0-9]{16}\.js)['"]/g)].map(match => match[1])
  })
  need(paths.length === 1, 'active ADP recruiter client is missing or ambiguous')
  return origin + paths[0]
}

function verifyPortalEmployer(data) {
  need(Array.isArray(data?.contentLinks), 'career center identity links are missing')
  const home = data.contentLinks.flatMap(card => Array.isArray(card.contentBody?.links) ? card.contentBody.links : [])
    .filter(link => link.title === 'Tangoe Home Page')
  need(home.length === 1 && typeof home[0].href === 'string'
    && decodeURIComponent(home[0].href) === 'https://www.tangoe.com/', 'the ADP career center no longer identifies Tangoe')
}

function field(row, group, code, value) {
  const entries = row?.customFieldGroup?.[group]
  const matches = Array.isArray(entries) ? entries.filter(entry => entry.nameCode?.codeValue === code) : []
  return matches.length === 1 ? matches[0][value] : null
}

function nativeLocation(place) {
  const label = text(place?.nameCode?.shortName)
  const address = place?.address
  const city = text(address?.cityName)
  const region = text(address?.countrySubdivisionLevel1?.codeValue)
  const parts = label.split(',').map(part => part.trim())
  // ADP's display model uses a country by itself or after the structured city
  // and subdivision. The middle IN on an Indianapolis posting is a state.
  const countryLabel = parts.length === 1 && !city && !region ? parts[0]
    : parts.length === 3 && city && region && parts[0] === city && parts[1] === region ? parts[2] : null
  const labelled = nativeCountryName(countryLabel)
  const countryValue = text(address?.countryCode?.codeValue ?? address?.countryCode)
  const structured = nativeCountryName(countryValue)
  const conflict = countryValue && (!structured || labelled && structured !== labelled)
  const country = address && !conflict ? structured || labelled : null
  return { label, city, region, country }
}

function requisitionIdentity(row) {
  const publicId = field(row, 'stringFields', 'ExternalJobID', 'stringValue')
  const originalDate = field(row, 'dateFields', 'PostingDate', 'dateValue')
  const title = text(row?.requisitionTitle)
  need(/^\d{1,60}(?:[_:][A-Za-z0-9_-]{1,40})?$/.test(row?.itemID || '')
    && /^\d{1,12}$/.test(publicId || '') && text(row.clientRequisitionID) && title
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(row.postDate || '')
    && typeof originalDate === 'string' && originalDate.endsWith('Z')
    && field(row, 'indicatorFields', 'InternalPostingFlag', 'indicatorValue') === false,
  'external requisition identity or publication fields changed')
  const published = nativeDate(originalDate.replace(/(T\d{2}:\d{2})Z$/, '$1:00Z'), { required: true })
  const locations = Array.isArray(row.requisitionLocations) ? row.requisitionLocations.map(nativeLocation) : []
  return { itemID: row.itemID, req: row.clientRequisitionID, publicId, title, postDate: row.postDate,
    originalDate, published: published.iso, locations, employmentType: text(row.workLevelCode?.shortName) || null }
}

const unique = rows => ['itemID', 'publicId', 'req'].every(key => new Set(rows.map(row => row[key])).size === rows.length)

export async function collectTangoeRequisitions({ fetchImpl, signal, requestIntervalMs } = {}) {
  const allowed = new Set([CAREERS_URL, BOARD_URL])
  const reader = createBoundedPublicCareerTransport({
    source: 'tangoe', fetchImpl, signal, requestIntervalMs,
    allowedURL: (url, method) => method === 'GET' && allowed.has(url),
  })
  const apiRead = async (endpoint, extra = []) => {
    const query = new URLSearchParams([['cid', tenant], ['timeStamp', String(Date.now())], ['ccId', center],
      ['lang', 'en_US'], ['ccId', center], ['locale', 'en_US'], ...extra])
    const url = endpoint + '?' + query
    allowed.add(url)
    return reader.fetchJson(url)
  }
  const roster = async () => {
    const rows = []
    let pages = 0
    let total = null
    do {
      const start = rows.length + 1
      const pagination = start === 1 ? [] : [['$skip', String(start)]]
      const payload = await apiRead(requisitions, [...pagination, ['$top', String(pageSize)]])
      const count = payload?.meta?.totalNumber
      need(Number.isSafeInteger(count) && count >= 0 && count <= maxRecords && (total === null || total === count)
        && payload.meta.startSequence === start && Array.isArray(payload.jobRequisitions)
        && payload.jobRequisitions.length === Math.min(pageSize, count - rows.length), 'requisition page or reported total changed')
      rows.push(...payload.jobRequisitions.map(requisitionIdentity))
      total = count
      pages++
    } while (rows.length < total)
    need(unique(rows), 'duplicate native requisition identity')
    return { rows, pages }
  }

  try {
    requireHandoff(await reader.fetchText(CAREERS_URL))
    const clientURL = declaredClient(await reader.fetchText(BOARD_URL))
    allowed.add(clientURL)
    const client = await reader.fetchScript(clientURL)
    need(client.includes('JobRequisition:"/v1/job-requisitions"') && client.includes('appendQueryStringParam("$skip"')
      && client.includes('appendQueryStringParam("$top"'), 'public ADP listing or pagination contract changed')
    verifyPortalEmployer(await apiRead(contentLinks))
    const opening = await roster()
    const jobs = [], held = [], reviewed = []
    for (const card of opening.rows) {
      const body = await apiRead(requisitions + '/' + card.publicId)
      let role, description
      try {
        role = requisitionIdentity(body)
        need(same(card, role), 'detail differs from the public requisition card')
        description = extractActiveDescription(body.requisitionDescription)
        need(role.locations.length && role.locations.every(worksite => worksite.country) && description,
          'explicit worksite or full public description unavailable')
      } catch (error) {
        held.push({ id: card.publicId, title: card.title, reason: error.message })
        continue
      }
      const countries = [...new Set(role.locations.map(worksite => worksite.country))]
      reviewed.push({ id: role.publicId, requisitionId: role.req, title: role.title, countries, postingDate: role.published })
      const india = role.locations.filter(worksite => worksite.country === 'India')
      if (!india.length) continue
      const url = BOARD_URL + '&jobId=' + role.publicId
      jobs.push({
        source: 'tangoe', company: 'Tangoe', title: role.title, jobId: role.publicId, requisitionId: role.req, country: 'India',
        location: india.map(worksite => worksite.label).join(' / '), city: india[0].city || null, employmentType: role.employmentType,
        sourceUrl: url, link: url, applyUrl: url, sourceApplicationEvidence: { advertisedRoleURL: url, applicationVisited: false },
        postingDate: role.published, sourceNativePostingDate: role.originalDate, sourcePostingDateIsExact: true,
        jobDescription: description, sourceDescription: description, sourceDetailComplete: true, sourceScopeComplete: false,
        lifecycleCleanupAllowed: false, scrapedAt: new Date().toISOString(),
      })
    }
    need(same(opening, await roster()), 'public requisition roster changed during collection')
    requireHandoff(await reader.fetchText(CAREERS_URL))
    reader.signal.throwIfAborted()
    const complete = held.length === 0
    for (const job of jobs) job.sourceListingComplete = complete
    attachSourceObservationEvidence(jobs, {
      source: 'tangoe', recordKind: 'vacancy-rows', observedRecordCount: opening.rows.length,
      observedVacancyCount: opening.rows.length, sourceScopeComplete: false,
    })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
      ...jobs.nativeCollectionEvidence, reviewed, held, configuredInventoryComplete: complete,
      nativeBoardReportedTotal: opening.rows.length, verifiedIndiaRoles: complete ? jobs.length : null,
      lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(jobs, {
      status: complete ? jobs.length ? 'complete-inventory' : 'verified-empty' : 'coverage-gap',
      surface: BOARD_URL, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false,
      pagesFetched: opening.pages * 2, reportedTotal: complete ? jobs.length ? opening.rows.length : 0 : null,
      indiaFacetCount: complete ? jobs.length : null, verifiedAt: new Date().toISOString(),
      reason: complete ? 'reconciled-unfiltered-Tangoe-ADP-board-and-public-requisition-details' : 'public-detail-or-worksite-held',
    })
  } finally {
    reader.close()
  }
}
