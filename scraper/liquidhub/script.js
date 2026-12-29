import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { LIQUIDHUB_CATALOG as PROVIDER_METADATA } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const ROOT_URL = PROVIDER_METADATA.companyCareerPage
export const REDIRECTED_HOMEPAGE_URL = PROVIDER_METADATA.redirectedHomepageUrl

const ORIGINAL_VIEWPORT = /(<meta\s+name="viewport"\s+content="width=device-width, initial-scale=1, maximum-scale=1")\s+content=""\s*>/i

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
]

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

const defaultFetchPage = async (url, { signal } = {}) => {
  const reply = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: Error('LiquidHub public page exceeded the read boundary'),
    fetchImpl: (request, init) => fetch(request, { ...init, credentials: 'omit', cache: 'no-store' }),
  })
  return {
    ...reply,
    html: new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(reply.bodyBase64, 'base64')),
  }
}

const matchesExpectedUrl = (value, expected) => {
  try {
    const url = new URL(value)
    const expectedUrl = new URL(expected)

    return url.hostname.replace(/^www\./i, '').toLowerCase() === expectedUrl.hostname.replace(/^www\./i, '').toLowerCase()
      && url.pathname.replace(/\/+$/, '') === expectedUrl.pathname.replace(/\/+$/, '')
  } catch {
    return false
  }
}

export const hasPublicJobsSignal = (html = '') =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const hasRedirectedHomepageSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return /<title>\s*Capgemini\s*-\s*Make it real\.\s*<\/title>/i.test(rawHtml)
    && /Capgemini/i.test(normalized)
    && /Careers/i.test(normalized)
    && /About us/i.test(normalized)
}

const isAdvertisingLanding = html => {
  if (typeof html !== 'string' || !ORIGINAL_VIEWPORT.test(html)) return false
  // Browsers retain the first content attribute in the observed viewport tag.
  const document = readNativeDocument(html.replace(ORIGINAL_VIEWPORT, '$1>'))
  const mounts = document.nodes(node => node.tag === 'div' && /^_ol_one_\d+$/.test(node.attrs.id ?? ''))
  const scripts = document.nodes(node => node.tag === 'script' && !node.attrs.src).map(node => node.raw ?? '')
  const publisherContent = document.nodes(node => /^(?:nav|header|main|footer|title|h[1-6]|form|a)$/.test(node.tag))
  return mounts.length === 1 && publisherContent.length === 0
    && scripts.some(text => /https:\/\/purefindresults\.com\/sr\/\d+\/SAFEFRAME\.html/i.test(text))
    && scripts.some(text => /getElementById\('dnslink'\)/.test(text))
}

const requirePublicAccess = page => {
  if ([401, 402, 403, 406, 407, 429, 451].includes(page.status)
    || page.headers?.['cf-mitigated'] === 'challenge'
    || /cf-chl-|challenge-platform|verify you are human/i.test(page.html ?? '')) {
    throw Object.assign(Error('LiquidHub public publisher was denied or challenged'), {
      failureKind: 'blocked_or_access_denied',
      status: page.status,
      abortRetries: true,
    })
  }
  return page
}

export const createLiquidHubScraper = () => ({
  async run({ fetchPage = defaultFetchPage, signal } = {}) {
    signal?.throwIfAborted()
    let rootPage = requirePublicAccess(await fetchPage(ROOT_URL, { signal }))
    signal?.throwIfAborted()
    if (rootPage.status === 200 && rootPage.url === ROOT_URL && isAdvertisingLanding(rootPage.html)) {
      throw Object.assign(Error('LiquidHub exact-name domain now serves an advertising landing page'), {
        code: 'LIQUIDHUB_PUBLISHER_UNAVAILABLE',
        status: rootPage.status,
        failureKind: 'upstream_unavailable',
        upstreamOutage: true,
        abortRetries: true,
        inventoryEvidence: {
          status: 'coverage-gap', surface: ROOT_URL, firstParty: false, listingComplete: false, pagesFetched: 1,
          reportedTotal: null, indiaFacetCount: null, lifecycleCleanupAllowed: false,
        },
      })
    }
    if (rootPage.url === ROOT_URL && [301, 302, 307, 308].includes(rootPage.status)
      && rootPage.headers?.location === REDIRECTED_HOMEPAGE_URL) {
      rootPage = requirePublicAccess(await fetchPage(REDIRECTED_HOMEPAGE_URL, { signal }))
      signal?.throwIfAborted()
    }
    if (
      rootPage.status !== 200
      || !matchesExpectedUrl(rootPage.url, REDIRECTED_HOMEPAGE_URL)
    ) {
      throw new Error('LiquidHub verified exact-name root redirect no longer matches the Capgemini homepage surface')
    }

    if (hasPublicJobsSignal(rootPage.html)) {
      throw new Error('LiquidHub exact-name domain now appears to expose public jobs')
    }

    if (!hasRedirectedHomepageSignal(rootPage.html)) {
      throw new Error('LiquidHub verified exact-name root redirect no longer matches the Capgemini homepage surface')
    }

    return []
  },
})

export const run = async (options = {}) => createLiquidHubScraper().run(options)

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
