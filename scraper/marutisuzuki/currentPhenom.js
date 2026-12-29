import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPhenomScraper, extractNativeModel, extractPhAppDdo } from '../../scraper-support/phenom/engine.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { fetchJsonWithRetry, fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const PORTAL_URL = 'https://careers.marutisuzuki.com/in/en'
const PORTAL_ORIGIN = new URL(PORTAL_URL).origin
const SEARCH_PATH = '/in/en/search-results'
const SEARCH_URL = new URL(SEARCH_PATH, PORTAL_ORIGIN).href
const WIDGET_URL = new URL('/widgets', PORTAL_ORIGIN).href
const TENANT = 'MSIMSIIN'
const COMPANY = 'Maruti Suzuki India Limited'

const phenom = createPhenomScraper({
  companyName: COMPANY,
  source: 'marutisuzuki',
  baseUrl: PORTAL_ORIGIN,
  searchPath: SEARCH_PATH,
  scraperDir: path.dirname(fileURLToPath(import.meta.url)),
  defaultDetailConcurrency: 4,
  defaultDetailEnrichmentBudgetMs: 210000,
  nativePostingTitleFormattingEmployers: ['MSIL', COMPANY],
  nativeLocalitySuffixFormatting: true,
  nativeReviewedIndiaCityAliases: true,
  nativeReviewedIndiaCityGroups: [{
    id: 'haryana-gurgaon-gurugram', source: 'marutisuzuki', country: 'IN',
    states: ['haryana'], names: ['gurgaon', 'gurugram'],
    evidence: [{
      url: 'https://careers.marutisuzuki.com/in/en/job/P-100102/Fixed-Term-Graduate-Executive-FY26',
      snapshot: 'scraper/marutisuzuki/nativeEvidence/gurgaon-gurugram-20261228.html',
      snapshotSha256: '889d8d355f24768d5f3194bb00257030cf7826d2403ed8641291a9450e3baba4',
      observedAt: '2026-12-28T21:52:43.162Z',
    }],
  }],
})

export const hasCurrentPortalLink = (html, careersUrl) => {
  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return canonicals.length === 1 && canonicals[0].attrs.href === careersUrl
    && document.nodes(node => node.tag === 'a' && node.attrs.href === PORTAL_URL
      && document.text(node) === 'Apply Now').length > 0
}

export const hasCurrentPortalIdentity = html => {
  const { titles } = activeHead(html)
  const app = extractNativeModel(html, 'app')
  if (titles.length !== 1 || titles[0] !== `Careers at ${COMPANY} | ${COMPANY} jobs`
    || app?.refNum !== TENANT || app.pageName !== 'home' || app.locale !== 'en_in' || app.siteType !== 'external'
    || app.baseUrl !== PORTAL_URL + '/' || app.widgetApiEndpoint !== WIDGET_URL) return false

  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (canonicals.length !== 1 || canonicals[0].attrs.href !== PORTAL_URL + '/home') return false

  return document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json').some(node => {
    try {
      const metadata = JSON.parse(node.raw)
      return metadata?.['@type'] === 'WebSite' && metadata.potentialAction?.['@type'] === 'SearchAction'
        && metadata.potentialAction.target === SEARCH_URL + '?keywords={search_term_string}'
    } catch { return false }
  })
}

const normalizeListing = row => {
  const id = typeof row?.jobId === 'string' ? row.jobId : ''
  if (!/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(id)
    || row.jobSeqNo !== TENANT + id.replaceAll('-', '') + 'EXTERNALENIN'
    || row.reqId != null && row.reqId !== id) {
    throw Error('Maruti Suzuki native posting identity did not match its reviewed employer sequence')
  }
  const offices = Array.isArray(row.multi_location) ? row.multi_location : []
  const allOfficesInIndia = offices.length > 0 && offices.every(value => typeof value === 'string' && /,\s*India$/i.test(value.trim()))
  return { ...row, reqId: row.reqId ?? id, country: row.country || (allOfficesInIndia ? 'India' : row.country) }
}

const fetchWidget = (url, options) => fetchJsonWithRetry(url, { ...options, attempts: 1, label: 'Maruti Suzuki Phenom listings' })
const fetchPage = (url, options) => fetchTextWithRetry(url, { ...options, attempts: 1, label: 'Maruti Suzuki Phenom pages' })

const normalizeTitle = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

