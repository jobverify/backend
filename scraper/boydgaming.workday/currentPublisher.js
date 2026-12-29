import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { countryName, nodeText, normalizeText, plainHTML, postingDate } from '../../scraper-support/native-sources/jobPostingData.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const source = 'boydgaming'
export const company = 'Boyd Gaming'
export const board = 'https://careers.smartrecruiters.com/BoydGaming'
export const api = 'https://api.smartrecruiters.com/v1/companies/BoydGaming/postings'
export const listing = offset => `${api}?offset=${offset}&limit=100`
export const india = `${listing(0)}&country=in`

const pageSize = 100
const maxPages = 24
const detailLimit = 32
const idPattern = /^\d{1,24}$/
const identity = row => row.company?.identifier === 'BoydGaming' && row.company?.name === company
const invalid = message => firstPartyFailure(source, message, { failureKind: 'surface_drift_or_fail_closed' })

function checkBoard(html) {
  if (/Incapsula incident ID|<title>Just a moment|cf-chl|<title>Access Denied/i.test(html)) {
    throw firstPartyFailure(source, 'Public board returned an access interstitial', { failureKind: 'blocked_or_access_denied' })
  }
  const document = readNativeDocument(html)
  const titles = document.nodes(node => node.tag === 'title').map(nodeText)
  if (titles.length !== 1 || titles[0] !== 'Careers at Boyd Gaming'
    || !/\bBoyd Gaming Corporation\b/.test(plainHTML(html))) {
    throw invalid('Exact public board publisher changed')
  }
}

function locationCountry(location) {
  const country = countryName(location?.country)
  const rendered = normalizeText(location?.fullLocation).split(',').at(-1)?.trim()
  return country && (!rendered || countryName(rendered) === country) ? country : null
}

function locationSignature(location) {
  return [location?.country, location?.fullLocation, location?.city, location?.region,
    location?.address, location?.postalCode, location?.remote, location?.hybrid]
}

const fingerprint = row => JSON.stringify([row.name, row.uuid, row.ref, row.releasedDate, locationSignature(row.location)])

function parsePage(body, offset) {
  let model
  try { model = JSON.parse(body) } catch { throw invalid('Public posting page is not JSON') }
  if (model?.offset !== offset || model?.limit !== pageSize || !Number.isSafeInteger(model?.totalFound)
    || model.totalFound < offset || !Array.isArray(model.content)
    || model.content.length !== Math.min(pageSize, model.totalFound - offset)
    || model.error || model.success === false || model.ok === false || model.status === 'error') {
    throw invalid('Public posting pagination or row count changed')
  }
  if (model.content.some(row => typeof row?.id !== 'string' || !idPattern.test(row.id)
    || typeof row.name !== 'string' || !normalizeText(row.name) || !identity(row) || row.ref !== `${api}/${row.id}`)) {
    throw invalid('Public posting identity or owner changed')
  }
  return model
}

async function readRoster(reader) {
  const rows = new Map()
  let expectedTotal
  for (let pageIndex = 0; pageIndex < maxPages; pageIndex++) {
    const offset = pageIndex * pageSize
    const url = listing(offset)
    reader.allow(url, 'json')
    const page = parsePage((await reader.read(url)).body, offset)
    expectedTotal ??= page.totalFound
    if (expectedTotal !== page.totalFound) throw invalid('Public posting total changed between pages')
    for (const row of page.content) {
      if (rows.has(row.id)) throw invalid('Public posting ID repeats across pages')
      rows.set(row.id, row)
    }
    if (rows.size === expectedTotal) return rows
  }
  throw invalid('Public posting pagination exceeded the bounded source window')
}

function checkIndiaFacet(rows, facet) {
  const matches = [...rows.values()].filter(row => locationCountry(row.location) === 'India')
  const unique = new Set(facet.content.map(row => row.id))
  return facet.totalFound === matches.length && unique.size === facet.content.length
    && facet.content.every(row => rows.has(row.id) && locationCountry(row.location) === 'India'
      && fingerprint(rows.get(row.id)) === fingerprint(row))
}

function postingUrl(value, id) {
  if (!URL.canParse(value)) return null
  const url = new URL(value)
  return url.origin === 'https://jobs.smartrecruiters.com' && !url.username && !url.password && !url.hash
    && (!url.search || url.search === '?oga=true')
    && new RegExp(`^/BoydGaming/${id}-[a-z0-9-]+$`, 'i').test(url.pathname) ? url.href : null
}

async function readDetail(reader, row) {
  reader.allow(row.ref, 'json')
  let detail
  try { detail = JSON.parse((await reader.read(row.ref)).body) } catch (error) {
    if (error instanceof SyntaxError) throw invalid('Public posting detail is not JSON')
    throw error
  }
  if (detail?.id !== row.id || detail.name !== row.name || !identity(detail) || detail.active !== true
    || (row.uuid && detail.uuid !== row.uuid)
    || JSON.stringify(locationSignature(detail.location)) !== JSON.stringify(locationSignature(row.location))) return null
  const sections = detail.jobAd?.sections
  if (typeof sections?.jobDescription?.text !== 'string') return null
  const description = plainHTML(sections?.jobDescription?.text)
  if (!description) return null
  const qualifications = plainHTML(sections?.qualifications?.text)
  return { detail, description, qualifications }
}

