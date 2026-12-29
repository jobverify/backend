import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'
import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'
import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { nativeCountryName, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { literalRecruitmentPageData } from '../../scraper-support/utils/recruitmentPageData.js'
import { findExplicitNativeClosure } from '../../scraper-support/utils/sourceAvailability.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'

const source = 'ocbc', company = 'OCBC', employer = 'OCBC Malaysia', tenant = 'ocbc', site = 'External'
const careers = 'https://www.ocbc.com.my/group/careers', boardOrigin = 'https://ocbc.wd102.myworkdayjobs.com'
const canonicalBoard = `${boardOrigin}/${site}`, nativePrefix = `${boardOrigin}/wday/cxs/${tenant}/${site}`
const pageSize = 20, accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const challengeTitle = /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)\b/i

const need = (condition, message) => {
  if (!condition) throw Object.assign(Error(`OCBC Malaysia: ${message}`), {
    softFailure: true, abortRetries: true, failureKind: 'parser_or_contract_error', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}

export function explicitMalaysiaBoard(html) {
  const doc = readVisibleNativeDocument(html, { strict: true })
  const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  need(canonicals.length === 1 && canonicals[0].attrs.href === careers && !doc.nodes(node => node.tag === 'base').length
    && activeHead(html).titles.includes('Opportunities Available - Careers | OCBC Bank Malaysia'), 'exact employer Careers identity missing')
  const links = doc.nodes(node => node.tag === 'a' && node.attrs.href && doc.text(node) === 'View all OCBC jobs')
  need(links.length === 1, 'exact public jobs declaration missing')
  const board = new URL(links[0].attrs.href, careers)
  const entity = board.searchParams.get('Entity')
  need(board.href === `${canonicalBoard}?Entity=${entity}` && /^[a-f0-9]{32}$/.test(entity ?? ''), 'employer-declared Entity route changed')
  return { board: board.href, entity }
}

export function verifyMalaysiaBoard(html) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const config = literalRecruitmentPageData(doc, 'workday')?.config
  need(canonical.length === 1 && canonical[0].attrs.href === canonicalBoard && config?.tenant === tenant && config?.siteId === site,
    'public Workday tenant and site unverified')
}

function identifyRow(row) {
  const ids = Array.isArray(row?.bulletFields) ? row.bulletFields.filter(value => /^JR\d+$/.test(value)) : []
  const path = typeof row?.externalPath === 'string' && /^[a-zA-Z0-9/_%,.()'~-]+$/.test(row.externalPath) ? row.externalPath : ''
  const pathIdentity = /_(JR\d+)(?:-[1-9]\d*)?$/.exec(path)?.[1]
  need(ids.length === 1 && row.bulletFields.includes(employer) && typeof row.title === 'string' && row.title.trim()
    && path.startsWith('/job/') && !path.includes('//') && !path.includes('..') && pathIdentity === ids[0], 'native role identity or exact employer changed')
  return ids[0]
}

function inspectDetail(payload, listing, countryFacets) {
  const id = identifyRow(listing), detail = payload?.jobPostingInfo
  need(detail?.jobReqId === id && detail.title === listing.title && detail.jobPostingSiteId === site
    && detail.externalUrl === canonicalBoard + listing.externalPath && detail.posted === true,
  'exact native detail role identity changed')
  const countryRecord = detail.jobRequisitionLocation?.country, country = nativeCountryName(countryRecord?.alpha2Code)
  const authored = countryFacets.find(facet => facet.id === countryRecord?.id && facet.descriptor === country)
  const labels = [detail.location, ...(Array.isArray(detail.additionalLocations) ? detail.additionalLocations : [])]
  const conflict = labels.map(nativeLocationCountryName).some(value => value && value !== country)
  const countryProof = authored && country && countryRecord.descriptor === country && !conflict
    ? { country, countryId: countryRecord.id, alpha2Code: countryRecord.alpha2Code, worksite: detail.jobRequisitionLocation.descriptor } : null
  return { id, listing, detail, countryProof }
}

function indiaJob(record, observedAt) {
  const { detail, countryProof } = record
  if (countryProof?.country !== 'India' || detail.canApply !== true || typeof detail.jobDescription !== 'string') return null
  const doc = readVisibleNativeDocument(detail.jobDescription, { strict: true }), description = doc.text(doc.nodes(node => node.tag === 'root')[0])
  if (!hasSourceDescription({ sourceDescription: description }) || findExplicitNativeClosure([description])) return null
  return { source, company, title: detail.title, jobId: detail.jobPostingId || record.listing.externalPath, requisitionId: record.id, nativeLegalEmployer: employer,
    companyCareerPage: careers, sourceUrl: detail.externalUrl, applyUrl: detail.externalUrl, link: detail.externalUrl,
    country: 'India', city: null, location: countryProof.worksite || 'India', employmentType: detail.timeType || null,
    jobDescription: description, sourceDescription: description, postingDate: null, closingDate: null,
    sourceDetailComplete: true, sourceScopeComplete: false, sourceListingComplete: false, lifecycleCleanupAllowed: false, scrapedAt: observedAt }
}

export async function run({ fetchImpl = globalThis.fetch, signal, requestIntervalMs = 250, onAudit, fetchJson, fetchText, fetchPage } = {}) {
  need(fetchJson === undefined && fetchText === undefined && fetchPage === undefined, 'original public HTTP responses required')
  need(Number.isSafeInteger(requestIntervalMs) && requestIntervalMs >= 0, 'invalid native request interval')
  const receipts = [], observedAt = new Date().toISOString()
  let lastRead = 0
  const read = async (url, kind, input) => {
    signal?.throwIfAborted()
    const wait = requestIntervalMs - (Date.now() - lastRead)
    if (wait > 0) await delay(wait, undefined, { signal })
    lastRead = Date.now()
    const method = input ? 'POST' : 'GET', body = input ? JSON.stringify(input) : undefined
    const receipt = { url, method, input: input ?? null }
    receipts.push(receipt)
    const failure = (message, failureKind) => Object.assign(Error(`OCBC Malaysia: ${message}`), {
      status: receipt.status, httpStatus: receipt.status, requestedUrl: url, responseUrl: receipt.finalUrl,
      failureKind, softFailure: true, abortRetries: true, upstreamOutage: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    })
    const packet = await boundedDeclaredPublicRead(url, { signal, timeoutMs: 20000, request: { method, ...(body ? { body } : {}) },
      overflowError: Error('OCBC public response size limit exceeded'), fetchImpl: async (address, request) => {
        const headers = kind === 'html' ? { Accept: 'text/html,application/xhtml+xml' }
          : { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) }
        const response = await fetchImpl(address, { ...request, headers, credentials: 'omit' })
        Object.assign(receipt, { status: response.status, finalUrl: response.url, mime: response.headers.get('content-type') })
        const blocked = isHttpAccessChallenge(response) || accessStatuses.has(response.status)
        if (blocked || response.status !== 200 || response.url !== url) {
          await disposeResponseBody(response, { signal: request.signal, bestEffort: true })
          throw failure(`public HTTP ${response.status} at ${url}`, blocked ? 'blocked_or_access_denied' : 'upstream_unavailable')
        }
        return response
      },
    })
    const bytes = Buffer.from(packet.bodyBase64, 'base64'), text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    Object.assign(receipt, { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
    if (/^text\/html\b/i.test(receipt.mime ?? '') && activeHead(text).titles.some(title => challengeTitle.test(title.trim()))) {
      throw failure(`active public access challenge at ${url}`, 'blocked_or_access_denied')
    }
    if (kind === 'html') {
      need(/^text\/html\b/i.test(receipt.mime ?? ''), 'active public Workday HTML unavailable')
      return text
    }
    need(/^application\/json\b/i.test(receipt.mime ?? ''), 'public Workday JSON unavailable')
    try { return JSON.parse(text) } catch { need(false, 'public Workday JSON invalid') }
  }
  const enumerate = async appliedFacets => {
    const rows = new Map()
    let first
    for (let offset = 0; ; offset += pageSize) {
      const data = await read(`${nativePrefix}/jobs`, 'json', { appliedFacets, limit: pageSize, offset, searchText: '' })
      first ??= data
      need(data.userAuthenticated === false && Number.isSafeInteger(first.total) && first.total >= 0
        && (data.total === first.total || offset > 0 && data.total === 0)
        && Array.isArray(data.jobPostings) && data.jobPostings.length === Math.min(pageSize, first.total - offset),
      'anonymous published page or first-page total changed')
      for (const row of data.jobPostings) {
        identifyRow(row)
        need(!rows.has(row.externalPath), 'duplicate native posting path')
        rows.set(row.externalPath, row)
      }
      if (rows.size === first.total) return { rows, first }
    }
  }
  const snapshot = async () => {
    const declared = explicitMalaysiaBoard(await read(careers, 'html'))
    verifyMalaysiaBoard(await read(declared.board, 'html'))
    const entity = { Entity: [declared.entity] }, all = await enumerate(entity)
    const byEntity = all.first.facets?.find(facet => facet.facetParameter === 'Entity')?.values?.filter(row => row.id === declared.entity && row.descriptor === employer)
    need(byEntity?.length === 1 && byEntity[0].count === all.rows.size, 'native Entity facet and complete roster disagree')
    const countries = all.first.facets?.find(facet => facet.facetParameter === 'Country')?.values
    need(Array.isArray(countries) && countries.every(row => /^[a-f0-9]{32}$/.test(row.id) && typeof row.descriptor === 'string'), 'named native Country facets unavailable')
    const malaysia = countries.filter(row => row.descriptor === 'Malaysia')
    need(malaysia.length === 1, 'unique Malaysia Country facet unavailable')
    const named = await enumerate({ ...entity, Country: [malaysia[0].id] })
    need(named.rows.size === malaysia[0].count && [...named.rows].every(([id, row]) => isDeepStrictEqual(row, all.rows.get(id))),
      'Malaysia Country membership and Entity rows disagree')
    const details = new Map()
    for (const [id, row] of all.rows) if (!named.rows.has(id)) {
      details.set(id, inspectDetail(await read(nativePrefix + row.externalPath, 'json'), row, countries))
    }
    return { ...declared, countryFacet: malaysia[0], countries, all: all.rows, named: named.rows, details }
  }
  const opening = await snapshot(), closing = await snapshot()
  const pairedRosters = opening.board === closing.board && isDeepStrictEqual(opening.all, closing.all) && isDeepStrictEqual(opening.named, closing.named)
    && isDeepStrictEqual(opening.countries, closing.countries)
  const paired = pairedRosters && isDeepStrictEqual(opening.details, closing.details)
  const qualified = pairedRosters ? [...opening.details].map(([path, detail]) =>
    detail.countryProof && isDeepStrictEqual(detail, closing.details.get(path)) ? detail : null).filter(Boolean) : []
  const qualifiedIds = new Set(qualified.map(detail => detail.listing.externalPath))
  const jobs = qualified.map(detail => indiaJob(detail, observedAt)).filter(Boolean)
  const observation = { source, recordKind: 'vacancy-rows', observedRecordCount: opening.all.size, observedVacancyCount: opening.all.size,
    companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false }
  const audit = { ...observation, opening, closing, paired, pairedRosters, receipts, publishedEntityCount: pairedRosters ? opening.all.size : null,
    publishedMalaysiaCountryFacetCount: pairedRosters ? opening.named.size : null,
    additionalMalaysiaDetails: qualified.filter(role => role.countryProof.country === 'Malaysia'),
    heldWithoutCountry: [...opening.details.values()].filter(row => !qualifiedIds.has(row.listing.externalPath)), lifecycleCleanupAllowed: false }
  attachSourceObservationEvidence(jobs, observation)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
  onAudit?.(structuredClone(audit))
  signal?.throwIfAborted()
  return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: opening.board, firstParty: true, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: receipts.length, reportedTotal: null, indiaFacetCount: null,
    verifiedAt: observedAt, reason: paired ? 'published-ocbc-malaysia-entity-and-country-reconciled-broader-coverage-unverified' : 'ocbc-malaysia-closing-scope-changed' })
}