const verifiedDetailLocations = (html, url, listing) => {
  const app = extractNativeModel(html, 'app')
  const job = extractPhAppDdo(html)?.jobDetail?.data?.job
  if (!job || app?.refNum !== TENANT || app.pageName !== 'job' || app.siteType !== 'external'
    || job.jobId !== listing.jobId || job.reqId !== listing.reqId || job.jobSeqNo !== listing.jobSeqNo
    || job.displayCareerSite !== true || normalizeTitle(job.title) !== normalizeTitle(listing.title)) return []

  const document = readNativeDocument(html)
  const links = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical' && node.attrs.href)
  if (links.length !== 1 || links[0].attrs.href !== url) return []
  const postings = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .map(node => { try { return JSON.parse(node.raw) } catch { return null } })
    .filter(value => value?.['@type'] === 'JobPosting')
  if (postings.length !== 1) return []
  const [posting] = postings
  if (!['MSIL', COMPANY].includes(posting.hiringOrganization?.name)
    || normalizeTitle(posting.title) !== normalizeTitle(listing.title)) return []
  const places = (Array.isArray(posting.jobLocation) ? posting.jobLocation : [posting.jobLocation]).map(place => place?.address)
  if (!places.length || places.some(place => !['India', 'IN'].includes(place?.addressCountry)
    || !normalizeTitle(place?.addressLocality))) return []

  const nativeCities = (job.positionLocation || '').split(',').map(normalizeTitle).filter(Boolean).sort()
  const publicCities = places.map(place => normalizeTitle(place.addressLocality)).sort()
  if (JSON.stringify(nativeCities) !== JSON.stringify(publicCities)) return []
  return places.map(place => [normalizeTitle(place.addressLocality), normalizeTitle(place.addressRegion), 'India']
    .filter(Boolean).join(', '))
}

export const runCurrentPhenom = async (options = {}) => {
  const retainedDetails = new Map()
  const read = (url, request) => retainedDetails.get(url) ?? (options.fetchText ?? fetchPage)(url, request)
  const jobs = await phenom.run({
    ...options,
    useWidgetApi: true,
    fetchText: read,
    fetchJson: async (url, request) => {
      if (url !== WIDGET_URL || request?.method !== 'POST') throw Error('Maruti Suzuki public inventory request changed')
      const response = await (options.fetchJson ?? fetchWidget)(url, request)
      const listing = response?.refineSearch
      if (!Array.isArray(listing?.data?.jobs)) return response
      const rows = []
      for (const published of listing.data.jobs) {
        const row = normalizeListing(published)
        if (!row.country && !row.multi_location?.length && !row.multi_location_array?.length) {
          const detailUrl = phenom.buildJobDetailUrl(row)
          try {
            const html = await read(detailUrl, { signal: request.signal })
            retainedDetails.set(detailUrl, html)
            const locations = verifiedDetailLocations(html, detailUrl, row)
            if (locations.length) {
              rows.push({ ...row, country: 'India', multi_location: locations })
              continue
            }
          } catch (error) {
            if (request.signal?.aborted || error?.accessChallenge
              || [401, 402, 403, 406, 407, 429, 451].includes(error?.status)) throw error
          }
        }
        rows.push(row)
      }
      return { ...response, refineSearch: { ...listing, data: { ...listing.data, jobs: rows } } }
    },
  })
  const inventory = readInventoryEvidence(jobs)
  const verified = jobs.filter(job => job.sourceDetailComplete === true).map(job => {
    const verifiedHeadOffice = job.city === 'Maruti Suzuki India Head Office'
      && job.location === 'Maruti Suzuki India Head Office, Nelson Mandela Marg, Vasant Kunj II, Vasant Kunj, New Delhi, Delhi, India'
    return verifiedHeadOffice ? { ...job, city: 'New Delhi' } : job
  })
  if (inventory) {
    const held = verified.length !== jobs.length
    attachInventoryEvidence(verified, {
      ...inventory, indiaFacetCount: null, lifecycleCleanupAllowed: false,
      ...(held ? { status: 'discovery-only', listingComplete: false,
        reason: 'maruti-phenom-listing-roles-with-unreconciled-detail' } : {}),
    })
  }
  return attachSourceObservationEvidence(verified, {
    source: 'marutisuzuki', recordKind: 'vacancy-rows', observedRecordCount: jobs.length, observedVacancyCount: jobs.length,
    sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null,
  })
}
