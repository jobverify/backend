import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'airendertechnologypvtltd'
export const COMPANY = 'aiRender Technology Pvt Ltd'
export const HOMEPAGE_URL = 'https://airender.co.in/'
export const CAREERS_ROUTE_URLS = [
  'https://airender.co.in/careers/',
  'https://airender.co.in/career/',
  'https://airender.co.in/jobs/',
  'https://airender.co.in/join-us/',
  'https://airender.co.in/current-openings/',
  'https://airender.co.in/openings/',
  'https://airender.co.in/work-with-us/',
]

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /"@type"\s*:\s*"JobPosting"/i,
  /\bjobposting\b/i,
  /jobs\.lever\.co/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /ashbyhq\.com/i,
  /workable\.com/i,
  /smartrecruiters/i,
  /jobvite/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /\bcurrent openings\b/i,
  /\bopen positions\b/i,
  /\bjob openings\b/i,
  /\bsearch jobs\b/i,
  /\bapply now\b/i,
  /\bjob description\b/i,
]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

export const extractBundlePath = (html) => {
  const match = /<script\b[^>]*\bsrc=["']([^"']*\/static\/js\/main\.[^"']+\.js)["']/i.exec(
    String(html ?? ''),
  )

  return match?.[1] ?? null
}

export const hasOfficialHomepageSignal = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return /<title[^>]*>\s*aiRender\s*<\/title>/i.test(rawHtml)
    && rawHtml.includes('You need to enable JavaScript to run this app.')
    && /<div[^>]+id=["']root["'][^>]*><\/div>/i.test(rawHtml)
    && extractBundlePath(rawHtml) !== null
    && normalized === 'aiRender You need to enable JavaScript to run this app.'
}

export const hasVerifiedClientBundleSignal = (bundleJs) => {
  const rawJs = String(bundleJs ?? '')

  return rawJs.includes('account_name:"Airender Technology Private Limited"')
    && rawJs.includes('company_address:"H-005, Vijetha Elysium, Hagadur Road, Whitefield, Bangalore, Karnataka, India. PIN 560066"')
    && rawJs.includes('children:"Contact Us"')
    && rawJs.includes('children:"Join us"')
}

export const hasPublicJobsSignal = (content) =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(content ?? '')))

export const isVerifiedMissingCareerRoute = (page = {}) =>
  Number(page?.status) === 404
  && /<title[^>]*>\s*404 Not Found\s*<\/title>/i.test(String(page?.html ?? ''))
  && normalizeWhitespace(page?.html).toLowerCase() === '404 Not Found 404 Not Found nginx/1.24.0 (Ubuntu)'.toLowerCase()
  && !hasPublicJobsSignal(page?.html)

export const isVerifiedSpaFallbackRoute = (page = {}, routeUrl, homepageHtml) =>
  Number(page?.status) === 200
  && page?.url === routeUrl
  && hasOfficialHomepageSignal(page?.html)
  && String(page?.html ?? '') === String(homepageHtml ?? '')
  && !hasPublicJobsSignal(page?.html)

const bundlePathPattern = /^\/static\/js\/main\.[a-f0-9]+\.js$/i
const ownsBundle = (url, kind) => {
  const target = new URL(url)
  return kind === 'javascript' && target.origin === new URL(HOMEPAGE_URL).origin && !target.search
    && bundlePathPattern.test(target.pathname)
}

