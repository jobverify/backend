import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

import { IVISTEC_PARTNERS_INDIA_PRIVATE_LIMITED_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = IVISTEC_PARTNERS_INDIA_PRIVATE_LIMITED_CATALOG.source
export const HOMEPAGE_URL = IVISTEC_PARTNERS_INDIA_PRIVATE_LIMITED_CATALOG.homepageUrl
export const ABOUT_URL = IVISTEC_PARTNERS_INDIA_PRIVATE_LIMITED_CATALOG.officialAboutPageUrl
export const CONTACT_URL = IVISTEC_PARTNERS_INDIA_PRIVATE_LIMITED_CATALOG.officialContactPageUrl

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<br\s*\/?>/gi, ' ')
  .replace(/<\/(p|div|li|section|article|h[1-6]|nav|a)>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\s+/g, ' ')
  .trim()

const links = (document, url) => document.nodes(node => node.tag === 'a' && typeof node.attrs.href === 'string'
  && URL.canParse(node.attrs.href, url)).map(node => ({ url: new URL(node.attrs.href, url).href, text: document.text(node) }))

const readOfficialPage = (html, url, title, heading) => {
  const document = readNativeDocument(html)
  const { titles } = activeHead(html)
  const headings = document.nodes(node => node.tag === 'h1')
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (titles.length !== 1 || titles[0] !== title || headings.length !== 1 || document.text(headings[0]) !== heading
    || document.nodes(node => node.tag === 'base').length || canonicals.length > 1
    || canonicals.some(node => node.attrs.href !== url)) return null
  const navigation = links(document, url)
  return [[HOMEPAGE_URL, 'Home'], [ABOUT_URL, 'About'], [CONTACT_URL, 'Contact Us']]
    .every(([href, label]) => navigation.some(link => link.url === href && link.text === label)) ? document : null
}

const readCurrentHome = (html) => readOfficialPage(html, HOMEPAGE_URL, 'Vistec Partners | AI-Powered Revenue Cycle & Care Management',
  'A Smarter Revenue Cycle Strategy for Your Practice Vistec Partners')

const hasCurrentAbout = (html) => Boolean(readOfficialPage(html, ABOUT_URL, 'About | Vistec Partners', 'About Vistec Partners'))

const hasCurrentContact = (html) => {
  const document = readOfficialPage(html, CONTACT_URL, 'Contact Us | Vistec Partners', 'Contact Us')
  return Boolean(document && document.nodes(node => document.hasClass(node, 'office')).some(office => {
    const branding = document.nodes(node => /^h[2-4]$/.test(node.tag), office)
    const address = document.nodes(node => node.tag === 'address', office)
    return branding.some(node => document.text(node) === 'Vistec Partners') && address.length === 1
      && document.text(address[0]) === 'A-43, Ground Floor Sector-63, NOIDA UP 201301'
  }))
}

const hasHistoricalHomepage = (html) => {
  const normalized = normalizeWhitespace(html)
  return normalized.includes('Transforming Healthcare with AI-Powered Solutions')
    && normalized.includes('Bringing automation, efficiency, and patient-centered care across the healthcare continuum.')
    && normalized.includes('Operations Team')
}

export const hasOfficialHomepageSignal = (html = '') => Boolean(readCurrentHome(html)) || hasHistoricalHomepage(html)

export const hasOfficialAboutSignal = (html = '') => {
  if (hasCurrentAbout(html)) return true
  const normalized = normalizeWhitespace(html)
  return normalized.includes('About Vistec Partners')
    && normalized.includes('At Vistec Partners, we are reimagining the future of healthcare.')
    && normalized.includes('Schedule a Consultation')
}

export const hasOfficialContactSignal = (html = '') => {
  if (hasCurrentContact(html)) return true
  const normalized = normalizeWhitespace(html)
  return normalized.includes('Contact Us')
    && normalized.includes('Vistec Partners')
    && (normalized.includes('Noida, India') || normalized.includes('A-43, Ground Floor Sector-63') || normalized.includes('NOIDA UP 201301'))
    && (normalized.includes('contact@vistecpartners.com') || normalized.includes('info@vistecpartners.com'))
}

export const hasNoPublicCareersSignal = (html = '', url = HOMEPAGE_URL) => {
  const document = readNativeDocument(html)
  return !document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json'
    && /"@type"\s*:\s*"JobPosting"/.test(node.raw ?? '')).length
    && !links(document, url).some(link => /\b(?:careers?|jobs?|join[- ]us|join with us|join our team|openings?|hiring|vacanc(?:y|ies))\b/i
      .test(`${link.url} ${link.text}`))
}

