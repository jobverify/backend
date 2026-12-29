import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

import { ISKILLBOX_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = ISKILLBOX_CATALOG.source
export const COMPANY = ISKILLBOX_CATALOG.companyName
export const VERIFIED_ON = ISKILLBOX_CATALOG.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = ISKILLBOX_CATALOG.verifiedSurfaceSummary
export const HOMEPAGE_URL = ISKILLBOX_CATALOG.officialHomepageUrl
export const CAREER_PAGE_URL = ISKILLBOX_CATALOG.companyCareerPage
export const PROVIDER_METADATA = ISKILLBOX_CATALOG
const TRAINING_CLIENT_PATH = '/assets/index-CJ2WpnTG.js'
const TRAINING_CLIENT_URL = new URL(TRAINING_CLIENT_PATH, HOMEPAGE_URL).href
const TRAINING_CLIENT_SHA256 = 'f6f84d31f9afec8a5ded886d4eb34aa03953861120f5cfa0d90583dd09b6b4a1'
const TRAINING_DESCRIPTION =
  'iSkillBox: enterprise capability development partner. Corporate training, coaching, e-learning & LMS, AI assessments, L&D activation and GCC transformation.'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /"@type"\s*:\s*"JobPosting"/i,
  /\bcurrent openings\b/i,
  /\bopen positions?\b/i,
  /\bjob openings?\b/i,
  /\bcareer opportunities\b/i,
  /\bsearch jobs\b/i,
  /\bapply now\b/i,
  /\bjob description\b/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /jobs\.lever\.co/i,
  /ashbyhq\.com/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
  /successfactors/i,
  /oraclecloud/i,
  /darwinbox/i,
  /icims/i,
  /taleo/i,
  /linkedin\.com\/jobs\/view\//i,
]

const stripTags = (value) => String(value ?? '').replace(/<[^>]+>/g, ' ')

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;/gi, '"')
  .replace(/&#8211;|&ndash;|&#x2013;/gi, '-')
  .replace(/&#39;|&apos;|&rsquo;|&lsquo;|&#x27;/gi, "'")

const normalizeWhitespace = (value) => decodeHtmlEntities(stripTags(value))
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const defaultFetchPage = async (url, { signal } = {}) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: Error('iSkillBox public page exceeds the byte boundary'),
    fetchImpl: (input, options) => fetch(input, { ...options, credentials: 'omit', headers: {
      'User-Agent': USER_AGENT, Accept: url === TRAINING_CLIENT_URL
        ? 'application/javascript,text/javascript' : 'text/html,application/xhtml+xml',
    } }),
  })
  return {
    status: response.status,
    url: response.url,
    headers: new Headers(response.headers),
    html: new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(response.bodyBase64, 'base64')),
  }
}

async function requirePage(fetchPage, url, signal) {
  signal?.throwIfAborted()
  const page = await fetchPage(url, { signal })
  signal?.throwIfAborted()
  if (page.status !== 200 || isHttpAccessChallenge(page)) {
    const error = buildHttpError(page, url)
    if (page.status === 429) error.abortRetries = true
    throw error
  }
  if (page.url !== url) throw new Error('iSkillBox verified public route changed authority')
  if (url !== TRAINING_CLIENT_URL
    && /<title[^>]*>\s*(?:Just a moment|Access denied)|\bcf-chl-opt\b/i.test(page.html)) {
    throw Object.assign(new Error('iSkillBox public access challenge'), { status: page.status, abortRetries: true })
  }
  return page
}

