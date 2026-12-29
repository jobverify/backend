import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'rappit'
export const COMPANY = 'Rappit'
export const HOMEPAGE_URL = 'https://rappit.io/'
export const ABOUT_URL = 'https://rappit.io/about-us/'
export const CAREERS_URL = 'https://rappit.io/about-us/careers/'
export const VACANCIES_URL = 'https://rappit.io/vacancies/'

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/&nbsp;/gi, ' ')
  .replace(/&#39;|&#8217;|&apos;|&rsquo;/gi, "'")
  .replace(/&quot;|&#34;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&amp;/gi, '&')
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')

const stripHtml = (value) => decodeHtmlEntities(String(value ?? ''))
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<br\s*\/?>/gi, ' ')
  .replace(/<\/(p|div|li|ul|ol|h[1-6]|section|article|span|strong)>/gi, ' ')
  .replace(/<li\b[^>]*>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const normalizeWhitespace = (value) => stripHtml(value) || null

const defaultFetchPage = (url, { signal, fetchImpl }) => boundedDeclaredPublicGet(url, {
  signal,
  overflowError: new Error('Rappit public response exceeds the document byte limit'),
  fetchImpl: (request, init) => fetchImpl(request, { ...init, credentials: 'omit', cache: 'no-store' }),
})

const escapeRegExp = (value) => String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const toAbsoluteUrl = (value, base = VACANCIES_URL) => {
  if (typeof value !== 'string' || !value.trim() || !URL.canParse(value, base)) return null
  return new URL(value, base).href
}

const hasPublisherIdentity = (document, url, titlePattern) => {
  const titles = document.nodes(node => node.tag === 'title').map(node => normalizeWhitespace(node.raw))
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return titles.some(title => title && titlePattern.test(title)) && canonicals.length === 1
    && toAbsoluteUrl(canonicals[0].attrs.href, url) === url
}

const hasDeclaredLink = (document, base, url) => document.nodes(node => node.tag === 'a'
  && toAbsoluteUrl(node.attrs.href, base) === url && document.text(node)).length > 0

const extractTitle = (html = '') => {
  const h1Match = String(html ?? '').match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)
  return normalizeWhitespace(h1Match?.[1] ?? '')
}

const extractMetaValue = (html = '', property) => {
  const pattern = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escapeRegExp(property)}["'][^>]+content=["']([^"']+)["']`,
    'i',
  )
  return normalizeWhitespace(String(html ?? '').match(pattern)?.[1] ?? '')
}

const extractSectionHtml = (html = '', heading) => {
  const pattern = new RegExp(
    `<h3[^>]*>\\s*${escapeRegExp(heading)}\\s*<\\/h3>([\\s\\S]*?)(?=<h[1-6][^>]*>|Interested\\? Apply for this role|<section\\b|<footer\\b)`,
    'i',
  )

  return pattern.exec(String(html ?? ''))?.[1] ?? ''
}