const fail = (message, details = {}) => Object.assign(new Error(message), {
  abortRetries: true,
  failureKind: 'surface_drift_or_fail_closed',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  ...details,
})

const defaultFetchText = async (url, { fetchImpl = fetch, signal } = {}) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: fail('Vistec public response exceeds the read bound', { requestedUrl: url }),
    fetchImpl: async (request, options) => {
      const received = await fetchImpl(request, {
        ...options,
        credentials: 'omit',
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
      })
      const details = { requestedUrl: url, finalUrl: received.url, status: received.status }
      let error
      if (received.headers.get('cf-mitigated') === 'challenge' || received.headers.get('x-amzn-waf-action') === 'challenge'
        || [401, 403, 406, 407, 429, 451].includes(received.status)) {
        error = fail('Vistec public publisher access blocked', { ...details, failureKind: 'blocked_or_access_denied' })
      } else if (received.status >= 500 || received.status === 408) {
        error = fail(`Vistec public publisher returned HTTP ${received.status}`, {
          ...details, failureKind: 'network_or_timeout', abortRetries: false,
        })
      } else if (received.status !== 200 || received.url !== url
        || !/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(received.headers.get('content-type') ?? '')) {
        error = fail('Vistec exact public publisher status, URL or representation changed', details)
      }
      if (error) {
        void received.body?.cancel().catch(() => {})
        throw error
      }
      return received
    },
  })
  const body = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.from(response.bodyBase64, 'base64'))
  if (/<title[^>]*>\s*(?:Just a moment|Access Denied|Forbidden)\b/i.test(body)) {
    throw fail('Vistec public publisher access blocked', {
      requestedUrl: url, finalUrl: response.url, status: response.status, failureKind: 'blocked_or_access_denied',
    })
  }
  return body
}

export const createIvistecPartnersIndiaPrivateLimitedScraper = () => ({
  async run({ fetchImpl, signal, fetchText = (url) => defaultFetchText(url, { fetchImpl, signal }),
    now = () => new Date().toISOString() } = {}) {
    const homepageHtml = await fetchText(HOMEPAGE_URL)
    const current = Boolean(readCurrentHome(homepageHtml))
    if (!current && !hasHistoricalHomepage(homepageHtml)) {
      throw fail('iVistec Partners India Private Limited verified homepage no longer matches the pinned official surface')
    }
    if (!hasNoPublicCareersSignal(homepageHtml)) {
      throw fail('iVistec Partners India Private Limited public careers surface appeared on the verified homepage')
    }

    const aboutHtml = await fetchText(ABOUT_URL)
    if (!(current ? hasCurrentAbout(aboutHtml) : hasOfficialAboutSignal(aboutHtml))) {
      throw fail('iVistec Partners India Private Limited verified about page no longer matches the pinned official surface')
    }
    if (!hasNoPublicCareersSignal(aboutHtml, ABOUT_URL)) {
      throw fail('iVistec Partners India Private Limited public careers surface appeared on the verified about page')
    }

    const contactHtml = await fetchText(CONTACT_URL)
    if (!(current ? hasCurrentContact(contactHtml) : hasOfficialContactSignal(contactHtml))) {
      throw fail('iVistec Partners India Private Limited verified contact page no longer matches the pinned official surface')
    }
    if (!hasNoPublicCareersSignal(contactHtml, CONTACT_URL)) {
      throw fail('iVistec Partners India Private Limited public careers surface appeared on the verified contact page')
    }

    const jobs = attachInventoryEvidence([], {
      status: 'coverage-gap', surface: HOMEPAGE_URL, firstParty: true, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: 3, verifiedAt: now(), reason: 'vistec-brand-contact-and-legal-employer-vacancy-inventory-unverified',
    })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
      source: SOURCE, registeredCompanyName: IVISTEC_PARTNERS_INDIA_PRIVATE_LIMITED_CATALOG.companyName,
      brand: IVISTEC_PARTNERS_INDIA_PRIVATE_LIMITED_CATALOG.officialBrandName,
      brandOfficeLocation: IVISTEC_PARTNERS_INDIA_PRIVATE_LIMITED_CATALOG.officialBrandOfficeLocation, legalEmployerVerified: false,
      aboutPage: ABOUT_URL, contactPage: CONTACT_URL, sourceScopeComplete: false,
      companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
    } })
    return jobs
  },
})

export const run = async (options = {}) => createIvistecPartnersIndiaPrivateLimitedScraper().run(options)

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
