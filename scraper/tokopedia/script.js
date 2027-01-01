import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createCurrentDeclaredNativeRead, nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import TOKOPEDIA_CATALOG from './catalog.js'

export const PROVIDER_METADATA = TOKOPEDIA_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const JOBS_URL = PROVIDER_METADATA.officialCareersHandoffUrl
export const JOBS_API_URL = PROVIDER_METADATA.publicListingApiUrl

const ASSET_ROOT = 'https://lf-web-assets.tokopedia-static.net/obj/tokopedia-web-sg/arael_v3/'
const MAIN_PROGRAM = /^main\.[a-f0-9]+\.js$/
const JOBS_PROGRAM = /^chunk\.career-jobs\.[a-f0-9]+\.js$/
const CAREERS_TITLE = 'Find Your Purpose in E-commerce - Tokopedia Career'
const JOBS_TITLE = 'Embark on A Journey and Craft the Future - Tokopedia Career'
const ACCESS_STATUSES = new Set([401, 403, 429, 451])

function careersDocument(page, expectedTitle) {
  nativeContract(/^text\/html\b/i.test(page.headers['content-type'] ?? ''), 'Tokopedia careers page MIME changed')
  const titles = activeHead(page.originalText).titles
  nativeContract(titles.length === 1 && titles[0] === expectedTitle, 'Tokopedia careers page identity changed')
  const document = readNativeDocument(page.originalText)
  const bodies = document.nodes(node => node.tag === 'body' && !node.inert)
  nativeContract(bodies.length === 1 && /\bPT Tokopedia\b/i.test(document.text(bodies[0])), 'PT Tokopedia publisher identity is missing')
  return document
}

function declaredProgram(document, name) {
  const entries = document.nodes(node => node.tag === 'script' && !node.inert && node.attrs.src?.startsWith(ASSET_ROOT))
    .map(node => node.attrs.src)
    .filter(url => name.test(url.slice(ASSET_ROOT.length)))
  nativeContract(new Set(entries).size === 1, 'Tokopedia careers program declaration changed')
  return entries[0]
}