const extractListItems = (html = '') => [...String(html ?? '').matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
  .map((match) => normalizeWhitespace(match[1]))
  .filter(Boolean)

const extractLabelValues = (html = '') => [...String(html ?? '').matchAll(/<div class="v-labels__label">\s*([\s\S]*?)\s*<\/div>/gi)]
  .map((match) => normalizeWhitespace(match[1]))
  .filter(Boolean)

const extractIntro = (html = '') =>
  normalizeWhitespace(String(html ?? '').match(/<p[^>]*class="intro"[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? '')

const extractPublishedDate = (html = '') => {
  const match = String(html ?? '').match(/"datePublished":"([^"]+)"/i)
  return normalizeWhitespace(match?.[1] ?? '')?.slice(0, 10) || null
}

const extractModifiedDate = (html = '') =>
  normalizeWhitespace(extractMetaValue(html, 'article:modified_time'))?.slice(0, 10) || null

const parseLocation = (value) => {
  const location = normalizeWhitespace(value)
  if (!location) {
    return {
      location: null,
      city: null,
      country: null,
    }
  }

  const parts = location.split(',').map((part) => part.trim()).filter(Boolean)
  return {
    location,
    city: parts[0] || null,
    country: parts.length > 1 ? parts.at(-1) : null,
  }
}

export const hasOfficialHomepageSignal = (html) => {
  const document = readNativeDocument(html)
  return hasPublisherIdentity(document, HOMEPAGE_URL, /(?:^Rappit$| - Rappit$)/i)
    && hasDeclaredLink(document, HOMEPAGE_URL, ABOUT_URL)
    && hasDeclaredLink(document, HOMEPAGE_URL, CAREERS_URL)
}

export const hasRebrandAboutSignal = (html) => {
  const document = readNativeDocument(html)
  const normalized = document.text(document.nodes(node => node.tag === 'root')[0]).toLowerCase()

  return hasPublisherIdentity(document, ABOUT_URL, /^About us \| Rappit\b/i)
    && normalized.includes('about us')
    && normalized.includes('vanenburg')
    && normalized.includes('rebrands')
    && normalized.includes('2009')
    && normalized.includes('2024')
}

export const hasOfficialCareersSignal = (html) => {
  const document = readNativeDocument(html)
  return hasPublisherIdentity(document, CAREERS_URL, /^Careers \| Rappit\b/i)
    && hasDeclaredLink(document, CAREERS_URL, VACANCIES_URL)
}

const isVacancyDetailUrl = (url) => {
  if (!url) return false
  const parsed = new URL(url)
  return parsed.origin === new URL(VACANCIES_URL).origin && !parsed.username && !parsed.password
    && !parsed.search && !parsed.hash && /^\/vacancies\/[a-z0-9]+(?:-[a-z0-9]+)*\/?$/.test(parsed.pathname)
}

const readVacancyBoard = (html) => {
  const document = readNativeDocument(html)
  if (!hasPublisherIdentity(document, VACANCIES_URL, /^Vacancies - Rappit$/i)) return null

  const forms = document.nodes(node => node.tag === 'form' && document.hasClass(node, 'tabsListForm')
    && node.attrs.method?.toLowerCase() === 'get' && toAbsoluteUrl(node.attrs.action) === VACANCIES_URL)
  if (forms.length !== 1) return null

  const [form] = forms
  let config
  try { config = JSON.parse(form.attrs['data-config']) } catch { return null }
  if (!Array.isArray(config?.post_types) || config.post_types.length !== 1 || config.post_types[0] !== 'vacancy'
    || config.source !== VACANCIES_URL || config.post_prefilter?.filter_type !== 'none') return null
  const pageSize = Number(config.posts_per_page)
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) return null

  const lists = document.nodes(node => document.hasClass(node, 'tabsList'), form)
  const counters = document.nodes(node => document.hasClass(node, 'tabsListResultCount'), form)
  if (lists.length !== 1 || counters.length !== 1) return null
  const count = document.text(counters[0])
  if (!/^(?:0|[1-9]\d{0,5})$/.test(count)) return null

  const declarations = document.nodes(node => node.tag === 'a' && document.text(node), lists[0])
    .map(node => toAbsoluteUrl(node.attrs.href))
    .filter(isVacancyDetailUrl)
  const urls = [...new Set(declarations)]
  return urls.length <= pageSize && urls.length <= Number(count) ? { count: Number(count), urls } : null
}

export const hasEmptyVacanciesSignal = (html) => {
  const board = readVacancyBoard(html)
  return board?.count === 0 && board.urls.length === 0
}

export const extractVacancyUrls = (html = '') => readVacancyBoard(html)?.urls ?? []

export const extractVacancyDetails = (html = '', detailUrl) => {
  const title = extractTitle(html)
  const labelValues = extractLabelValues(html)
  const profileHtml = extractSectionHtml(html, 'Profile')
  const responsibilitiesHtml = extractSectionHtml(html, 'Responsibilities')
  const requirementsHtml = extractSectionHtml(html, 'We also require')
  const offerHtml = extractSectionHtml(html, 'What we offer')
  const aboutHtml = extractSectionHtml(html, 'About Rappit')
  const locationParts = parseLocation(labelValues[0])
  const url = toAbsoluteUrl(detailUrl)
  const profileText = normalizeWhitespace(profileHtml)
  const responsibilitiesText = normalizeWhitespace(responsibilitiesHtml)

  if (!title || !url || !locationParts.location || !labelValues[1] || !profileText || !responsibilitiesText) {
    throw new Error('Rappit vacancy detail page no longer exposes a stable first-party title or URL')
  }

  const slug = new URL(url).pathname.replace(/\/+$/, '').split('/').filter(Boolean).at(-1) || title.toLowerCase()
  const requiredSkills = [
    ...extractListItems(responsibilitiesHtml),
    ...extractListItems(requirementsHtml),
  ]

  const descriptionParts = [
    extractIntro(html),
    profileText,
    responsibilitiesText,
    normalizeWhitespace(requirementsHtml),
    normalizeWhitespace(offerHtml),
    normalizeWhitespace(aboutHtml),
  ].filter(Boolean)

  return {
    title,
    company: COMPANY,
    department: labelValues[1] || null,
    location: locationParts.location,
    city: locationParts.city,
    country: locationParts.country,
    jobId: slug,
    requisitionId: slug,
    sourceUrl: url,
    applyUrl: url,
    employmentType: null,
    experienceRequired: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills,
    postingDate: extractPublishedDate(html),
    closingDate: null,
    jobDescription: descriptionParts.join(' '),
    lastUpdatedDate: extractModifiedDate(html),
  }
}

export const createRappitScraper = ({
  now = () => new Date().toISOString(),
} = {}) => ({
  async run({ fetchPage = defaultFetchPage, fetchImpl = globalThis.fetch, signal, now: overrideNow } = {}) {
    const read = async (url, label) => {
      signal?.throwIfAborted()
      const page = await fetchPage(url, { signal, fetchImpl })
      const { status, url: responseUrl } = page
      const headers = new Headers(page.headers)
      await requireNativeHttpResponse({ status, url: responseUrl, headers, body: null }, url, {
        signal, context: 'Rappit public ' + label + ' unavailable',
      })
      const contentType = headers.get('content-type')
      const html = typeof page.bodyBase64 === 'string'
        ? new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(page.bodyBase64, 'base64'))
        : page.html
      nativeContract(typeof html === 'string' && (!contentType || /^text\/html(?:;|$)/i.test(contentType)),
        'Rappit public ' + label + ' did not return an HTML document')
      if (/<title[^>]*>\s*(?:Just a moment|Attention Required|Access Denied|Robot Check|Verify you are human)/i.test(html)
        || /\/cdn-cgi\/challenge-platform|id=["']challenge-form["']/i.test(html)) {
        throw Object.assign(new Error('Rappit public ' + label + ' returned an access challenge'), {
          softFailure: true, upstreamOutage: true, abortRetries: true, accessChallenge: true,
          failureKind: 'blocked_or_access_denied', lifecycleCleanupAllowed: false, sourceScopeComplete: false,
        })
      }
      return html
    }

    const homepage = await read(HOMEPAGE_URL, 'homepage')
    nativeContract(hasOfficialHomepageSignal(homepage), 'Rappit homepage no longer matches the verified official public surface')
    const aboutPage = await read(ABOUT_URL, 'about page')
    nativeContract(hasRebrandAboutSignal(aboutPage), 'Rappit about page no longer matches the verified Vanenburg rebrand proof')
    const careersPage = await read(CAREERS_URL, 'careers page')
    nativeContract(hasOfficialCareersSignal(careersPage), 'Rappit careers page no longer declares the verified first-party vacancies board')

    const board = readVacancyBoard(await read(VACANCIES_URL, 'vacancies page'))
    nativeContract(board && (board.count === 0 ? board.urls.length === 0 : board.urls.length > 0),
      'Rappit vacancies page no longer exposes its verified vacancy list')

    const jobs = []
    for (const vacancyUrl of board.urls) {
      jobs.push(extractVacancyDetails(await read(vacancyUrl, 'vacancy detail page'), vacancyUrl))
    }

    const verifiedAt = (overrideNow || now)()
    const result = jobs.map((job) => ({
      ...job,
      source: SOURCE,
      link: job.applyUrl || job.sourceUrl,
      scrapedAt: verifiedAt,
      sourceScopeComplete: false,
      lifecycleCleanupAllowed: false,
    }))
    attachSourceObservationEvidence(result, {
      source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: board.urls.length,
      observedVacancyCount: board.urls.length, sourceScopeComplete: false,
    })
    return attachInventoryEvidence(result, {
      status: 'coverage-gap', surface: VACANCIES_URL, firstParty: true, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: 1, verifiedAt,
      reason: board.count === 0 ? 'configured-rappit-board-zero-company-inventory-unproven'
        : 'configured-rappit-board-observations-company-inventory-unproven',
    })
  },
})

export const run = async (options = {}) => createRappitScraper().run(options)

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
