import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

import { JAIDKA_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = JAIDKA_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY_NAME = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const ABOUT_PAGE_URL = PROVIDER_METADATA.aboutPageUrl
export const TEAM_PAGE_URL = PROVIDER_METADATA.teamPageUrl
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const CURRENT_ABOUT_URL = 'https://jaidka.in/about-us/'
const CURRENT_HOMEPAGE_TITLE = 'Electric Vehicles in India | 2 & 3 Wheelers, E-Rickshaws & Loaders | JPS & Stella Moto'
const CURRENT_ABOUT_TITLE = 'About R.K. Jaidka Group | JPS & Stella Moto Electric Vehicles'
const ORGANIZATION_ID = HOMEPAGE_URL + '#organization'
const WEBSITE_ID = HOMEPAGE_URL + '#website'

const PUBLIC_JOB_PATTERNS = [
  /\bapply now\b/i,
  /\bapply here\b/i,
  /\bjob openings?\b/i,
  /\bcurrent openings?\b/i,
  /\bopen positions?\b/i,
  /\bsearch jobs\b/i,
  /\bcareers?\b/i,
  /\bjoin us\b/i,
  /\brecruit(?:ment)?\b/i,
  /\bJobPosting\b/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /jobs\.lever\.co/i,
  /ashbyhq\.com/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
]

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = String(value)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const defaultFetchText = (url, { signal, exactResponse = false } = {}) => fetchTextWithRetry(url, {
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: SOURCE,
  timeoutMs: 15000,
  signal,
  includeResponseMetadata: true,
  ...(exactResponse ? { attempts: 1, redirect: 'manual', credentials: 'omit' } : {}),
})

export const hasVerifiedHomepageSignal = (html = '') => {
  const page = String(html ?? '')
  const normalized = normalizeWhitespace(page) || ''

  return /<title>\s*Jaidka Power Systems Pvt\. Ltd\.\s*<\/title>/i.test(page)
    && normalized.includes('Jaidka Power Systems Pvt. Ltd.')
    && normalized.includes('Become a Dealer')
    && normalized.includes('JPS Arjun')
    && normalized.includes('info@jaidka.in')
  }

export const hasVerifiedAboutPageSignal = (html = '') => {
  const page = String(html ?? '')
  const normalized = normalizeWhitespace(page) || ''

  return /<title>\s*Jaidka Power Systems Pvt\. Ltd\.\s*<\/title>/i.test(page)
    && normalized.includes('About Company')
    && normalized.includes('Jaidka Group')
    && normalized.includes('electric 3-wheeler')
    && normalized.includes('stellamoto.com')
  }

export const hasVerifiedTeamPageSignal = (html = '') => {
  const page = String(html ?? '')
  const normalized = normalizeWhitespace(page) || ''

  return /<title>\s*Jaidka Power Systems Pvt\. Ltd\.\s*<\/title>/i.test(page)
    && normalized.includes('Our Team')
    && normalized.includes('GOPAL K JAIDKA')
    && normalized.includes('RACHNA JAIDKA')
    && normalized.includes('Human Resources')
  }

export const hasPublicJobSignals = (content = '') => {
  const page = String(content ?? '')
  const normalized = normalizeWhitespace(page) || ''

  return PUBLIC_JOB_PATTERNS.some((pattern) => pattern.test(page) || pattern.test(normalized))
}

const currentPublisher = ({ status, url, html }, expectedUrl, title, pageType) => {
  if (status !== 200 || url !== expectedUrl || typeof html !== 'string') return null
  try {
    if (activeHead(html).titles[0] !== title) return null
    const document = readNativeDocument(html)
    const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
    if (canonicals.length !== 1 || canonicals[0].attrs.href !== expectedUrl || document.nodes(node => node.tag === 'base').length) return null
    const graph = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && !node.attrs.src)
      .flatMap(node => { const model = JSON.parse(node.raw); return model?.['@graph'] ?? [model] })
    const byId = id => graph.filter(node => node?.['@id'] === id)
    const organizations = byId(ORGANIZATION_ID), websites = byId(WEBSITE_ID), pages = byId(expectedUrl + '#webpage')
    if (organizations.length !== 1 || websites.length !== 1 || pages.length !== 1) return null
    const [organization] = organizations, [website] = websites, [page] = pages
    if (organization['@type'] !== 'Organization' || organization.name !== OFFICIAL_BRAND_NAME
      || new URL(organization.url).href !== HOMEPAGE_URL || website.publisher?.['@id'] !== ORGANIZATION_ID
      || page['@type'] !== pageType || page.url !== expectedUrl || page.isPartOf?.['@id'] !== WEBSITE_ID) return null
    return document
  } catch {
    return null
  }
}