async function readCurrentPublisher(options) {
  const reader = createCurrentNativeReader(options, { source: SOURCE, admitted: [[HOMEPAGE_URL, 'html']],
    learnedURL: ownsBundle, requestLimit: 2 })
  const requireScope = (condition, message) => {
    if (!condition) throw firstPartyFailure(SOURCE, message, { failureKind: 'coverage_gap', sourceScopeComplete: false })
  }
  const responses = () => reader.stats().receipts.map(({ requestedUrl, finalUrl, status, bodyComplete, bytes, sha256 }) =>
    ({ url: requestedUrl, finalUrl, status, bodyComplete, bytes, sha256 }))
  const scope = { source: SOURCE, sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyIndiaTotal: null, companyGlobalTotal: null }
  try {
    const homepage = await reader.read(HOMEPAGE_URL)
    if (activeHead(homepage.body).titles.some(title => /^(?:checking your browser|just a moment|forbidden|access denied|verify (?:that )?you are human)\b/i.test(title))) {
      throw firstPartyFailure(SOURCE, 'the configured homepage returned an access interstitial', { status: homepage.status,
        accessChallenge: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied', sourceScopeComplete: false })
    }
    const document = readNativeDocument(homepage.body)
    const scripts = document.nodes(node => node.tag === 'script' && bundlePathPattern.test(node.attrs.src ?? ''))
    requireScope(hasOfficialHomepageSignal(homepage.body) && !hasPublicJobsSignal(homepage.body)
      && !document.nodes(node => node.tag === 'base').length && scripts.length === 1,
    'the configured aiRender site identity or client declaration changed')
    const bundleUrl = new URL(scripts[0].attrs.src, HOMEPAGE_URL).href
    reader.allow(bundleUrl, 'javascript')
    const { body } = await reader.read(bundleUrl)
    requireScope(hasVerifiedClientBundleSignal(body) && !hasPublicJobsSignal(body), 'current client employer identity or recruiting surface changed')

    const contactAnchor = /href:"#contact",className:"login",children:\(0,[\w$.]+\)\("li",\{children:"Join us"/g
    const contactRoute = /href:"#contact",className:"login",to:"\/contact",onClick:[^{}]{1,120},children:\(0,[\w$.]+\)\("li",\{children:"Join us"/g
    const contactTitle = /className:"home-contact-join-form-title",children:"Join us"/g
    requireScope([...body.matchAll(/children:"Join us"/g)].length === 4 && [...body.matchAll(contactAnchor)].length === 1
      && [...body.matchAll(contactRoute)].length === 1 && [...body.matchAll(contactTitle)].length === 2,
    'the current Join us controls no longer resolve to the reviewed contact declarations')
    reader.check()

    const jobs = []
    const audit = { ...scope, responses: responses(), publisher: 'Airender Technology Private Limited',
      contactNavigationCount: 2, contactHeadingCount: 2, contactRoutesOpened: false, programExecuted: false }
    attachSourceObservationEvidence(jobs, { ...scope, recordKind: 'hiring-signals', observedRecordCount: 0, observedVacancyCount: 0 })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: HOMEPAGE_URL, firstParty: true, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: 2, reportedTotal: null, indiaFacetCount: null,
      reason: 'The verified aiRender client declares corporate contact controls. India and company vacancy totals remain unknown.' })
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error instanceof Error) Object.defineProperty(error, 'nativeCollectionEvidence', {
      value: { ...scope, responses: responses() }, configurable: true,
    })
    throw error
  } finally {
    reader.close()
  }
}

export const createAiRenderTechnologyPvtLtdScraper = () => ({
  async run(options = {}) {
    const { fetchPage } = options
    if (fetchPage === undefined) return readCurrentPublisher(options)

    const homepage = await fetchPage(HOMEPAGE_URL)

    if (homepage.status !== 200 || !hasOfficialHomepageSignal(homepage.html)) {
      throw new Error('aiRender Technology Pvt Ltd verified official homepage no longer matches the known public surface')
    }

    if (hasPublicJobsSignal(homepage.html)) {
      throw new Error('aiRender Technology Pvt Ltd homepage now appears to expose public jobs')
    }

    const bundlePath = extractBundlePath(homepage.html)
    if (!bundlePath) {
      throw new Error('aiRender Technology Pvt Ltd homepage no longer exposes the verified client bundle')
    }

    const bundleUrl = new URL(bundlePath, HOMEPAGE_URL).toString()
    const bundlePage = await fetchPage(bundleUrl)

    if (bundlePage.status !== 200 || !hasVerifiedClientBundleSignal(bundlePage.html)) {
      throw new Error('aiRender Technology Pvt Ltd verified client bundle no longer matches the known first-party company identity')
    }

    if (hasPublicJobsSignal(bundlePage.html)) {
      throw new Error('aiRender Technology Pvt Ltd client bundle now appears to expose public jobs')
    }

    for (const routeUrl of CAREERS_ROUTE_URLS) {
      const routePage = await fetchPage(routeUrl)

      if (
        !isVerifiedMissingCareerRoute(routePage)
        && !isVerifiedSpaFallbackRoute(routePage, routeUrl, homepage.html)
      ) {
        throw new Error(`aiRender Technology Pvt Ltd verified no-public-careers route changed: ${routePage.url || routeUrl}`)
      }
    }

    return []
  },
})

export const run = async (options = {}) => createAiRenderTechnologyPvtLtdScraper().run(options)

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