function hasCurrentTrainingShell(html) {
  if (!String(html ?? '').includes(TRAINING_CLIENT_PATH)) return false
  const { titles, metas } = activeHead(html)
  if (titles.length !== 1 || titles[0] !== 'iSkillBox') return false
  const descriptions = metas.filter(meta => meta.name === 'description')
  if (descriptions.length !== 1 || descriptions[0].content !== TRAINING_DESCRIPTION) return false
  const doc = readNativeDocument(html)
  const scripts = doc.nodes(node => node.tag === 'script')
  const roots = doc.nodes(node => node.attrs.id === 'root')
  return scripts.length === 1 && scripts[0].attrs.type === 'module' && scripts[0].attrs.src === TRAINING_CLIENT_PATH
    && !scripts[0].raw.trim() && roots.length === 1 && roots[0].tag === 'div' && roots[0].children.length === 0
    && doc.nodes(node => ['a', 'base', 'form', 'iframe'].includes(node.tag)).length === 0
}

export const hasPublicJobsSignal = (html) =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

const hasHistoricalHomepageSignal = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return /<title\b[^>]*>\s*iSkillbox Corporate Training\s*<\/title>/i.test(rawHtml)
    && /Welcome to iSkillBox/i.test(normalized)
    && /Your Trusted Partner In Corporate Training/i.test(normalized)
    && /Upskill\. Reskill\. Transform\./i.test(normalized)
    && /iskillbox\.com\/career\//i.test(rawHtml)
}

export const hasOfficialHomepageSignal = html => hasHistoricalHomepageSignal(html) || hasCurrentTrainingShell(html)

export const hasOfficialCareerShellSignal = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return /<title\b[^>]*>\s*Career\s*(?:-|&#8211;|&ndash;|&#x2013;|\u2013)\s*iSkillbox Corporate Training\s*<\/title>/i.test(rawHtml)
    && /<link[^>]+rel=["']canonical["'][^>]+href=["']https:\/\/iskillbox\.com\/career\/["']/i.test(rawHtml)
    && /\bCareer\b/i.test(normalized)
    && /ISKILLBOX LEARNING TECHNOLOGIES PRIVATE LIMITED/i.test(normalized)
    && /contact with our team/i.test(normalized)
    && /\(\+91\)\s*902\s*800\s*5801/i.test(normalized)
    && /Vasukamal Express/i.test(normalized)
  }

export const createISkillBoxScraper = () => ({
  async run({ fetchPage = defaultFetchPage, signal } = {}) {
    const homepage = await requirePage(fetchPage, HOMEPAGE_URL, signal)
    const current = hasCurrentTrainingShell(homepage.html)
    if (!current && !hasHistoricalHomepageSignal(homepage.html)) {
      throw new Error('iSkillBox verified official homepage no longer matches the known public surface')
    }

    if (hasPublicJobsSignal(homepage.html)) {
      throw new Error('iSkillBox homepage now appears to expose public jobs')
    }

    const careerPage = await requirePage(fetchPage, CAREER_PAGE_URL, signal)

    if (hasPublicJobsSignal(careerPage.html)) {
      throw new Error('iSkillBox career shell now appears to expose public jobs')
    }

    if (current) {
      if (!hasCurrentTrainingShell(careerPage.html)) throw new Error('iSkillBox verified career application shell changed')
      const client = await requirePage(fetchPage, TRAINING_CLIENT_URL, signal)
      if (createHash('sha256').update(client.html).digest('hex') !== TRAINING_CLIENT_SHA256) {
        throw new Error('iSkillBox verified corporate training client changed')
      }
    } else if (!hasOfficialCareerShellSignal(careerPage.html)) {
      throw new Error('iSkillBox verified first-party career shell no longer matches the no-public-jobs surface')
    }
    return attachInventoryEvidence([], {
      status: 'coverage-gap', surface: CAREER_PAGE_URL, firstParty: true, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: 2, reportedTotal: null, indiaFacetCount: null,
      verifiedAt: new Date().toISOString(), reason: current
        ? 'iSkillBox corporate training and enquiry application does not enumerate employer vacancies'
        : 'Reviewed iSkillBox career contact shell does not enumerate employer vacancies',
    })
  },
})

export const run = async (options = {}) => createISkillBoxScraper().run(options)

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