// A foreign posting flagged remote requires authorship evidence of an on-site
// assignment to qualify its street address as the actual worksite.
function onSiteDuties(location, detail) {
  if (!detail || !normalizeText(location.address) || !normalizeText(location.city)) return false
  const { description, qualifications } = detail
  return (/\bserv(?:e|ing) food and beverages\b/i.test(description) && /\bthroughout the restaurant\b/i.test(qualifications))
    || (/\bperform repairs and maintenance on HVAC systems\b/i.test(description) && /\bthroughout assigned shifts\b/i.test(qualifications))
    || (/\baccept payments from restaurant guests\b/i.test(description) && /\bcirculate through restaurant\b/i.test(description))
    || /\b(?:must work|is required to work) on[ -]site\b/i.test(description)
}

function buildIndiaJob(row, proof, checkedAt) {
  const { detail, description, qualifications } = proof
  const sourceUrl = postingUrl(detail.postingUrl, row.id)
  if (!sourceUrl) return null
  const criteria = [description, qualifications, plainHTML(detail.jobAd?.sections?.additionalInformation?.text)].filter(Boolean).join('\n\n')
  const location = normalizeText(row.location.fullLocation) || [row.location.city, row.location.region, 'India'].filter(Boolean).join(', ')
  return {
    title: detail.name, company, source, jobId: row.id, requisitionId: detail.refNumber || null,
    sourceUrl, applyUrl: postingUrl(detail.applyUrl, row.id) || sourceUrl,
    location, locations: [location], country: 'India', city: row.location.city || null, state: row.location.region || null,
    employmentType: detail.typeOfEmployment?.label ?? null, department: detail.department?.label ?? null,
    experienceRequired: detail.experienceLevel?.label ?? null,
    postingDate: postingDate(detail.releasedDate), jobDescription: criteria, sourceDescription: criteria, scrapedAt: checkedAt,
    sourceDetailComplete: true, sourceScopeComplete: false, sourceListingComplete: false, lifecycleCleanupAllowed: false,
  }
}

export async function runCurrentBoydGaming(options = {}) {
  const admitted = [[board, 'html'], [india, 'json']]
  const reader = createCurrentNativeReader(options, { source, admitted, requestLimit: maxPages * 2 + detailLimit + 4,
    learnedURL(url, kind) {
      if (kind !== 'json' || !url.startsWith(api)) return false
      if (url.startsWith(`${api}/`)) return idPattern.test(url.slice(api.length + 1))
      const offset = Number(new URL(url).searchParams.get('offset'))
      return Number.isSafeInteger(offset) && offset >= 0 && offset < maxPages * pageSize
        && offset % pageSize === 0 && listing(offset) === url
    },
  })
  const audit = { source, sourceScopeComplete: false, lifecycleCleanupAllowed: false, matchedRoster: false,
    matchedIndiaFacet: false, observedNativeRecords: 0, resolvedForeign: 0, heldIds: [] }
  try {
    checkBoard((await reader.read(board)).body)
    const opening = await readRoster(reader)
    const openingIndia = parsePage((await reader.read(india)).body, 0)
    const closing = await readRoster(reader)
    const closingIndia = parsePage((await reader.read(india)).body, 0)
    checkBoard((await reader.read(board)).body)
    audit.observedNativeRecords = new Set([...opening.keys(), ...closing.keys()]).size
    audit.matchedRoster = opening.size === closing.size && [...opening].every(([id, row]) =>
      closing.has(id) && fingerprint(row) === fingerprint(closing.get(id)))
    audit.matchedIndiaFacet = checkIndiaFacet(opening, openingIndia) && checkIndiaFacet(closing, closingIndia)

    const checkedAt = new Date().toISOString()
    const jobs = []
    let detailReads = 0
    if (audit.matchedRoster && audit.matchedIndiaFacet) {
      for (const row of opening.values()) {
        const country = locationCountry(row.location)
        const location = row.location
        if (!country || typeof location.remote !== 'boolean' || (location.hybrid != null && typeof location.hybrid !== 'boolean')) {
          audit.heldIds.push(row.id)
          continue
        }
        if (country !== 'India' && !location.remote && location.hybrid !== true) { audit.resolvedForeign++; continue }
        if (detailReads >= detailLimit) { audit.heldIds.push(row.id); continue }
        detailReads++
        const proof = await readDetail(reader, row)
        if (country === 'India') {
          const job = proof && buildIndiaJob(row, proof, checkedAt)
          if (job) { jobs.push(job); continue }
        } else if (onSiteDuties(location, proof)) { audit.resolvedForeign++; continue }
        audit.heldIds.push(row.id)
      }
    }
    const listingComplete = audit.matchedRoster && audit.matchedIndiaFacet && audit.heldIds.length === 0
    const status = listingComplete ? jobs.length ? 'complete-inventory' : 'verified-empty' : 'coverage-gap'
    Object.assign(audit, reader.stats(), { configuredIndiaCount: listingComplete ? jobs.length : null })
    attachSourceObservationEvidence(jobs, { source, recordKind: 'vacancy-rows', sourceScopeComplete: false,
      observedRecordCount: audit.observedNativeRecords, observedVacancyCount: audit.observedNativeRecords })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    return attachInventoryEvidence(jobs, { status, surface: india, firstParty: true, listingComplete,
      pagesFetched: audit.requests, reportedTotal: null, indiaFacetCount: listingComplete ? jobs.length : null,
      verifiedAt: checkedAt, lifecycleCleanupAllowed: false, reason: listingComplete
        ? 'paired-native-boyd-gaming-roster-and-india-facet-reconciled'
        : 'boyd-gaming-native-roster-india-facet-or-physical-worksite-unresolved' })
  } catch (error) {
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      error.nativeCollectionEvidence = { ...audit, ...reader.stats() }
    }
    throw error
  } finally {
    reader.close()
  }
}
