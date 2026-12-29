import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { hasPublisherLink, runCurrentPublisherHandoff } from '../../scraper-support/native-sources/currentPublisherHandoff.js'

import { BRIDGEI2I_ANALYTICS_SOLUTIONS_CATALOG as PROVIDER_METADATA } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = PROVIDER_METADATA.source
export const HOMEPAGE_URL = PROVIDER_METADATA.companyCareerPage
export const ACQUISITION_NOTICE_URL = PROVIDER_METADATA.acquisitionNoticeUrl
export const ACCENTURE_US_AI_URL = 'https://www.accenture.com/us-en/services/ai-artificial-intelligence-index'
export const ACCENTURE_GLOBAL_AI_URL = 'https://www.accenture.com/en/services/ai-artificial-intelligence-index'
export const ACCENTURE_INDIA_DATA_AI_URL = 'https://www.accenture.com/en/services/data-ai?country=IN'
export const ACCENTURE_INDIA_AI_DATA_URL = 'https://www.accenture.com/en/services/ai-data?country=IN'
export const ACCENTURE_DATA_CAREERS_URL = PROVIDER_METADATA.linkedParentCareersPage

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;|&#x27;/gi, "'")

const stripTags = (value) => String(value ?? '').replace(/<[^>]+>/g, ' ')
const normalizeWhitespace = (value) => decodeHtmlEntities(value).replace(/\s+/g, ' ').trim()

export const hasRedirectedHomepageSignal = (html = '') => {
  const normalized = normalizeWhitespace(stripTags(html))

  return normalized.includes('Artificial Intelligence (AI) Services & Solutions')
    && normalized.includes('Data careers')
    && normalized.includes('Search open roles')
    && normalized.includes('Accenture')
}

export const hasAcquisitionNoticeSignal = (html = '') => {
  const normalized = normalizeWhitespace(stripTags(html))

  return normalized.includes('BRIDGEi2i is now part of Accenture.')
    && normalized.includes('Accenture Completes Acquisition of BRIDGEi2i')
}

export const pageExposesDedicatedBridgei2iJobs = (html = '') => {
  const normalized = normalizeWhitespace(stripTags(html))
  return /\bbridgei2i\b/i.test(normalized)
    && (/\bcareers\b/i.test(normalized)
      || /\bcurrent openings\b/i.test(normalized)
      || /\bjob openings\b/i.test(normalized)
      || /\bapply now\b/i.test(normalized)
      || /\/jobs\/[a-z0-9-]+/i.test(String(html ?? '')))
}

const isRetiredLegacyDomainError = (error) => /HTTP 404 for https:\/\/bridgei2i\.com\/?/i.test(
  String(error?.message ?? error ?? ''),
)

const currentProfile = {
  source: SOURCE,
  urls: [HOMEPAGE_URL, ACCENTURE_US_AI_URL, ACCENTURE_GLOBAL_AI_URL, ACCENTURE_INDIA_DATA_AI_URL,
    ACCENTURE_INDIA_AI_DATA_URL, ACCENTURE_DATA_CAREERS_URL, ACQUISITION_NOTICE_URL],
  redirects: [[HOMEPAGE_URL, 301, ACCENTURE_US_AI_URL], [ACCENTURE_US_AI_URL, 301, ACCENTURE_GLOBAL_AI_URL],
    [ACCENTURE_GLOBAL_AI_URL, 301, ACCENTURE_INDIA_DATA_AI_URL], [ACCENTURE_INDIA_DATA_AI_URL, 301, ACCENTURE_INDIA_AI_DATA_URL]],
  async observe({ readDocument, requireRedirect, requireScope }) {
    await requireRedirect(HOMEPAGE_URL, ACCENTURE_US_AI_URL, 'BRIDGEi2i no longer declares the observed Accenture publisher')
    await requireRedirect(ACCENTURE_US_AI_URL, ACCENTURE_GLOBAL_AI_URL, 'Accenture’s US AI publisher handoff changed')
    await requireRedirect(ACCENTURE_GLOBAL_AI_URL, ACCENTURE_INDIA_DATA_AI_URL, 'Accenture’s country-specific AI handoff changed')
    await requireRedirect(ACCENTURE_INDIA_DATA_AI_URL, ACCENTURE_INDIA_AI_DATA_URL, 'Accenture’s canonical India AI and Data publisher changed')
    const services = await readDocument(ACCENTURE_INDIA_AI_DATA_URL)
    requireScope(services.titles.includes('Artificial Intelligence (AI) Services & Solutions | Accenture')
      && hasPublisherLink(services.document, ACCENTURE_INDIA_AI_DATA_URL, ACCENTURE_DATA_CAREERS_URL, /^search open roles$/i),
    'Accenture’s India AI and Data publisher no longer declares the observed Data Careers page')
    const careers = await readDocument(ACCENTURE_DATA_CAREERS_URL)
    requireScope(careers.titles.includes('Artificial Intelligence (AI) and Data Science Jobs | Accenture'),
      'The declared Data Careers page no longer identifies Accenture’s published practice')
    const notice = await readDocument(ACQUISITION_NOTICE_URL)
    requireScope(notice.titles.includes('BRIDGEi2i is now part of Accenture.')
      && notice.document.nodes(node => node.tag === 'h1' && notice.document.text(node) === 'Accenture Completes Acquisition of BRIDGEi2i').length === 1,
    'Accenture’s official BRIDGEi2i acquisition notice no longer verifies the same employer relation')
    requireScope(![services.document, careers.document].some(document => document.nodes(node => node.tag === 'body')
      .some(node => /\bbridgei2i\b/i.test(document.text(node)))),
    'A current Accenture recruiting surface names BRIDGEi2i and needs a separate employer inventory check')
    return { surface: ACCENTURE_DATA_CAREERS_URL, reason: 'accenture-data-careers-bridgei2i-employer-scope-unverified',
      observations: { publisher: 'Accenture', acquisitionNotice: ACQUISITION_NOTICE_URL,
        parentDataCareers: ACCENTURE_DATA_CAREERS_URL, bridgei2iEmployerScopeVerified: false } }
  },
}

export const createBridgei2iAnalyticsSolutionsScraper = () => ({
  async run(options = {}) {
    const { fetchText } = options
    if (!fetchText) return runCurrentPublisherHandoff(options, currentProfile)
    try {
      const homepageHtml = await fetchText(HOMEPAGE_URL)
      if (!hasRedirectedHomepageSignal(homepageHtml)) {
        throw new Error('The verified Bridgei2i homepage no longer matches the redirected Accenture parent surface')
      }

      if (pageExposesDedicatedBridgei2iJobs(homepageHtml)) {
        throw new Error('Bridgei2i now appears to expose dedicated public openings and needs a real scraper')
      }
    } catch (error) {
      if (!isRetiredLegacyDomainError(error)) throw error
    }

    const acquisitionNoticeHtml = await fetchText(ACQUISITION_NOTICE_URL)
    if (!hasAcquisitionNoticeSignal(acquisitionNoticeHtml)) {
      throw new Error('The verified Bridgei2i acquisition notice changed and needs manual review')
    }

    if (pageExposesDedicatedBridgei2iJobs(acquisitionNoticeHtml)) {
      throw new Error('Bridgei2i acquisition notice unexpectedly exposes public openings and needs a dedicated scraper')
    }

    return []
  },
})

export const run = async (options = {}) => createBridgei2iAnalyticsSolutionsScraper(options).run(options)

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
