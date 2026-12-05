import { attachInventoryEvidence, mapJobsWithInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createDarwinboxScraper } from '../darwinbox/script.js'
import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { loadConfig } from '../../scraper-support/utils/loadConfig.js'

import { PRIMESOFT_ENTERPRISE_CATALOG } from './catalog.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const config = loadConfig(currentDir)

export const PROVIDER_METADATA = PRIMESOFT_ENTERPRISE_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY_NAME = PROVIDER_METADATA.companyName
export const COMPANY = COMPANY_NAME
export const OFFICIAL_SITE_URL = PROVIDER_METADATA.homepageUrl
export const LEGACY_CAREERS_URL = PROVIDER_METADATA.legacyCareersPageUrl
export const OFFICIAL_CAREERS_HANDOFF_URL = PROVIDER_METADATA.officialCareersHandoffUrl
export const DARWINBOX_ORIGIN = PROVIDER_METADATA.darwinboxOrigin
export const DARWINBOX_COMPANY_ID = PROVIDER_METADATA.darwinboxCompanyId
export const PUBLIC_PORTAL_URL = PROVIDER_METADATA.publicAllJobsUrl
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary

const USER_AGENT = 'Mozilla/5.0 (compatible; Jobverify scraper)'

const darwinboxScraper = createDarwinboxScraper({
  companyName: COMPANY_NAME,
  source: SOURCE,
  companyId: DARWINBOX_COMPANY_ID,
  origin: DARWINBOX_ORIGIN,
})

const readPublisher = (html) => {
  const doc = readNativeDocument(html)
  if (doc.nodes(node => node.tag === 'base' || node.tag === 'meta'
    && /refresh/i.test(node.attrs['http-equiv'] || '')).length) return null
  return doc
}

export const extractOfficialDarwinboxUrl = (html = '') => {
  try {
    const doc = readPublisher(html)
    if (!doc) return null
    const anchors = doc.nodes(node => node.tag === 'a' && doc.text(node) === 'Careers')
    if (!anchors.length || anchors.some(node => Object.keys(node.attrs).some(name => /^on/i.test(name)))) return null
    return anchors.every(node => new URL(node.attrs.href, OFFICIAL_SITE_URL).href === OFFICIAL_CAREERS_HANDOFF_URL)
      ? OFFICIAL_CAREERS_HANDOFF_URL : null
  } catch { return null }
}

export const hasOfficialPrimesoftHomepageSignals = (html = '') => {
  try {
    const doc = readPublisher(html), head = activeHead(html)
    if (!doc || head.titles.length !== 1 || extractOfficialDarwinboxUrl(html) !== OFFICIAL_CAREERS_HANDOFF_URL) return false
    if (head.titles[0] === 'PrimeSoft, Agentic AI & Enterprise Transformation') {
      return doc.nodes(node => node.tag === 'h1' && doc.text(node) === 'PrimeSoft').length === 1
    }
    if (head.titles[0] !== 'Agentic AI & Enterprise Transformation | PrimeSoft') return false
    const canonical = doc.nodes(node => node.tag === 'link' && (node.attrs.rel || '').split(/\s+/).includes('canonical'))
    const ogURLs = head.metas.filter(meta => meta.property === 'og:url')
    const isRoot = value => new URL(value).href === OFFICIAL_SITE_URL
    if (canonical.length !== 1 || ogURLs.length !== 1 || !isRoot(canonical[0].attrs.href) || !isRoot(ogURLs[0].content)) return false
    const objects = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
      .flatMap(node => { const value = JSON.parse(node.raw); return Array.isArray(value) ? value : value['@graph'] || [value] })
    const organizations = objects.filter(value => value?.['@type'] === 'Organization')
    return organizations.length === 1 && organizations[0].name === 'PrimeSoft'
      && organizations[0].legalName === 'PrimeSoft Solutions, Inc.' && isRoot(organizations[0].url)
  } catch { return false }
}

const defaultFetchText = (url, { signal } = {}) => fetchTextWithRetry(url, {
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: 'primesoftenterprise-official',
  timeoutMs: 15000,
  signal,
})

