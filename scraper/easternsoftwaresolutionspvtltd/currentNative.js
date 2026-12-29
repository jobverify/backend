import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { decodeNativeEntities } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { getValidIndiaCityForJob } from '../../src/utils/publicJobLocationScope.js'

import { EASTERN_SOFTWARE_SOLUTIONS_PVT_LTD_CATALOG as provider } from './catalog.js'
import { verifyEssCareers, verifyEssHomepage, verifyEssRole } from './currentPublisher.js'

const { source, companyName, homepageUrl, companyCareerPage } = provider
export const ESS_NATIVE_LISTING_URL = provider.nativeListingUrl
const rolePattern = /^https:\/\/essindia\.com\/careers\/[a-z0-9]+(?:-[a-z0-9]+)*$/
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
const challengeTitle = /<title\b[^>]*>\s*(?:Just a moment|Vercel Security Checkpoint|Access denied|Forbidden|Attention required|Verify you are human)/i
const accessPath = /\/(?:authwall|checkpoint|login|signin|sso)(?:[/?#]|$)/i
const nativeFields = ['id', 'slug', 'status', 'title', 'location', 'department', 'type', 'experience', 'description', 'aboutText', 'createdAt', 'updatedAt']
const criteriaLists = { responsibilities: 'Responsibilities', requirements: 'Requirements', niceToHave: 'Preferred qualifications', whatWeOffer: 'What We Offer' }
const clean = value => decodeNativeEntities(value).replace(/\s+/g, ' ').trim()
const fail = (message, fields = {}) => firstPartyFailure(source, message, {
  failureKind: 'surface_drift_or_fail_closed', sourceScopeComplete: false, incompleteScope: true, ...fields,
})
const roleURL = role => `${companyCareerPage}/${role.slug}`

function checkAccess({ status, headers }, body) {
  if ([401, 403, 406, 429, 451].includes(status) || accessPath.test(headers.location ?? '')
    || ['cf-mitigated', 'x-amzn-waf-action', 'x-vercel-mitigated'].some(header => /challenge|block/i.test(headers[header] ?? ''))
    || challengeTitle.test(body)) {
    throw fail('The ESS publisher returned a terminal access response', { failureKind: 'blocked_or_access_denied', status })
  }
}

async function readNativeListing(fetchImpl, signal) {
  const response = await boundedDeclaredPublicGet(ESS_NATIVE_LISTING_URL, {
    fetchImpl: (url, init) => fetchImpl(url, { ...init, credentials: 'omit', cache: 'no-store',
      headers: { ...init.headers, Accept: 'application/json' } }),
    overflowError: fail('The ESS native listing exceeded its byte budget'), signal,
  })
  const bytes = Buffer.from(response.bodyBase64, 'base64')
  checkAccess(response, bytes.subarray(0, 32768).toString('utf8'))
  if (response.status !== 200 || response.url !== ESS_NATIVE_LISTING_URL || !/^application\/json\b/i.test(response.headers['content-type'] ?? '')) {
    throw fail('The declared ESS native listing status, URL or MIME changed', { status: response.status })
  }
  let native
  try { native = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) }
  catch { throw fail('The ESS native listing encoding or JSON changed') }
  if (!Array.isArray(native) || native.length > 80) throw fail('The native ESS roster is unavailable or exceeds its published read budget')
  const records = native.map(record => {
    if (!record || !nativeFields.every(field => typeof record[field] === 'string' && clean(record[field]))
      || !uuid.test(record.id) || record.status !== 'active' || !rolePattern.test(roleURL(record))
      || !Object.keys(criteriaLists).every(field => Array.isArray(record[field]) && record[field].every(item => typeof item === 'string' && clean(item)))
      || !record.requirements.length || !record.responsibilities.length) throw fail('An ESS native role lost its active identity or full criteria')
    return Object.fromEntries([...nativeFields, ...Object.keys(criteriaLists)].map(field => [field, record[field]]))
  })
  if (new Set(records.map(record => record.id)).size !== records.length || new Set(records.map(record => record.slug)).size !== records.length) {
    throw fail('The ESS native role IDs or slugs are ambiguous')
  }
  return { records, receipt: { url: ESS_NATIVE_LISTING_URL, method: 'GET', status: 200, bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex') } }
}

function qualifyLocation(location) {
  const city = getValidIndiaCityForJob({ location })
  if (city && city !== 'Remote' && city.toLowerCase() === clean(location).toLowerCase()) return { city, country: 'India' }
  const hold = /^Chennai\s*,\s*Kerala$/i.test(clean(location)) ? 'conflicting-published-city-and-state' : 'role-country-unqualified'
  return { city: null, country: null, hold }
}

function nativeDescription(record) {
  return [clean(record.aboutText), ...Object.entries(criteriaLists).filter(([field]) => record[field].length)
    .map(([field, title]) => `${title}\n${record[field].map(item => `- ${clean(item)}`).join('\n')}`)].join('\n\n')
}

export async function runCurrentEss(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const io = createFirstPartyDocumentReader({ ...options, fetchImpl }, { source, urls: [homepageUrl, companyCareerPage],
    roleURL: url => rolePattern.test(url) })
  const now = options.now ?? (() => new Date().toISOString())
  const read = async url => {
    const response = await io.read(url)
    checkAccess(response, response.body)
    return response.body
  }
  try {
    const careers = verifyEssHomepage(await read(homepageUrl), homepageUrl)
    if (careers !== companyCareerPage) throw fail('The ESS catalog differs from the employer-declared careers page')
    const authoredCards = verifyEssCareers(await read(careers), careers)
    const opening = await readNativeListing(fetchImpl, options.signal)
    const jobs = [], roles = []
    for (const record of opening.records) {
      const url = roleURL(record)
      io.allowRole(url)
      verifyEssRole(await read(url), url, record)
      const scope = qualifyLocation(record.location)
      roles.push({ id: record.id, title: record.title, location: record.location, country: scope.country, hold: scope.hold ?? null,
        detailComplete: true, criteriaCount: record.responsibilities.length + record.requirements.length, application: 'on-page-role-form' })
      if (!scope.country) continue
      const description = nativeDescription(record)
      jobs.push({ ...scope, source, company: companyName, title: record.title, department: record.department,
        jobId: record.id, requisitionId: record.id, location: record.location, sourceUrl: url, applyUrl: url, link: url,
        employmentType: record.type, experienceRequired: clean(record.experience), jobDescription: description, sourceDescription: description,
        sourceDetailComplete: true, sourceEmployerVerified: true, sourceNativeListing: record, postingDate: null, closingDate: null,
        sourceNativeCreatedAt: record.createdAt, sourceNativeUpdatedAt: record.updatedAt, applicationVisited: false,
        sourceScopeComplete: false, sourceListingComplete: false, lifecycleCleanupAllowed: false, scrapedAt: now() })
    }
    const closing = await readNativeListing(fetchImpl, options.signal)
    const closingCards = verifyEssCareers(await read(careers), careers)
    if (JSON.stringify(opening.records) !== JSON.stringify(closing.records) || JSON.stringify(authoredCards) !== JSON.stringify(closingCards)) {
      throw fail('The closing ESS native roster or authored initial cards changed')
    }
    const audit = { source, observedListingRows: opening.records.length, sourceScopeComplete: false,
      lifecycleCleanupAllowed: false, closingInventoryMatches: true, roles, authoredInitialCards: authoredCards,
      nativeListingReceipts: [opening.receipt, closing.receipt], publisherReceipts: io.stats().receipts }
    attachSourceObservationEvidence(jobs, { source, recordKind: 'vacancy-rows', observedRecordCount: opening.records.length,
      observedVacancyCount: opening.records.length, sourceScopeComplete: false })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: careers, firstParty: true,
      listingComplete: false, pagesFetched: audit.publisherReceipts.length + audit.nativeListingReceipts.length,
      reportedTotal: opening.records.length, indiaFacetCount: null, verifiedAt: now(), lifecycleCleanupAllowed: false,
      reason: 'paired-ESS-native-list,individually-verified-role-pages,company-inventory-uncertified' })
  } finally { io.close() }
}
