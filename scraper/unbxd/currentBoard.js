import { CAREERS_URL, fetchNetcorePublicPage, run as runNetcore } from '../netcorecloud/script.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const CONTACT_URL = 'https://netcoreunbxd.com/contact-us/'
const OFFICE_ADDRESS = '377, 1st Floor, 5th Main Rd, Sector 6, HSR Layout, Bengaluru, Karnataka 560102'
const LOCATION = 'Bengaluru, Karnataka, India'
const INDIA_CODES = new Set(['india', 'in', 'ind'])
const normalize = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const employerHeading = /^About (?:Netcore Unbxd|Unbxd\s*[–—-]\s*A Netcore Company)$/i

async function verifyCompanyContact(fetchPage, signal) {
  const page = await fetchPage(CONTACT_URL, { signal })
  signal?.throwIfAborted()
  await requireNativeHttpResponse({ ...page, headers: new Headers(page.headers) }, CONTACT_URL,
    { context: 'Unbxd company contact page', signal })
  if (typeof page.html !== 'string' || Buffer.byteLength(page.html) > 1024 * 1024) {
    throw new Error('Unbxd company contact page is not available within the response contract')
  }
  const doc = readNativeDocument(page.html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const city = doc.nodes(node => node.tag === 'h3' && doc.text(node) === 'Bengaluru, India')
  if (canonical.length !== 1 || canonical[0].attrs.href !== CONTACT_URL || city.length !== 1) {
    throw new Error('Unbxd company contact page no longer corroborates Bengaluru, India')
  }
}

export function projectUnbxdRole(observation, publicationDates, scrapedAt) {
  const { jobId, title, listingRecord, detailRecord, nativeListingUrl, nativeDetailUrl } = observation
  if (listingRecord.buName !== 'Unbxd') return null
  const office = detailRecord.locationList[0]
  const countries = [listingRecord.country, listingRecord.countryCode, detailRecord.country, detailRecord.countryCode,
    office.country, office.countryCode].map(normalize).filter(Boolean)
  if (detailRecord.locationList.length !== 1 || listingRecord.location !== 'Bengaluru' || office.office !== 'Bengaluru'
    || normalize(office.address) !== OFFICE_ADDRESS || countries.some(value => !INDIA_CODES.has(value.toLowerCase()))) return null

  const html = detailRecord.jdDisplay
  const description = extractActiveDescription(html)
  if (!description) return null
  const doc = readNativeDocument(html)
  const headings = doc.nodes(node => (node.tag === 'strong' || /^h[1-6]$/.test(node.tag))
    && employerHeading.test(doc.text(node).replace(/\uFEFF/g, '').trim()))
  if (headings.length !== 1) return null

  // Several requisitions have multiple publication events. None is identified
  // as the publication date of the current version by the publisher.
  const nativePublicationDates = publicationDates?.[jobId] ?? []
  const postingDate = nativePublicationDates.length === 1 ? nativePublicationDates[0] : null
  return {
    source: 'unbxd', company: 'Unbxd', companyDomain: 'netcoreunbxd.com', companyCareerPage: CAREERS_URL,
    atsPlatform: 'mynexthire', jobId, requisitionId: jobId, title,
    country: 'India', city: 'Bengaluru', state: 'Karnataka', location: LOCATION, locations: [LOCATION],
    sourceCountryEvidence: { nativeOffice: office.office, nativeAddress: office.address, cityCountrySource: CONTACT_URL },
    sourceNativeBusinessUnit: listingRecord.buName, sourceEmploymentType: listingRecord.employmentType || null,
    sourceDescription: html, jobDescription: description, nativeListingUrl, nativeDetailUrl,
    postingDate, nativePublicationDate: postingDate, nativePublicationDates, closingDate: null, scrapedAt,
    // A board or read API URL must not become the public Apply link via fallback.
    sourceUrl: null, applyUrl: null, link: null, applicationAccessValidated: false,
    sourceDetailComplete: false, sourceDetailStatus: 'partial', sourceApplicationStatusUnqualified: true,
    sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  }
}

export async function collectUnbxdBoard({ fetchPage = fetchNetcorePublicPage, fetchJson, signal, now = () => new Date().toISOString(), onRecords, onAudit } = {}) {
  signal?.throwIfAborted()
  await verifyCompanyContact(fetchPage, signal)
  const native = await runNetcore({ fetchPage, fetchJson, signal, now, includePublicationDates: true })
  const audit = native.nativeCollectionEvidence
  const unitRows = audit.observations.filter(record => record.listingRecord.buName === 'Unbxd')
  const verifiedAt = now()
  const jobs = unitRows.map(record => projectUnbxdRole(record, audit.publicationDatesById, verifiedAt)).filter(Boolean)
  const observations = { source: 'unbxd', recordKind: 'vacancy-rows', observedRecordCount: unitRows.length,
    observedVacancyCount: unitRows.length, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null }
  attachSourceObservationEvidence(jobs, observations)
  const byId = new Set(jobs.map(job => job.jobId))
  const result = { ...observations, lifecycleCleanupAllowed: false, nativeReadProfile: audit.nativeReadProfile,
    publisherVacancyCount: audit.observedVacancyCount, verifiedIndiaRoleCount: jobs.length,
    publicationHistoryRead: audit.publicationDatesById !== null,
    unqualifiedRoleIds: unitRows.filter(record => !byId.has(record.jobId)).map(record => record.jobId),
    applicationHandoff: audit.tenantRecord.tenantPreferencesMap.career_page_url.url.find(item => item.pageType === 'application').url,
    applicationAuthority: false, verifiedAt }
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: result })
  if (typeof onRecords === 'function') await onRecords(structuredClone(jobs))
  if (typeof onAudit === 'function') await onAudit(structuredClone(result))
  signal?.throwIfAborted()
  return attachInventoryEvidence(jobs, {
    status: 'coverage-gap', surface: CAREERS_URL, firstParty: true, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: 2, verifiedAt,
    reason: 'unbxd-native-business-unit-reconciled;company-scope-and-role-application-unverified',
  })
}