const currentAboutHandoff = homepage => {
  const document = currentPublisher(homepage, HOMEPAGE_URL, CURRENT_HOMEPAGE_TITLE, 'WebPage')
  if (!document) return false
  const links = document.nodes(node => node.tag === 'a' && node.attrs.href && document.text(node) === 'About Us')
  return links.length > 0 && links.every(node => !node.attrs.onclick
    && ['/about-us/', CURRENT_ABOUT_URL].includes(node.attrs.href))
}

const currentPublisherHold = (message, reason, about, firstParty) => Object.assign(new Error(message), {
  code: 'JAIDKA_PUBLIC_INVENTORY_UNAVAILABLE', failureKind: 'upstream_unavailable', softFailure: true,
  abortRetries: true, lifecycleCleanupAllowed: false, sourceScopeComplete: false,
  status: about.status, requestUrl: CURRENT_ABOUT_URL, finalUrl: about.url,
  inventoryEvidence: normalizeInventoryEvidence({
    status: 'coverage-gap', surface: HOMEPAGE_URL, firstParty, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: 0, reportedTotal: null, indiaFacetCount: null,
    verifiedAt: new Date().toISOString(), reason,
  }),
})

export const createJaidkaScraper = () => ({
  async run({ fetchText = defaultFetchText, signal } = {}) {
    const read = async (url, exactResponse = false) => {
      signal?.throwIfAborted()
      const value = await fetchText(url, { signal, exactResponse })
      signal?.throwIfAborted()
      return typeof value === 'string' ? { status: 200, url, html: value } : value
    }
    const homepage = await read(HOMEPAGE_URL)
    const homepageHtml = homepage.html
    if (hasPublicJobSignals(homepageHtml)) {
      throw new Error('Jaidka homepage now appears to expose a public jobs surface')
    }

    if (currentAboutHandoff(homepage)) {
      const about = await read(CURRENT_ABOUT_URL, true)
      if (about.status !== 200 || about.url !== CURRENT_ABOUT_URL || about.headers?.['cf-mitigated'] === 'challenge') {
        throw Object.assign(new Error(`Jaidka declared company page returned an unavailable response (HTTP ${about.status})`), {
          status: about.status, abortRetries: true, lifecycleCleanupAllowed: false,
        })
      }
      const document = currentPublisher(about, CURRENT_ABOUT_URL, CURRENT_ABOUT_TITLE, 'AboutPage')
      if (!document || hasPublicJobSignals(about.html)
        || !document.nodes(node => node.tag === 'h2' && document.text(node) === 'Meet Our Management').length) {
        throw currentPublisherHold('Jaidka current company page needs a recruitment review', 'current-company-page-unqualified', about, false)
      }
      throw currentPublisherHold('Jaidka current company pages do not establish a public vacancy inventory',
        'current-company-publisher-vacancy-inventory-unqualified', about, true)
    }

    if (!hasVerifiedHomepageSignal(homepageHtml)) {
      throw new Error('Jaidka verified homepage no longer matches the known first-party surface')
    }

    const { html: aboutHtml } = await read(ABOUT_PAGE_URL)
    if (hasPublicJobSignals(aboutHtml)) {
      throw new Error('Jaidka about page now appears to expose a public jobs surface')
    }
    if (!hasVerifiedAboutPageSignal(aboutHtml)) {
      throw new Error('Jaidka verified about page no longer matches the known first-party surface')
    }

    const { html: teamHtml } = await read(TEAM_PAGE_URL)
    if (hasPublicJobSignals(teamHtml)) {
      throw new Error('Jaidka team page now appears to expose a public jobs surface')
    }
    if (!hasVerifiedTeamPageSignal(teamHtml)) {
      throw new Error('Jaidka verified team page no longer matches the known first-party surface')
    }

    return []
  },
})

export const run = async (options = {}) => createJaidkaScraper().run(options)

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
