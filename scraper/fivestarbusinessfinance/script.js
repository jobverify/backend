import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

import { FIVE_STAR_BUSINESS_FINANCE_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = FIVE_STAR_BUSINESS_FINANCE_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CAREER_PAGE_URL = PROVIDER_METADATA.careerPageUrl

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /"@type"\s*:\s*"JobPosting"/i,
  /\bjobposting\b/i,
  /\bcurrent openings\b/i,
  /\bopen positions?\b/i,
  /\bjob openings?\b/i,
  /\bsearch jobs\b/i,
  /\bapply now\b/i,
  /\bjob description\b/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /jobs\.lever\.co/i,
  /ashbyhq\.com/i,
  /smartrecruiters/i,
  /jobvite/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /darwinbox/i,
  /peoplestrong/i,
  /successfactors/i,
  /oraclecloud/i,
  /linkedin\.com\/jobs/i,
]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;|&#x27;/gi, "'")
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&#8211;|&#8212;|&ndash;|&mdash;/gi, '-')
  .replace(/&#038;|&amp;/gi, '&')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;|&#x27;/gi, "'")
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&nbsp;|&#160;/gi, ' ')

const extractTitle = (html = '') => {
  const match = String(html ?? '').match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  return normalizeWhitespace(decodeHtmlEntities(match?.[1])) || null
}

const extractLinks = (html = '') => (
  [...String(html ?? '').matchAll(/href=["']([^"'#]+)["']/gi)]
    .map((match) => match[1].trim())
    .filter(Boolean)
)

const toAbsoluteUrl = (value, baseUrl = HOMEPAGE_URL) => {
  if (!value) return null

  try {
    return new URL(value, baseUrl).toString()
  } catch {
    return null
  }
}

const normalizeUrl = (value) => {
  try {
    return new URL(value).toString()
  } catch {
    return null
  }
}

export const extractHomepageCareersUrl = (html = '') => {
  for (const link of extractLinks(html)) {
    const absoluteUrl = toAbsoluteUrl(link, HOMEPAGE_URL)
    if (/\/careers\/?$/i.test(absoluteUrl || '')) {
      return absoluteUrl
    }
  }

  return null
}

export const hasPublicJobsSignal = (html = '') =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const hasOfficialHomepageSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return extractTitle(rawHtml) === 'Five Star Group'
    && normalized.includes('Financial Solutions For Your Business Needs')
    && normalized.includes('Five Star at a Glance')
    && normalized.includes('Branches')
    && normalized.includes('Employees')
    && normalized.includes('Five-Star Business Finance Limited')
    && normalized.includes('customercare@fivestargroup.in')
    && normalized.includes('info@fivestargroup.in')
    && normalized.includes('CIN: L65991TN1984PLC010844')
    && extractHomepageCareersUrl(rawHtml) === CAREER_PAGE_URL
    && !hasPublicJobsSignal(rawHtml)
}

export const hasOfficialCareersShellSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return extractTitle(rawHtml) === 'Careers - Five Star Group'
    && normalized.includes('Careers')
    && normalized.includes('Company Culture')
    && normalized.includes('Interested in partnering with market leader for Small Business Loans?')
    && normalized.includes('Contact us')
    && normalized.includes('Five-Star Business Finance Limited')
    && normalized.includes('info@fivestargroup.in')
    && !hasPublicJobsSignal(rawHtml)
}

const accessStatuses = new Set([401, 403, 406, 407, 423, 429, 451])
const protectedLocation = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i
const guardPublicResponse = fetchImpl => async (url, init) => {
  const response = await fetchImpl(url, init)
  if (accessStatuses.has(response.status) || isHttpAccessChallenge(response)
    || response.headers.get('x-vercel-mitigated') === 'challenge' || protectedLocation.test(response.headers.get('location') ?? '')) {
    await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
    throw firstPartyFailure(SOURCE, 'Public careers access is restricted', {
      status: response.status, requestedUrl: url, failureKind: 'blocked_or_access_denied', upstreamOutage: true,
    })
  }
  return response
}

const hasCurrentPublicationIdentity = (html, url) => {
  const document = readNativeDocument(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (canonical.length !== 1 || canonical[0].attrs.href !== url || document.nodes(node => node.tag === 'base').length > 0) return false
  if (url === HOMEPAGE_URL) {
    return document.nodes(node => node.tag === 'a' && toAbsoluteUrl(node.attrs.href) === CAREER_PAGE_URL && document.text(node) === 'Careers').length > 0
  }
  return document.nodes(node => node.tag === 'h1' && document.text(node) === 'Careers').length === 1
    && document.nodes(node => node.tag === 'h2' && document.text(node) === 'Company Culture').length === 1
}

export const createFiveStarBusinessFinanceScraper = () => ({
  async run(options = {}) {
    const { fetchPage, fetchImpl, signal, now } = options
    signal?.throwIfAborted()
    const legacyPage = Boolean(fetchPage && !fetchImpl)
    const reader = legacyPage ? null : createFirstPartyDocumentReader({ ...options, fetchImpl: guardPublicResponse(fetchImpl ?? fetch) }, {
      source: SOURCE, urls: [HOMEPAGE_URL, CAREER_PAGE_URL],
    })
    const read = async url => {
      signal?.throwIfAborted()
      if (reader) return reader.read(url)
      try {
        const page = await fetchPage(url, { signal })
        signal?.throwIfAborted()
        return { status: Number(page.status), url: normalizeUrl(page.url), body: page.html }
      } catch (error) {
        signal?.throwIfAborted()
        throw error
      }
    }
    const validate = (page, url, check, label) => {
      if (page.status !== 200 || page.url !== url || !check(page.body)
        || !legacyPage && !hasCurrentPublicationIdentity(page.body, url)) {
        throw firstPartyFailure(SOURCE, `The verified ${label} no longer matches the known first-party surface`, {
          failureKind: 'source_identity_unverified',
        })
      }
    }
    try {
      validate(await read(HOMEPAGE_URL), HOMEPAGE_URL, hasOfficialHomepageSignal, 'official homepage')
      const careerPage = await read(CAREER_PAGE_URL)
      validate(careerPage, CAREER_PAGE_URL, hasOfficialCareersShellSignal, 'careers page')
      if (reader) {
        const closing = await read(CAREER_PAGE_URL)
        validate(closing, CAREER_PAGE_URL, hasOfficialCareersShellSignal, 'closing careers page')
        if (closing.sha256 !== careerPage.sha256) {
          throw firstPartyFailure(SOURCE, 'The opening and closing careers declarations changed', { failureKind: 'coverage_gap' })
        }
      }
      const timestamp = typeof now === 'function' ? now() : now
      signal?.throwIfAborted()
      reader?.check()
      return attachInventoryEvidence([], {
        status: 'coverage-gap', surface: CAREER_PAGE_URL, firstParty: !legacyPage, listingComplete: false,
        lifecycleCleanupAllowed: false, pagesFetched: reader?.stats().requests ?? 2, reportedTotal: null, indiaFacetCount: null,
        verifiedAt: timestamp ?? new Date().toISOString(),
        reason: 'The exact Five-Star careers publication contains general company and contact information. Public role inventory is unavailable.',
      })
    } finally {
      reader?.close()
    }
  },
})

export const run = async (options = {}) => createFiveStarBusinessFinanceScraper().run(options)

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
