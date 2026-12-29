import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'

import REPHRASE_AI_CATALOG from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = REPHRASE_AI_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const HOMEPAGE_URL = PROVIDER_METADATA.officialHomepageUrl
export const ABOUT_URL = PROVIDER_METADATA.aboutPageUrl
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const JOBS_URL = PROVIDER_METADATA.jobsPageUrl
export const COMMON_ROUTE_URLS = [ABOUT_URL, CAREERS_URL, JOBS_URL]
const accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const recruitmentLabel = /\b(?:career|careers|jobs?|apply|open (?:roles?|positions?)|current openings|join our team|hiring|vacanc(?:y|ies))\b/i
const atsLink = /\b(?:lever|greenhouse|ashby|jobvite|workday|smartrecruiters|bamboohr|breezy|recruitee)\b/i
const careersEmail = 'mailto:careers@rephraseai.com'
const scopeHold = { abortRetries: true, softFailure: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false }

function publisherError(message) {
  return Object.assign(new Error(`Rephrase.ai ${message}`), scopeHold, { failureKind: 'surface_drift_or_fail_closed' })
}

function hasChallengeHeader(response) {
  return isHttpAccessChallenge(response) || response.headers?.get?.('x-vercel-mitigated')?.trim().toLowerCase() === 'challenge'
}

function accessFailure(response, url, accessChallenge) {
  return Object.assign(buildHttpError(response, url), scopeHold, {
    failureKind: 'blocked_or_access_denied', upstreamOutage: true, accessChallenge,
  })
}

async function readPublicHtml(url, { fetchImpl, signal }) {
  const page = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: publisherError('public response exceeded the body limit'),
    fetchImpl: async (target, options) => {
      const response = await fetchImpl(target, { ...options, credentials: 'omit' })
      const challenge = hasChallengeHeader(response)
      if (!challenge && response.status === 200 && response.url === url) return response
      void disposeResponseBody(response, { bestEffort: true }).catch(() => {})
      if (challenge || accessStatuses.has(response.status)) throw accessFailure(response, url, challenge)
      if (response.status !== 200) throw Object.assign(buildHttpError(response, url), scopeHold)
      throw publisherError('public response final URL changed')
    },
  })
  if (!/^text\/html(?:;|$)/i.test(page.headers['content-type'] ?? '')) throw publisherError('public publisher content type changed')
  return { status: page.status, url: page.url, headers: new Headers(page.headers), html: Buffer.from(page.bodyBase64, 'base64').toString('utf8') }
}

