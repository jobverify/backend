import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { PROVENTECH_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

export const PROVIDER_METADATA = PROVENTECH_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const CAREERS_ROUTE_URLS = [CAREERS_URL]

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /\bcurrent openings\b/i,
  /\bopen positions\b/i,
  /\bjob openings\b/i,
  /\bapply now\b/i,
  /boards\.greenhouse\.io/i,
  /jobs\.lever\.co/i,
  /myworkdayjobs/i,
  /darwinbox/i,
]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\s+/g, ' ')
  .trim()

export const hasPublicJobsSignal = (html = '') =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const hasVerifiedLoginShellSignal = (html = '') => {
  const page = String(html ?? '')
  const normalized = normalizeWhitespace(page)

  return /<title>\s*ProvenTech\s*<\/title>/i.test(page)
    && normalized.includes('Powered by ProvenTech')
    && normalized.includes('ProvenTech Human Resource Management System allows employees to access HR-related information.')
    && normalized.includes('Login')
    && normalized.includes('Forgot Password?')
}

export const isExpectedMissingCareerRoute = (page = {}) => {
  const rawHtml = String(page?.html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return Number(page?.status) === 404
    && /<title>\s*Page not found at \/(careers|jobs)\s*<\/title>/i.test(rawHtml)
    && normalized.includes('Page not found')
    && !hasPublicJobsSignal(rawHtml)
}

const fail = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  failureKind: 'surface_drift_or_fail_closed', sourceScopeComplete: false, ...fields,
})

const adaptPageCallback = fetchPage => async (url, init) => {
  const page = await fetchPage(url, init)
  const html = page?.body ?? page?.html
  if (typeof html !== 'string' || Buffer.byteLength(html) > 16 * 1024 * 1024) throw fail('invalid injected public publisher body')
  const response = new Response(html, { status: page.status, headers: page.headers ?? { 'content-type': 'text/html' } })
  return Object.defineProperty(response, 'url', { value: page.finalUrl ?? page.url })
}