export const createPrimesoftEnterpriseScraper = ({
  maxJobs = Number.isInteger(config.maxJobs) ? config.maxJobs : null,
  now = () => new Date().toISOString(),
  darwinboxScraper: delegatedDarwinboxScraper = darwinboxScraper,
  } = {}) => ({
  async run(options = {}) {
    const signal = options.signal
    try {
      signal?.throwIfAborted()
      const {
        maxPages = config.maxPages,
        fetchText = defaultFetchText,
        fetchListingPage,
        fetchJobDetail,
        onNativeAudit,
      } = options
      signal?.throwIfAborted()
      const homepageHtml = await fetchText(OFFICIAL_SITE_URL, { signal })
      signal?.throwIfAborted()
  
      if (!hasOfficialPrimesoftHomepageSignals(homepageHtml)) {
        throw new Error('The verified Primesoft Enterprise homepage careers handoff no longer matches the verified public surface')
      }
  
      if (extractOfficialDarwinboxUrl(homepageHtml) !== OFFICIAL_CAREERS_HANDOFF_URL) {
        throw new Error('The verified Primesoft Enterprise homepage no longer links to the official Darwinbox handoff')
      }
  
      const nativeListingReads = [], nativeDetailReads = []
      const captureNativeRead = (read, records, receiver) => typeof read === 'function' ? async request => {
        signal?.throwIfAborted()
        let payload
        try { payload = await Reflect.apply(read, receiver, [request]) }
        finally { signal?.throwIfAborted() }
        const model = structuredClone(payload)
        signal?.throwIfAborted()
        const {page, pageSize, companyId, jobId} = request
        signal?.throwIfAborted()
        records.push({request: {page, pageSize, companyId, jobId}, payload: model})
        return payload
      } : read
      const runNative = delegatedDarwinboxScraper.run
      signal?.throwIfAborted()
      const listingRead = fetchListingPage === undefined ? delegatedDarwinboxScraper.fetchListingPageFromApi : fetchListingPage
      signal?.throwIfAborted()
      const detailRead = fetchJobDetail === undefined ? delegatedDarwinboxScraper.fetchJobDetailFromApi : fetchJobDetail
      signal?.throwIfAborted()
      const jobs = await Reflect.apply(runNative, delegatedDarwinboxScraper, [{
        maxPages,
        maxJobs,
        fetchListingPage: captureNativeRead(listingRead, nativeListingReads, fetchListingPage === undefined ? delegatedDarwinboxScraper : undefined),
        fetchJobDetail: captureNativeRead(detailRead, nativeDetailReads, fetchJobDetail === undefined ? delegatedDarwinboxScraper : undefined),
        signal,
      }])
      signal?.throwIfAborted()
      const scrapedAt = now()
      signal?.throwIfAborted()
  
      const nativeChannelInventory = readInventoryEvidence(jobs)
      signal?.throwIfAborted()
      const mapped = mapJobsWithInventoryEvidence(jobs, (job) => ({
        ...job,
        scrapedAt,
        sourceScopeComplete: false,
        sourceListingComplete: false,
        lifecycleCleanupAllowed: false,
      }))
      const delegatedAudit = Object.getOwnPropertyDescriptor(mapped, 'nativeCollectionEvidence')
      Object.defineProperty(mapped, 'nativeCollectionEvidence', {
        configurable: true,
        value: {
          source: SOURCE, verifiedAt: scrapedAt,
          publisherURL: OFFICIAL_SITE_URL, officialCareersHandoffURL: OFFICIAL_CAREERS_HANDOFF_URL,
          nativeListingReads, nativeDetailReads,
          nativeChannelInventory: structuredClone(nativeChannelInventory),
          ...(delegatedAudit && Object.hasOwn(delegatedAudit, 'value') ? {delegatedNativeAudit: delegatedAudit.value} : {}),
          observedRecordCount: nativeListingReads.length
            ? nativeListingReads.reduce((count, read) => count + (Array.isArray(read.payload?.data) ? read.payload.data.length : 0), 0)
            : jobs.length,
          companyAttributionQualified: false, uiDefaultScopeQualified: false,
          sourceScopeComplete: false, lifecycleCleanupAllowed: false,
          companyGlobalTotal: null, companyIndiaTotal: null,
          reason: 'official-native-channel-observed;configured-employer-and-ui-scope-unqualified',
        },
      })
      signal?.throwIfAborted()
      if (onNativeAudit != null) {
        const auditForObserver = structuredClone(mapped.nativeCollectionEvidence)
        signal?.throwIfAborted()
        await onNativeAudit(auditForObserver)
        signal?.throwIfAborted()
      }
      return attachInventoryEvidence(mapped, {
        ...nativeChannelInventory,
        status: 'discovery-only', surface: nativeChannelInventory?.surface ?? PUBLIC_PORTAL_URL,
        firstParty: nativeChannelInventory?.firstParty === true,
        listingComplete: false, lifecycleCleanupAllowed: false,
        verifiedAt: scrapedAt,
        reason: 'official-native-channel-observed;configured-employer-and-ui-scope-unqualified',
      })
    } finally {
      signal?.throwIfAborted()
    }
  },
})

export const run = async (options = {}) => createPrimesoftEnterpriseScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