const normalizeWhitespace = (value) => {
  const normalized = String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const stripTags = (value) => normalizeWhitespace(String(value ?? '').replace(/<[^>]+>/g, ' '))

const getPageHtml = (page = {}) => String(page.html ?? page.text ?? page.body ?? '')

export const extractSuspiciousCareerLinks = (html, baseUrl = HOMEPAGE_URL) => {
  const links = []
  const source = String(html ?? '')
  const signalPattern =
    /\b(career|careers|job|jobs|apply|open roles|current openings|join our team)\b/i
  const atsPattern =
    /\b(lever|greenhouse|ashby|jobvite|workday|smartrecruiters|bamboohr|breezy|recruitee)\b/i

  for (const match of source.matchAll(/<a\b[^>]*href=(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = normalizeWhitespace(match[2])
    const text = stripTags(match[3]) || ''
    const combined = `${href || ''} ${text}`

    if (!signalPattern.test(combined) && !atsPattern.test(combined)) {
      continue
    }

    try {
      links.push(new URL(href || '', baseUrl).href)
    } catch {
      if (href) links.push(href)
    }
  }

  return [...new Set(links)]
}

export const hasHomepageSignal = (html) => {
  const source = String(html ?? '')

  return /<title>\s*Rephrase AI \| Free AI Rephraser for Better Writing\s*<\/title>/i.test(source)
    && /support@rephraseai\.com/i.test(source)
    && /\bAI (writing assistant|rephraser|rewriting tools?)\b/i.test(source)
}

export const hasVercelSecurityCheckpointSignal = (html) => {
  const source = String(html ?? '')
  const normalized = normalizeWhitespace(source)?.toLowerCase() || ''

  return /<title>\s*Vercel Security Checkpoint\s*<\/title>/i.test(source)
    && normalized.includes('vercel')
    && normalized.includes('security checkpoint')
}

export const hasNotFoundSignal = (html) => {
  const source = String(html ?? '')

  return /\b404\b/i.test(source)
    && /Oops!\s*The page you're looking for doesn't exist\./i.test(source)
}

export const isVerifiedVercelCheckpointPage = (page = {}, requestedUrl = '') =>
  Number(page.status) === 429
  && String(page.url || requestedUrl) === requestedUrl
  && hasVercelSecurityCheckpointSignal(getPageHtml(page))

function identifyPublisher(html, url, title) {
  const { titles, metas } = activeHead(html)
  const document = readNativeDocument(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const site = metas.filter(meta => meta.property === 'og:site_name')
  const target = canonical[0]?.attrs.href
  if (titles.length !== 1 || titles[0] !== title || canonical.length !== 1 || !URL.canParse(target)
    || new URL(target).href !== url || site.length !== 1 || site[0].content !== OFFICIAL_BRAND_NAME) {
    throw publisherError('current publisher identity changed')
  }
  const visible = readVisibleNativeDocument(html, { strict: true })
  const headings = visible.nodes(node => node.tag === 'h1')
  const expected = url === HOMEPAGE_URL ? OFFICIAL_BRAND_NAME : 'Careers at Rephrase AI'
  if (headings.length !== 1 || visible.text(headings[0]) !== expected) throw publisherError('current publisher heading changed')
  return { document, visible }
}

function recruitmentLinks(visible, url) {
  return visible.nodes(node => node.tag === 'a' && node.attrs.href).flatMap(node => {
    const label = `${visible.text(node)} ${node.attrs['aria-label'] ?? ''}`.trim()
    const href = node.attrs.href
    if (href === careersEmail) return []
    if (!recruitmentLabel.test(label) && !recruitmentLabel.test(href) && !atsLink.test(href)) return []
    return [{ label, url: URL.canParse(href, url) ? new URL(href, url).href : href }]
  })
}

function declaredCareers(html) {
  const { visible } = identifyPublisher(html, HOMEPAGE_URL, 'Rephrase AI | Free AI Rephraser for Better Writing')
  const links = recruitmentLinks(visible, HOMEPAGE_URL)
  if (!links.length) return null
  if (links.some(link => link.url !== CAREERS_URL || !/^Careers$/i.test(link.label))) {
    throw publisherError('current public hiring link requires a new source review')
  }
  return CAREERS_URL
}

function readClosure(html) {
  const { document, visible } = identifyPublisher(html, CAREERS_URL, 'Careers at Rephrase AI')
  const main = visible.nodes(node => node.tag === 'main' && node.attrs.id === 'main-content')
  const scope = main[0]
  const notices = scope ? document.nodes(node => node.tag === 'p' && visible.text(node) === 'No open roles right now.', scope) : []
  const contact = scope ? document.nodes(node => node.tag === 'a' && node.attrs.href === careersEmail, scope) : []
  const forms = scope ? document.nodes(node => node.tag === 'form', scope) : []
  const postings = document.nodes(node => /\bJobPosting\b/i.test(node.attrs.itemtype ?? '') || Object.hasOwn(node.attrs, 'data-job-id')
    || node.tag === 'script' && node.attrs.type === 'application/ld+json' && /"JobPosting"/.test(node.raw ?? ''))
  if (main.length !== 1 || notices.length !== 1 || contact.length !== 1 || forms.length || postings.length || visible.frames().length
    || activeRecruitmentNavigationDeclarations(html).length || recruitmentLinks(visible, CAREERS_URL).some(link => link.url !== CAREERS_URL)) {
    throw publisherError('current careers vacancy declaration requires a new source review')
  }
  return { announcement: visible.text(notices[0]), contactOnly: contact[0].attrs.href, content: visible.text(scope) }
}

export const createRephraseAiScraper = () => ({
  async run({ fetchPage, fetchText, fetchImpl = globalThis.fetch, signal, now = () => new Date() } = {}) {
    const request = fetchPage ?? (fetchText
      ? async url => ({ status: 200, url, html: await fetchText(url, { signal }) })
      : url => readPublicHtml(url, { fetchImpl, signal }))
    const read = async url => {
      signal?.throwIfAborted()
      const page = await request(url, { signal })
      signal?.throwIfAborted()
      const html = getPageHtml(page)
      const response = { status: Number(page.status), url: page.url ?? url, headers: new Headers(page.headers) }
      const challenge = hasChallengeHeader(response) || hasVercelSecurityCheckpointSignal(html)
      if (challenge || accessStatuses.has(response.status)) throw accessFailure(response, url, challenge)
      if (response.status !== 200) throw Object.assign(buildHttpError(response, url), scopeHold)
      if (response.url !== url) throw publisherError('public response final URL changed')
      return html
    }

    const homepage = await read(HOMEPAGE_URL)
    const declared = hasHomepageSignal(homepage) && !extractSuspiciousCareerLinks(homepage).length ? null : declaredCareers(homepage)
    if (!declared) return attachInventoryEvidence([], {
      status: 'coverage-gap', surface: HOMEPAGE_URL, firstParty: true, listingComplete: false, pagesFetched: 1,
      reportedTotal: null, indiaFacetCount: null, verifiedAt: now(), lifecycleCleanupAllowed: false,
      reason: 'The first-party publisher has no currently declared careers inventory.',
    })

    const opening = readClosure(await read(declared))
    const closing = readClosure(await read(declared))
    if (opening.content !== closing.content) throw publisherError('visible careers publication changed during the closing check')
    const jobs = attachInventoryEvidence([], { status: 'verified-empty', surface: declared, firstParty: true,
      listingComplete: true, pagesFetched: 3, reportedTotal: 0, indiaFacetCount: 0, verifiedAt: now(),
      lifecycleCleanupAllowed: false, reason: 'The configured first-party Careers publisher confirmed that no roles are open.' })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
      source: SOURCE, declaredCareersUrl: declared, announcement: opening.announcement, contactOnly: opening.contactOnly,
      configuredCareersCount: 0, companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    } })
    return jobs
  },
})

export const run = async (options = {}) => createRephraseAiScraper().run(options)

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
