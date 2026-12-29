import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'numerictechnologies'
export const COMPANY = 'Numeric Technologies'
export const COMPANY_DOMAIN = 'numerictech.com'
export const HOMEPAGE_URL = 'https://numerictech.com/'
export const PAGE_SITEMAP_URL = 'https://numerictech.com/page-sitemap.xml'
export const CAREERS_HUB_URL = 'https://numerictech.com/careers/'
export const CAREERS_URL = 'https://numerictech.com/careers/united-states/'
export const APPLY_EMAIL = 'jobs@numerictech.com'
export const APPLY_URL = 'mailto:' + APPLY_EMAIL

const NUMERIC_US_EMPLOYER = 'Numeric Technologies Inc'
const INTEGRATOR_US_EMPLOYER = 'Numeric Technologies & Systems Integrator Inc'
const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
]

const normalizeWhitespace = value => String(value ?? '')
  .replace(/[\u0000-\u001f\u007f]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const buildPostingId = title => {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return slug ? SOURCE + '-' + slug : null
}

export const extractPostingDateIso = value => {
  const match = String(value ?? '').match(/\b([A-Z][a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,\s*(\d{4})\b/i)
  if (!match) return null
  const [, monthName, day, year] = match
  const month = MONTHS.indexOf(monthName.toLowerCase()) + 1
  if (!month) return null
  const iso = [year, String(month).padStart(2, '0'), day.padStart(2, '0')].join('-')
  const date = new Date(iso)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null
}

export const hasOfficialHomepageSignal = (html) => {
  const page = String(html ?? '')
  return /<title>\s*Numeric\s*\|\s*Transform Your Business\s*\|\s*SAP Consulting\s*<\/title>/i.test(page)
    && /<link rel=["']canonical["'] href=["']https:\/\/numerictech\.com\/["']/i.test(page)
    && /<meta property=["']og:site_name["'] content=["']Numeric["']/i.test(page)
    && /href=["']https:\/\/numerictech\.com\/careers\/["']/i.test(page)
    && /Founded in 1996 to address the looming Y2K crisis/i.test(page)
    && /17 global locations/i.test(page)
}

export const sitemapIncludesCareersUrl = xml =>
  /<loc>\s*https:\/\/numerictech\.com\/careers\/united-states\/\s*<\/loc>/i.test(String(xml ?? ''))

const readUsCareersPage = html => {
  const page = String(html ?? '')
  const document = readNativeDocument(page, { sourceRanges: true })
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const articles = document.nodes(node => node.tag === 'section' && document.hasClass(node, 'article'))

  if (canonicals.length !== 1 || canonicals[0].attrs.href !== CAREERS_URL || articles.length !== 1
    || !document.nodes(node => node.tag === 'title' && normalizeWhitespace(node.raw) === 'United States Careers - Numeric').length
    || !document.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:site_name' && node.attrs.content === 'Numeric').length
    || !document.nodes(node => node.tag === 'h1' && document.text(node) === 'United States Careers').length
    || !document.nodes(node => node.tag === 'a' && node.attrs.href === CAREERS_HUB_URL && document.text(node) === 'Careers').length) return null

  const entries = document.nodes(node => document.hasClass(node, 'entry'), articles[0])
  if (entries.length !== 1) return null
  const [entry] = entries
  const dividers = document.nodes(node => node.tag === 'hr', entry)
  if (dividers.length !== 1 || !Number.isInteger(entry.sourceCloseStart)) return null
  const [divider] = dividers

  return [page.slice(entry.sourceOpenEnd, divider.sourceStart), page.slice(divider.sourceOpenEnd, entry.sourceCloseStart)]
}

export const hasOfficialCareersSignal = html => Boolean(readUsCareersPage(html))

const readNotice = html => {
  const document = readNativeDocument(html)
  const text = normalizeWhitespace(document.text(document.nodes(node => node.tag === 'root')[0]))
  const hasApplicationEmail = document.nodes(node => node.tag === 'a'
    && node.attrs.href === APPLY_URL && document.text(node)).length > 0
  return { text, hasApplicationEmail }
}

const readNumericOpening = ({ text, hasApplicationEmail }) => {
  const match = text.match(/^([A-Z][a-z]+ \d{1,2}(?:st|nd|rd|th)?, \d{4}) Numeric Technologies Inc has openings for the position (.+?) with ((?:Bachelor|Master)['’]s degree in .+?) and (\d+) (?:yrs?|years?) of exp(?:erience)?\b/i)
  if (!match) return null

  const [, published, title, qualification, years] = match
  const postingDate = extractPostingDateIso(published)
  const identity = buildPostingId(title)
  const [, city, rawState] = text.match(/Work location is\s+([^,]+),\s*([A-Z]{2})\b/i) ?? []
  const state = rawState?.toUpperCase()
  const location = city && state && /\b(?:USA|United States)\b/i.test(text)
    ? [normalizeWhitespace(city), state, 'USA'].join(', ')
    : null
  const postalInstructions = /Please mail resumes to \d+ [^,]+, (?:Suite \d+, )?[^,]+, [A-Z]{2}[- ]+ ?\d{5}\b/i.test(text)
  const application = hasApplicationEmail ? 'email' : postalInstructions ? 'postal' : null
  const observation = { title, employer: NUMERIC_US_EMPLOYER, postingDate, location, application }

  if (!identity || !postingDate || !location || !application) {
    return { observation: { ...observation, holdReason: 'incomplete-role-or-application-evidence' }, job: null }
  }

  return {
    observation,
    job: {
      title, department: null, location, city: normalizeWhitespace(city), state, country: 'United States',
      sourceUrl: CAREERS_URL, applyUrl: application === 'email' ? APPLY_URL : CAREERS_URL,
      ...(application === 'postal' ? { applicationUrlIsGeneric: true } : {}),
      jobId: identity, requisitionId: identity, employmentType: null, remoteStatus: null,
      experienceRequired: years + (years === '1' ? ' year' : ' years'),
      minimumQualification: qualification[0].toUpperCase() + qualification.slice(1).replaceAll('’', "'"),
      preferredQualification: null, requiredSkills: [], postingDate, closingDate: null,
      jobDescription: text,
    },
  }
}

const observeIntegratorOpening = ({ text, hasApplicationEmail }) => {
  const title = text.match(/^Numeric Technologies & Systems Integrator Inc is looking for a (.+?) to provide services\b/i)?.[1]
  if (!title) return null

  return {
    title, employer: INTEGRATOR_US_EMPLOYER, postingDate: null, location: null,
    application: hasApplicationEmail ? 'email' : null, holdReason: 'different-named-legal-employer',
  }
}

const collectUsNotices = html => {
  const scopes = readUsCareersPage(html)
  nativeContract(scopes, 'Numeric Technologies verified United States careers page no longer matches the trusted first-party public jobs surface')

  const [primary, secondary] = scopes.map(readNotice)
  const current = readNumericOpening(primary)
  const otherEmployer = observeIntegratorOpening(secondary)
  nativeContract(current || otherEmployer, 'Numeric Technologies verified United States careers page no longer exposes its inline notices')

  return { jobs: current?.job ? [current.job] : [], observations: [current?.observation, otherEmployer].filter(Boolean) }
}

export const extractPublicOpenings = html => collectUsNotices(html).jobs

const defaultFetchText = async (url, { fetchImpl, signal }) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: new Error('Numeric Technologies public response exceeds the document byte limit'),
    fetchImpl: (request, init) => fetchImpl(request, { ...init, credentials: 'omit', cache: 'no-store' }),
  })
  await requireNativeHttpResponse({
    status: response.status, url: response.url, headers: new Headers(response.headers), body: null,
  }, url, { signal, context: 'Numeric Technologies public document unavailable' })
  const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(response.bodyBase64, 'base64'))
  if (/<title[^>]*>\s*(?:Just a moment|Attention Required|Access Denied|Robot Check|Verify you are human)/i.test(text)
    || /\/cdn-cgi\/challenge-platform|id=["']challenge-form["']/i.test(text)) {
    throw Object.assign(new Error('Numeric Technologies public document returned an access challenge'), {
      softFailure: true, upstreamOutage: true, abortRetries: true, accessChallenge: true,
      failureKind: 'blocked_or_access_denied', lifecycleCleanupAllowed: false, sourceScopeComplete: false,
    })
  }
  return text
}

export const createNumericTechnologiesScraper = ({ now = () => new Date().toISOString() } = {}) => ({
  async run({ fetchText = defaultFetchText, fetchImpl = globalThis.fetch, signal, now: overrideNow } = {}) {
    const read = url => {
      signal?.throwIfAborted()
      return fetchText(url, { fetchImpl, signal })
    }
    const homepageHtml = await read(HOMEPAGE_URL)
    nativeContract(hasOfficialHomepageSignal(homepageHtml),
      'Numeric Technologies verified official homepage no longer matches the trusted first-party surface')
    const sitemapXml = await read(PAGE_SITEMAP_URL)
    nativeContract(sitemapIncludesCareersUrl(sitemapXml),
      'Numeric Technologies verified sitemap no longer points to the trusted Numeric Technologies careers route')

    const { jobs, observations } = collectUsNotices(await read(CAREERS_URL))
    const verifiedAt = (overrideNow || now)()
    const result = jobs.map(job => ({
      ...job,
      company: COMPANY,
      source: SOURCE,
      companyCareerPage: CAREERS_URL,
      companyDomain: COMPANY_DOMAIN,
      atsPlatform: 'official-company-careers',
      link: job.applyUrl,
      scrapedAt: verifiedAt,
    }))
    attachSourceObservationEvidence(result, {
      source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: observations.length,
      observedVacancyCount: observations.length, sourceScopeComplete: false,
    })
    Object.defineProperty(result, 'nativeCollectionEvidence', {
      configurable: true,
      value: { ...result.nativeCollectionEvidence, observations, lifecycleCleanupAllowed: false },
    })
    return attachInventoryEvidence(result, {
      status: 'coverage-gap', surface: CAREERS_URL, firstParty: true, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: 1, verifiedAt,
      reason: 'configured-us-inline-notices-company-inventory-unproven',
    })
  },
})

export const run = async (options = {}) => createNumericTechnologiesScraper().run(options)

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
