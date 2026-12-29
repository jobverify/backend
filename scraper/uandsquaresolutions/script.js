import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'

import { U_AND_D_SQUARE_SOLUTIONS_CATALOG as PROVIDER_METADATA } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const REDIRECT_TARGET_URL = PROVIDER_METADATA.redirectTargetUrl
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

const ABOUT_URL = new URL('/about', REDIRECT_TARGET_URL).href
const redirectStatuses = new Set([301, 302, 303, 307, 308])
const publisherRedirects = new Set(['http://www.mspsquare.com/', 'https://www.mspsquare.com/', REDIRECT_TARGET_URL])

const failContract = (message) => Object.assign(new Error(message), {
  abortRetries: true, failureKind: 'surface_drift_or_fail_closed', lifecycleCleanupAllowed: false, sourceScopeComplete: false,
})

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const hasLegacyHomepageSignal = (html) => {
  const normalized = normalizeWhitespace(html)

  return normalized.includes('MSP Square')
    && normalized.includes('About')
    && normalized.includes('Contact')
    && normalized.includes('Managed Helpdesk')
    && normalized.includes('Managed Security SOC')
    && normalized.includes('Resource Bank')
}

const hasPublisherTitleAndCanonical = (html, document, knownTitle, expectedUrl) => {
  const { titles } = activeHead(html)
  const canonicals = document.nodes((node) => node.tag === 'link' && node.attrs.rel === 'canonical')
  return titles.length === 1 && titles[0] === knownTitle && canonicals.length === 1
    && URL.canParse(canonicals[0].attrs.href) && new URL(canonicals[0].attrs.href).href === expectedUrl
}

const hasCurrentHomepageSignal = (html) => {
  const document = readNativeDocument(html)
  if (!hasPublisherTitleAndCanonical(html, document, 'MSP Square | Scale your team, not your cost', REDIRECT_TARGET_URL)) return false
  const headings = document.nodes((node) => node.tag === 'h1').map(document.text)
  const links = document.nodes((node) => node.tag === 'a')
  return headings.includes('Scale your team, not your cost.')
    && [['/services', 'Services'], ['/about', 'About'], ['/why-msp-square', 'Why MSP Square']].every(([href, text]) =>
      links.some((node) => node.attrs.href === href && document.text(node) === text))
}

export const hasRedirectedHomepageSignal = (html = '') => hasCurrentHomepageSignal(html) || hasLegacyHomepageSignal(html)

const hasCurrentAboutSignal = (html) => {
  const document = readNativeDocument(html)
  return hasPublisherTitleAndCanonical(html, document, 'About | MSP Square Website', ABOUT_URL)
    && document.nodes((node) => node.tag === 'p' && /^Delivery by U&D Square,.+delivery company\.$/.test(document.text(node))).length === 1
}

export const pageExposesPublicJobListings = (html = '') =>
  /career|careers|jobs|apply now|system administrator/i.test(String(html ?? ''))

const readPublisherResponse = async (url, { fetchImpl, signal }) => {
  const page = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: failContract('U&D Square publisher response exceeds the public read bound'),
    fetchImpl: async (target, init) => {
      const response = await fetchImpl(target, { ...init, credentials: 'omit' })
      if (response.url !== target || !redirectStatuses.has(response.status) || isHttpAccessChallenge(response)) {
        await requireNativeHttpResponse(response, target, { context: 'U&D Square publisher', signal: init.signal, callerSignal: signal })
      }
      return response
    },
  })
  const html = Buffer.from(page.bodyBase64, 'base64').toString('utf8')
  if (activeHead(html).titles.some((title) => /^(?:Access Denied|Just a moment|Verify you are human|Request Rejected)\b/i.test(title))) {
    throw Object.assign(failContract('U&D Square publisher returned an access challenge'), {
      status: page.status, httpStatus: page.status, accessChallenge: true, softFailure: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied',
    })
  }
  if (page.status === 200 && !/^text\/html(?:;|$)/i.test(page.headers['content-type'] ?? '')) {
    throw failContract('U&D Square publisher no longer returns the verified HTML representation')
  }
  return { status: page.status, location: page.headers.location, html }
}

const readRedirectedHomepage = async (options) => {
  let url = HOMEPAGE_URL
  const seen = new Set([url])
  for (;;) {
    const page = await readPublisherResponse(url, options)
    if (page.status === 200) {
      if (url !== REDIRECT_TARGET_URL) throw failContract('U&D Square did not reach the verified MSP Square homepage')
      return { html: page.html, pagesFetched: seen.size }
    }
    const next = page.location && URL.canParse(page.location, url) ? new URL(page.location, url).href : null
    if (!publisherRedirects.has(next) || seen.has(next)) {
      throw failContract('U&D Square redirect left the verified MSP Square homepage chain')
    }
    seen.add(next)
    url = next
  }
}

export const createUAndDSquareSolutionsScraper = () => ({
  async run({ fetchText, fetchImpl = globalThis.fetch, signal } = {}) {
    signal?.throwIfAborted()
    const options = { fetchImpl, signal }
    const homepage = fetchText ? { html: await fetchText(HOMEPAGE_URL), pagesFetched: 1 } : await readRedirectedHomepage(options)
    const currentPublisher = hasCurrentHomepageSignal(homepage.html)

    if (!currentPublisher && !hasLegacyHomepageSignal(homepage.html)) {
      throw failContract('The U&D Square Solutions first-party domain no longer matches the verified MSP Square handoff')
    }

    const requireNoHiringSignal = (html) => {
      if (pageExposesPublicJobListings(html)) throw failContract('The U&D Square Solutions first-party domain now exposes public careers or job listings')
    }
    requireNoHiringSignal(homepage.html)

    if (currentPublisher) {
      const about = fetchText ? { status: 200, html: await fetchText(ABOUT_URL) } : await readPublisherResponse(ABOUT_URL, options)
      if (about.status !== 200 || !hasCurrentAboutSignal(about.html)) {
        throw failContract('The MSP Square About page no longer declares the verified U&D Square delivery organization')
      }
      requireNoHiringSignal(about.html)
    }

    return attachInventoryEvidence([], {
      status: 'coverage-gap', surface: REDIRECT_TARGET_URL, firstParty: true, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: homepage.pagesFetched + Number(currentPublisher),
      reportedTotal: null, indiaFacetCount: null, verifiedAt: new Date().toISOString(),
      reason: 'verified-msp-square-publisher-without-public-vacancy-surface',
    })
  },
})

export const run = async (options = {}) => createUAndDSquareSolutionsScraper().run(options)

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
