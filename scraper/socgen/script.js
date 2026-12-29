import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { decodeHTML } from 'entities'

import {
  CAREER_PAGE_URL as BASE_CAREER_PAGE_URL,
  createSocieteGeneraleScraper,
  extractJobDetail,
  extractSearchResults,
} from '../societegenerale/script.js'
import { composeAbortSignals } from '../../scraper-support/utils/fetch.js'
import { mapJobsWithInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readWithCallerAbort } from '../societegenerale/nativeInventory.js'

import { SOCGEN_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'
const FETCH_TIMEOUT_MS = 15000

export const PROVIDER_METADATA = SOCGEN_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary

const CAREERS_TITLE = 'All Job offers at Societe Generale | Careers Société Générale'

const createTimeoutSignal = (timeoutMs) => {
  if (typeof AbortSignal?.timeout === 'function') {
    return AbortSignal.timeout(timeoutMs)
  }

  const controller = new AbortController()
  setTimeout(() => controller.abort(), timeoutMs)
  return controller.signal
}

const defaultFetchPage = async (url, { signal } = {}) => {
  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    redirect: 'error',
    signal: composeAbortSignals(signal, createTimeoutSignal(FETCH_TIMEOUT_MS)),
  })

  return {
    status: response.status,
    url: response.url,
    html: await response.text(),
  }
}

export { extractJobDetail, extractSearchResults }

export function hasVerifiedSocGenCareersPageSignal(html = '') {
  if (typeof html !== 'string') return false
  try {
    const document = readNativeDocument(html)
    const heads = document.nodes(node => node.tag === 'head')
    if (heads.length !== 1) return false
    const title = document.nodes(node => node.tag === 'title', heads[0])
    const canonical = document.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:url', heads[0])
    if (title.length !== 1 || decodeHTML(title[0].raw || '').trim() !== CAREERS_TITLE
      || canonical.length !== 1 || canonical[0].attrs.content !== CAREERS_URL) return false

    const settings = document.nodes(node => node.tag === 'script' && node.attrs['data-drupal-selector'] === 'drupal-settings-json')
    if (settings.length !== 1 || settings[0].attrs.type !== 'application/json' || Object.hasOwn(settings[0].attrs, 'src')) return false
    const route = JSON.parse(settings[0].raw)?.path
    return route?.currentLanguage === 'en' && route.currentPath === 'Technical/toutes-les-offres'
  } catch {
    return false
  }
}

export const decorateSocGenJob = (job = {}, scrapedAt) => ({
  ...job,
  company: COMPANY,
  source: SOURCE,
  link: job.link || job.applyUrl || job.sourceUrl || null,
  companyCareerPage: CAREERS_URL,
  companyDomain: PROVIDER_METADATA.companyDomain,
  atsPlatform: job.atsPlatform || PROVIDER_METADATA.atsPlatform,
  scrapedAt,
})

export const createSocGenScraper = ({
  maxJobs = null,
  now = () => new Date().toISOString(),
} = {}) => ({
  async run({
    fetchPage = defaultFetchPage,
    fetchText,
    signal = undefined,
    maxJobs: runtimeMaxJobs = maxJobs,
    maxRequests,
    detailConcurrency,
  } = {}) {
    const requestBudget = maxRequests == null ? null : Number.isSafeInteger(maxRequests) && maxRequests >= 0 ? maxRequests : 0
    const validationReads = requestBudget === 0 || runtimeMaxJobs === 0 ? 0 : 1
    if (validationReads) {
      const careersPage = await readWithCallerAbort(fetchPage, CAREERS_URL, signal)
      if (
        Number(careersPage?.status) !== 200
        || String(careersPage?.url ?? '') !== CAREERS_URL
        || !hasVerifiedSocGenCareersPageSignal(careersPage?.html)
      ) {
        throw new Error('SocGen verified SocGen careers page no longer matches the pinned public Societe Generale surface')
      }
    }

    const jobs = await createSocieteGeneraleScraper({ maxJobs:runtimeMaxJobs, detailConcurrency }).run({ fetchText, signal,
      maxRequests:requestBudget == null ? undefined : requestBudget - validationReads })
    signal?.throwIfAborted()
    const scrapedAt = now()
    signal?.throwIfAborted()
    const mapped = mapJobsWithInventoryEvidence(jobs, (job) => decorateSocGenJob(job, scrapedAt))
    if (jobs.sourceAudit) Object.defineProperty(mapped, 'sourceAudit', { value:{ ...jobs.sourceAudit,
      source:SOURCE, delegatedSource:jobs.sourceAudit.source, delegatedRequests:jobs.sourceAudit.requests,
      requests:jobs.sourceAudit.requests + validationReads, wrapperValidationRequests:validationReads } })
    return mapped
  },
})

export const run = async (options = {}) => createSocGenScraper(options).run(options)

if (BASE_CAREER_PAGE_URL !== CAREERS_URL) {
  throw new Error('SocGen wrapper metadata drifted from the verified Societe Generale careers page contract')
}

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