function declaresPublicListing(main, jobs) {
  return /\bCAREER_API_HRIS\s*:\s*String\(\s*"https:\/\/api\.tokopedia\.com\/ent-hris\/"\s*\)/.test(main)
    && /["']\/career["']/.test(jobs) && /["']\/job["']/.test(jobs)
    && /\bvariables:\{search:\w+,department:\w+,location:\w+\}/.test(jobs)
    && /\bjob_list\b/.test(jobs)
}

function listingRows(payload) {
  const groups = payload?.data?.items
  nativeContract(!payload?.errors?.length && Array.isArray(groups), 'Tokopedia listing response has no qualified job groups')
  const rows = new Map()
  for (const group of groups) {
    nativeContract(typeof group?.parent_department === 'string' && group.parent_department.trim()
      && Array.isArray(group.job_list), 'Tokopedia native job group changed')
    for (const job of group.job_list) {
      const id = String(job?.id ?? '')
      const title = typeof job?.text === 'string' ? job.text.trim() : ''
      const location = typeof job?.categories?.location === 'string' ? job.categories.location.trim() : ''
      nativeContract(/^[\w-]{1,80}$/.test(id) && title && location && !rows.has(id), 'Tokopedia native job identity changed or repeated')
      rows.set(id, { id, title, location, department: group.parent_department })
    }
  }
  return [...rows.values()]
}

export const createTokopediaScraper = () => ({
  async run({ fetchImpl = globalThis.fetch, signal, now = () => new Date() } = {}) {
    signal?.throwIfAborted()
    const allowed = new Set([CAREERS_URL, JOBS_URL])
    const responses = []
    const audit = { source: SOURCE, responses, lastRequestedUrl: null, publicJobsPage: JOBS_URL, publicListingApi: JOBS_API_URL,
      firstPartyPublisherVerified: false, renderedJobCount: null, nativeListingRows: null,
      companyGlobalTotal: null, companyIndonesiaTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false }
    const reader = createCurrentDeclaredNativeRead(SOURCE, url => allowed.has(url), {
      signal,
      maxRequests: 5,
      fetchImpl: async (url, init) => {
        audit.lastRequestedUrl = url
        const accept = url === JOBS_API_URL ? 'application/json' : url.startsWith(ASSET_ROOT) ? '*/*' : 'text/html'
        const response = await fetchImpl(url, { ...init, headers: { Accept: accept } })
        responses.push({ url, status: response.status })
        if (response.status !== 200 || isHttpAccessChallenge(response)) {
          const failure = buildHttpError(response, url)
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw failure
        }
        return response
      },
    })
    const inventory = reason => normalizeInventoryEvidence({
      status: 'coverage-gap', surface: JOBS_URL, firstParty: audit.firstPartyPublisherVerified,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: reader.pages.length,
      reportedTotal: null, verifiedAt: now(), reason,
    })
    try {
      const careers = careersDocument(await reader.read(CAREERS_URL), CAREERS_TITLE)
      const joinLinks = careers.nodes(node => node.tag === 'a' && !node.inert && careers.text(node) === 'Join Us')
      nativeContract(joinLinks.length > 0 && joinLinks.every(node => URL.canParse(node.attrs.href, CAREERS_URL)
        && new URL(node.attrs.href, CAREERS_URL).href === JOBS_URL), 'Tokopedia Join Us link changed')

      const jobs = careersDocument(await reader.read(JOBS_URL), JOBS_TITLE)
      audit.firstPartyPublisherVerified = true
      const totals = jobs.nodes(node => node.tag === 'p' && !node.inert)
        .map(node => /^(\d+) jobs available in all departments and in all location$/i.exec(jobs.text(node)))
        .filter(Boolean)
      if (totals.length === 1) audit.renderedJobCount = Number(totals[0][1])

      const mainUrl = declaredProgram(jobs, MAIN_PROGRAM)
      const programUrl = declaredProgram(jobs, JOBS_PROGRAM)
      allowed.add(mainUrl)
      allowed.add(programUrl)
      const main = await reader.read(mainUrl)
      const program = await reader.read(programUrl)
      nativeContract(declaresPublicListing(main.originalText, program.originalText), 'Tokopedia public listing declaration changed')

      allowed.add(JOBS_API_URL)
      const native = await reader.read(JOBS_API_URL)
      nativeContract(/^application\/json\b/i.test(native.headers['content-type'] ?? ''), 'Tokopedia public listing did not return JSON')
      audit.nativeListingRows = listingRows(reader.json(native))

      const reason = audit.nativeListingRows.length
        ? 'Tokopedia public listing rows are available. Current role details and company coverage require verification.'
        : 'Tokopedia public listing returned an empty result. Company coverage across recruiting channels remains unverified.'
      const result = attachInventoryEvidence([], inventory(reason))
      if (audit.nativeListingRows.length) attachSourceObservationEvidence(result, {
        source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: audit.nativeListingRows.length,
        observedVacancyCount: audit.nativeListingRows.length, sourceScopeComplete: false,
      })
      Object.defineProperty(result, 'nativeCollectionEvidence', { value: audit, configurable: true })
      return result
    } catch (error) {
      signal?.throwIfAborted()
      const blocked = error?.accessChallenge === true || ACCESS_STATUSES.has(error?.httpStatus)
      const reason = error?.message ?? 'Tokopedia publisher response unavailable'
      throw Object.assign(new Error('Tokopedia coverage gap. ' + reason, { cause: error }), {
        code: 'TOKOPEDIA_COVERAGE_GAP', softFailure: true, abortRetries: true,
        failureKind: blocked ? 'blocked_or_access_denied' : error?.failureKind ?? 'coverage_gap',
        accessChallenge: blocked, httpStatus: error?.httpStatus,
        retryDelayMs: error?.retryDelayMs, requestedUrl: error?.requestedUrl ?? audit.lastRequestedUrl,
        sourceScopeComplete: false, lifecycleCleanupAllowed: false,
        inventoryEvidence: inventory(reason), nativeCollectionEvidence: audit,
      })
    }
  },
})

export const run = options => createTokopediaScraper().run(options)

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE, { sourceScopeComplete: false, lifecycleCleanupAllowed: false })
}
