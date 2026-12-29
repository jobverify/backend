import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { withUnverifiedPublicSurface } from '../../scraper-support/utils/unverifiedPublicSurface.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { KARVY_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = KARVY_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const PARKED_HOMEPAGE_URLS = PROVIDER_METADATA.parkedHomepageUrls
export const LEGACY_HOMEPAGE_URL = PROVIDER_METADATA.legacyHomepageUrl
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const LANDER_URL = 'https://www.karvyonline.com/lander'
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary

const SUSPENSION_PATH = '/cgi-sys/suspendedpage.cgi'
const SUSPENSION_URL = new URL(SUSPENSION_PATH, LEGACY_HOMEPAGE_URL).href
const LEGACY_CAREER_URLS = [CAREERS_URL, CAREERS_URL.slice(0, -1), CAREERS_URL.slice(0, -1) + '.html']

const PUBLIC_JOB_PATTERNS = [
  /\bcurrent openings\b/i,
  /\bopen positions\b/i,
  /\bjob openings\b/i,
  /\bapply now\b/i,
  /\bjob description\b/i,
  /\bvacanc(?:y|ies)\b/i,
  /href=["'][^"']*\/jobs\/[^"']*["']/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /jobs\.lever\.co/i,
  /ashbyhq\.com/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
]
const COMPROMISED_LEGACY_HOMEPAGE_PATTERN =
  /\bkembangtoto\b|\bbandar\s+toto\b|\bsitus\s+toto\b|\btoto\s+4d\b|\btogel\b/i

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&#39;|&apos;|&rsquo;|&lsquo;|&#x27;/gi, "'")
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

export const hasPublicJobsSignal = (html = '') =>
  PUBLIC_JOB_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const hasParkedHomepageSignal = (html = '') => {
  const normalized = normalizeWhitespace(html).toLowerCase()
  return normalized.includes('porkbun marketplace')
    && normalized.includes('this domain is for sale')
    && normalized.includes('karvy.com is for sale')
    && normalized.includes('buy now price')
}

export const hasCloudflareTimeoutSignal = (html = '') => {
  const normalized = normalizeWhitespace(html).toLowerCase()

  return normalized.includes('522: connection timed out')
    && normalized.includes('connection timed out')
    && normalized.includes('cloudflare')
    && !hasPublicJobsSignal(html)
}

export const hasCompromisedLegacyHomepageSignal = (html = '') =>
  COMPROMISED_LEGACY_HOMEPAGE_PATTERN.test(normalizeWhitespace(html))
  && !hasPublicJobsSignal(html)

export const hasRedirectToLanderSignal = (html = '') => {
  const document = readNativeDocument(html, { sourceRanges: true })
  const scripts = document.nodes(node => node.tag === 'script' && node.sourceNamespace === 'html'
    && Number.isInteger(node.sourceEnd)
    && !node.attrs.src && !Object.hasOwn(node.attrs, 'nomodule')
    && /^(?:|(?:text|application)\/(?:java|ecma)script)$/i.test(node.attrs.type || ''))
  return scripts.length === 1
    && /^window\.onload\s*=\s*function\s*\(\s*\)\s*\{\s*window\.location\.href\s*=\s*(["'])\/lander\1\s*;?\s*\}\s*;?$/.test(scripts[0].raw.trim())
}

export const hasParkedLanderSignal = (html = '') => {
  const page = String(html ?? '')

  return /window\.LANDER_SYSTEM\s*=\s*["']PW["']/i.test(page)
    && /_trfd\.push\(\{ap:\s*["']parking["']\}\)/i.test(page)
    && /img1\.wsimg\.com\/parking-lander/i.test(page)
}

export const hasOfficialLegacyRootSignal = (html = '') => {
  const normalized = normalizeWhitespace(html).toLowerCase()
  return normalized.includes('leading stock broking company in india')
    && normalized.includes('mutual funds')
    && normalized.includes('open demat account online in 15 mins')
    && /href=["'][^"']*\/join-us\/career(?:\/|\.html)?["']/i.test(String(html ?? ''))
    && !hasPublicJobsSignal(html)
}

export const hasStaleCareerPageSignal = (html = '') => {
  const page = String(html ?? '')
  const normalized = normalizeWhitespace(page).toLowerCase()
  const hasResumeContact = normalized.includes('careers@karvy.com')
    || /email resume to[\s\S]*__cf_email__/i.test(page)
    || (/email resume to/i.test(page) && /\[email(?:&#160;|&nbsp;|\s)*protected\]/i.test(page))

  return /<title>\s*Career\s*<\/title>/i.test(page)
    && normalized.includes('interested to join us?')
    && normalized.includes('apply')
    && hasResumeContact
    && normalized.includes('sebi')
    && !hasPublicJobsSignal(page)
}

const findLegacyCareerLink = html => {
  const document = readVisibleNativeDocument(html)
  const urls = document.nodes(node => node.tag === 'a' && typeof node.attrs.href === 'string'
    && URL.canParse(node.attrs.href, LEGACY_HOMEPAGE_URL))
    .map(node => new URL(node.attrs.href, LEGACY_HOMEPAGE_URL).href)
  return LEGACY_CAREER_URLS.find(url => urls.includes(url))
}

const upstreamUnavailable = (fail, message, status) => Object.assign(
  fail(message, { status, failureKind: 'upstream_unavailable' }), { upstreamOutage: true },
)

export const createKarvyScraper = () => ({
  async run({ fetchPage, now = () => new Date().toISOString(), ...options } = {}) {
    return withUnverifiedPublicSurface({
      source: SOURCE, urls: [LEGACY_HOMEPAGE_URL, LANDER_URL, ...LEGACY_CAREER_URLS], options, injected: fetchPage,
    }, async ({ read, fail, responses }) => {
      const readPublisher = async url => {
        let page
        try {
          page = await read(url)
        } catch (error) {
          const receipt = responses.at(-1)
          if (receipt?.status === 302 && receipt.requestUrl === url && receipt.finalUrl === url
            && [SUSPENSION_PATH, SUSPENSION_URL].includes(receipt.location)) {
            throw upstreamUnavailable(fail, 'Karvy Online redirects to a hosting suspension page', receipt.status)
          }
          throw error
        }
        if (isHttpAccessChallenge({ headers: new Headers(page.headers) })) {
          throw Object.assign(fail('Karvy Online public response reports an access challenge', {
            status: page.status, failureKind: 'blocked_or_access_denied',
          }), { upstreamOutage: true, accessChallenge: true })
        }
        return page
      }

      const homepage = await readPublisher(LEGACY_HOMEPAGE_URL)
      if (hasCompromisedLegacyHomepageSignal(homepage.html)) {
        throw upstreamUnavailable(fail, 'Karvy legacy homepage appears compromised', homepage.status)
      }

      if (hasRedirectToLanderSignal(homepage.html)) {
        const lander = await readPublisher(LANDER_URL)
        if (hasParkedLanderSignal(lander.html) && !hasPublicJobsSignal(lander.html)) {
          throw upstreamUnavailable(fail, 'Karvy Online serves a parking page', lander.status)
        }
        throw fail('Karvy parked legacy lander requires a current publisher review', { failureKind: 'source_identity_unverified' })
      }

      const declaredCareerUrl = hasOfficialLegacyRootSignal(homepage.html) && findLegacyCareerLink(homepage.html)
      if (!declaredCareerUrl) {
        throw fail('Karvy legacy homepage requires a current first-party careers handoff review', {
          failureKind: 'source_identity_unverified',
        })
      }

      const careers = await readPublisher(declaredCareerUrl)
      if (!hasStaleCareerPageSignal(careers.html)) {
        throw fail('Karvy legacy career page requires a current publisher review', { failureKind: 'source_identity_unverified' })
      }

      return attachInventoryEvidence([], {
        status: 'coverage-gap', surface: declaredCareerUrl, firstParty: true, listingComplete: false,
        lifecycleCleanupAllowed: false, pagesFetched: responses.length, reportedTotal: null, indiaFacetCount: null,
        verifiedAt: now(), reason: 'legacy-resume-intake-with-unknown-vacancy-inventory',
      })
    })
  },
})

export const run = async (options = {}) => createKarvyScraper().run(options)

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