const fetchExactPage = async (url, init, fetchImpl) => {
  const response = await fetchImpl(url, { ...init, headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' } })
  const location = response.headers.get('location')
  const target = location && URL.canParse(location, url) ? new URL(location, url) : null
  const access = isHttpAccessChallenge(response) || response.headers.get('x-vercel-mitigated') === 'challenge'
    || [401, 403, 406, 407, 423, 429, 451].includes(response.status) || target?.hostname === 'hr.proventech.in'
    || /\/(?:authwall|checkpoint|login|sign-in|signin|sso|forgot-password)(?:[/?#]|$)/i.test(target?.pathname ?? '')
  if (access || response.status !== 200 || response.url !== url) {
    void response.body?.cancel().catch(() => {})
    throw fail(`exact public response returned HTTP ${response.status}`, {
      status: response.status, httpStatus: response.status, requestedUrl: url, responseUrl: response.url,
      failureKind: access ? 'blocked_or_access_denied' : response.status >= 500 ? 'network_or_timeout' : 'surface_drift_or_fail_closed',
    })
  }
  return response
}

const readPublisher = async (reader, url) => {
  const page = await reader.read(url)
  const { titles } = activeHead(page.body)
  if (hasVerifiedLoginShellSignal(page.body) || titles.some(title => /^(?:Just a moment|Access Denied|Forbidden|Verify You Are Human|Attention Required)\b/i.test(title))) {
    throw fail('public publisher access restricted', { status: page.status, requestedUrl: url, failureKind: 'blocked_or_access_denied' })
  }
  const document = readNativeDocument(page.body)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const employer = document.nodes(node => node.tag === 'p' && /©\s+\d{4}\s+ProvenTech Pvt\. Ltd\./i.test(document.text(node)))
  if (titles.length !== 1 || titles[0] !== 'ProvenTech' || !employer.length || document.nodes(node => node.tag === 'base').length
    || canonicals.some(node => node.attrs.href !== url)) throw fail('exact public ProvenTech publisher identity changed', { requestedUrl: url })
  return document
}

const metadataLines = (document, paragraph) => {
  const lines = ['']
  for (const child of paragraph.children) {
    if (child?.tag === 'br' && !child.inert) lines.push('')
    else lines[lines.length - 1] += typeof child === 'string' ? decodeNativeEntities(child) : document.text(child)
  }
  return lines.map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean)
}

const readPublicCards = async reader => {
  const document = await readPublisher(reader, CAREERS_URL)
  const headings = document.nodes(node => node.tag === 'h1' && /^Careers at Proven\s*Tech$/i.test(document.text(node)))
  const opportunities = document.nodes(node => node.tag === 'h3' && document.hasClass(node, 'titleJob')
    && /^job opportunities$/i.test(document.text(node)))
  const lists = document.nodes(node => node.tag === 'div' && document.hasClass(node, 'jobsList'))
  const structured = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && /\bJobPosting\b/i.test(node.raw ?? ''))
  if (headings.length !== 1 || opportunities.length !== 1 || lists.length !== 1 || structured.length) {
    throw fail('current ProvenTech role-card publication changed')
  }
  const cards = document.nodes(node => node.tag === 'div' && document.hasClass(node, 'address'), lists[0])
  if (!cards.length || cards.length > 48) throw fail('current ProvenTech role-card count requires verification')
  const seen = new Set()
  const observations = cards.map(card => {
    const title = document.nodes(node => node.tag === 'h3', card)
    const metadata = document.nodes(node => node.tag === 'p' && document.hasClass(node, 'mb-0'), card)
    const [jobFamily, employmentType, worksite, ...extra] = metadata.length === 1 ? metadataLines(document, metadata[0]) : []
    const role = title.length === 1 ? document.text(title[0]) : ''
    if (!role || seen.has(role) || !jobFamily || !employmentType || !worksite || extra.length
      || document.nodes(node => ['a','button','form'].includes(node.tag), card).length) {
      throw fail('current ProvenTech role-card criteria or application declaration changed')
    }
    seen.add(role)
    const india = /^Hyderabad\.?$/i.test(worksite)
    return { title: role, jobFamily, employmentType: /^Full Time$/i.test(employmentType) ? 'Full-time' : employmentType,
      sourceWorksite: worksite, city: india ? 'Hyderabad' : null, country: india ? 'India' : null,
      criteriaPublished: false, individualRoleUrl: null, individualApplicationUrl: null }
  })
  const shared = document.nodes(node => node.tag === 'div' && node.attrs.id === 'join-us-main')
  if (shared.length !== 1 || document.nodes(node => node.tag === 'input' && node.attrs.type === 'file'
    && node.attrs.id === 'resume-file', shared[0]).length !== 1) throw fail('shared resume intake declaration changed')
  return observations
}

export const createProventechScraper = () => ({
  async run({ fetchImpl, fetchPage, now = () => new Date().toISOString(), ...options } = {}) {
    const transport = fetchImpl ?? (fetchPage ? adaptPageCallback(fetchPage) : fetch)
    const reader = createFirstPartyDocumentReader({ ...options,
      fetchImpl: (url, init) => fetchExactPage(url, init, transport),
    }, { source: SOURCE, urls: [HOMEPAGE_URL, CAREERS_URL] })
    try {
      const homepage = await readPublisher(reader, HOMEPAGE_URL)
      const careerLinks = homepage.nodes(node => node.tag === 'a' && typeof node.attrs.href === 'string'
        && /^Careers?$/i.test(homepage.text(node)) && URL.canParse(node.attrs.href, HOMEPAGE_URL))
      if (!careerLinks.some(node => new URL(node.attrs.href, HOMEPAGE_URL).href === CAREERS_URL)
          || careerLinks.some(node => new URL(node.attrs.href, HOMEPAGE_URL).href !== CAREERS_URL)) {
        throw fail('public ProvenTech Career declaration changed')
      }
      const opening = await readPublicCards(reader)
      const closing = await readPublicCards(reader)
      if (JSON.stringify(opening) !== JSON.stringify(closing)) throw fail('public ProvenTech role cards changed during closing')
      reader.check()
      const jobs = attachInventoryEvidence([], { status: 'coverage-gap', surface: CAREERS_URL,
        firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
        pagesFetched: reader.stats().requests, verifiedAt: now(), reason: 'matched-public-role-observations-without-full-individual-criteria' })
      attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: opening.length,
        observedVacancyCount: opening.length, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null })
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { opening, closing, sharedResumeDeclarationUrl: CAREERS_URL,
        sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false } })
      return jobs
    } finally { reader.close() }
  },
})

export const run = async (options = {}) => createProventechScraper().run(options)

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
