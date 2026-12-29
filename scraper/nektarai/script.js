import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { NEKTAR_AI_CATALOG } from './catalog.js'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = NEKTAR_AI_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const OPEN_ROLES_URL = PROVIDER_METADATA.officialOpenRolesUrl
export const CURRENT_OPEN_ROLES_URL = PROVIDER_METADATA.currentOpenRolesUrl
export const APPLY_FORM_URL = PROVIDER_METADATA.officialApplyFormUrl
export const FIRST_PARTY_TIMEOUT_URLS = [HOMEPAGE_URL, CAREERS_URL]

const ROLE_TITLE_PATTERN =
  /<(?:a|h[1-6]|li|p|div|span)[^>]*>\s*[^<]{0,120}\b(?:engineer|developer|designer|manager|sales|marketing|product|operations|analyst|architect|scientist|intern|lead|consultant|executive)\b[^<]{0,120}<\/(?:a|h[1-6]|li|p|div|span)>/i

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&#39;|&apos;|&#x27;|&#8217;|&rsquo;/gi, "'")
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const normalizeText = (value) => normalizeWhitespace(value).toLowerCase()

const normalizeComparableUrl = (value) => {
  try {
    const url = new URL(String(value ?? ''))
    url.hash = ''
    url.search = ''
    if (url.pathname.length > 1) {
      url.pathname = url.pathname.replace(/\/+$/, '')
    }
    return url.toString()
  } catch {
    return String(value ?? '').replace(/\/+$/, '')
  }
}

const sameUrl = (left, right) => normalizeComparableUrl(left) === normalizeComparableUrl(right)

export const isExpectedTimedOutSurface = (surface = {}) =>
  surface?.errorKind === 'timeout'
  && !Number.isInteger(surface?.status)
  && surface?.html == null

const matchesKnownOpenRolesUrl = (value) => {
  try {
    const url = new URL(String(value ?? ''))
    const hostname = url.hostname.replace(/^www\./i, '').toLowerCase()
    return (hostname === 'coda.io' || hostname === 'docs.superhuman.com')
      && /\/(?:@anusha-laksh\/)?open-roles-for-website-publication\/?$/i.test(url.pathname)
  } catch {
    return false
  }
}

const matchesKnownApplyFormUrl = (value) => {
  try {
    const url = new URL(String(value ?? ''))
    const hostname = url.hostname.replace(/^www\./i, '').toLowerCase()
    return (hostname === 'coda.io' || hostname === 'docs.superhuman.com')
      && /\/form\/Kick-start-your-career-with-us_dfLGyijCu1N\/?$/i.test(url.pathname)
  } catch {
    return false
  }
}

export const hasOfficialCareersLandingSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const text = normalizeText(rawHtml)

  return /<title>\s*Careers\s*\|\s*Nektar\s*-\s*Close Revenue Faster with Better CRM Data\s*<\/title>/i.test(rawHtml)
    && text.includes('come solve challenging problems with an exceptional team')
    && text.includes('explore a career at nektar')
    && text.includes('see open roles')
    && text.includes('apply online')
    && text.includes('questions about joining nektar')
    && text.includes('careers@nektar.ai')
}

export const extractOfficialCodaTargets = (html = '') => {
  const rawHtml = String(html ?? '')
  const openRolesMatch = rawHtml.match(/href=["'](https:\/\/coda\.io\/@anusha-laksh\/open-roles-for-website-publication)["']/i)
  const applyFormMatch = rawHtml.match(/href=["'](https:\/\/coda\.io\/form\/Kick-start-your-career-with-us_dfLGyijCu1N)["']/i)

  return {
    openRolesUrl: openRolesMatch?.[1] || null,
    applyFormUrl: applyFormMatch?.[1] || null,
  }
}

export const hasOfficialOpenRolesSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const text = normalizeText(rawHtml)

  return (/<title>\s*Open Roles\s*@\s*Nektar\.ai\s*<\/title>/i.test(rawHtml) || text.includes('open roles @ nektar.ai'))
    && text.includes('javascript required')
    && text.includes('open roles')
    && text.includes('what’s it like to work at nektar?')
    && text.includes('need to get in touch?')
    && text.includes('careers@nektar.ai')
}

export const hasOfficialApplyFormSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const text = normalizeText(rawHtml)

  return (/<title>\s*Kick start your career with us!\s*<\/title>/i.test(rawHtml) || text.includes('kick start your career with us!'))
    && text.includes('javascript required')
    && text.includes("superhuman docs doesn't work properly without javascript enabled")
}

export const pageExposesPublicJobListings = (html = '') => {
  const rawHtml = String(html ?? '')
  const publicHtml = rawHtml
    .replace(/<script\b([^>]*)>[\s\S]*?<\/script>/gi, (script, attributes) =>
      /\btype=["']application\/ld\+json["']/i.test(attributes) ? script : '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
  const text = normalizeText(publicHtml)

  return /"@type"\s*:\s*"JobPosting"/i.test(publicHtml)
    || /\bapply now\b/i.test(text)
    || /\bjob description\b/i.test(text)
    || ROLE_TITLE_PATTERN.test(publicHtml)
}

const currentUrls = [CAREERS_URL, OPEN_ROLES_URL, CURRENT_OPEN_ROLES_URL]
const hold = message => firstPartyFailure(SOURCE, message, { failureKind: 'coverage_gap', sourceScopeComplete: false })

function readCurrentDocument(page) {
  const titles = activeHead(page.body).titles
  if (titles.some(title => /^(?:access denied|just a moment|verify you are human|request blocked)\b/i.test(title))) {
    throw firstPartyFailure(SOURCE, 'The declared Nektar.ai publisher returned an access challenge', {
      failureKind: 'blocked_or_access_denied', upstreamOutage: true, accessChallenge: true,
      httpStatus: page.status, responseUrl: page.url, sourceScopeComplete: false,
    })
  }
  return { titles, document: readNativeDocument(page.body) }
}

async function runCurrentNektar(options) {
  const reader = createCurrentNativeReader(options, { source: SOURCE,
    admitted: currentUrls.map(url => [url, 'html']), requestLimit: currentUrls.length,
    redirects: [[CAREERS_URL, 301, OPEN_ROLES_URL], [OPEN_ROLES_URL, 307, CURRENT_OPEN_ROLES_URL]] })
  const audit = () => ({ source: SOURCE, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    originalResponses: reader.stats().receipts.map(({ requestedUrl, finalUrl, status, bytes, sha256 }) =>
      ({ url: requestedUrl, finalUrl, status, bytes, sha256 })) })

  try {
    const careers = await reader.read(CAREERS_URL)
    if (!careers.declaredTarget) {
      const { document } = readCurrentDocument(careers)
      const declaresOpenRoles = document.nodes(node => node.tag === 'a' && node.attrs.href === OPEN_ROLES_URL
        && /^see open roles$/i.test(document.text(node))).length > 0
      if (!hasOfficialCareersLandingSignal(careers.body) || !declaresOpenRoles) throw hold('Nektar.ai Careers no longer declares the observed Open Roles document')
    }
    const coda = await reader.read(OPEN_ROLES_URL)
    const roles = coda.declaredTarget ? await reader.read(CURRENT_OPEN_ROLES_URL) : coda
    const { titles, document } = readCurrentDocument(roles)
    const headings = document.nodes(node => /^h[1-3]$/.test(node.tag)).map(node => document.text(node))
    const hasRecruitingContact = document.nodes(node => node.tag === 'a' && node.attrs.href === 'mailto:careers@nektar.ai').length > 0
    if (titles.length !== 1 || titles[0] !== 'Open Roles @ Nektar.ai' || !headings.includes('Open Roles')
      || !headings.some(heading => /^What['\u2019]s it like to work at Nektar\?$/i.test(heading))
      || !headings.includes('Need to get in touch?') || !hasRecruitingContact) {
      throw hold('The current Nektar.ai Open Roles document identity or recruiting declaration changed')
    }
    if (pageExposesPublicJobListings(roles.body)) throw hold('The Open Roles document exposes candidate listings that need a vacancy scope check')
    const explicitEmptyStatement = document.nodes(node => node.tag === 'body').some(node =>
      /\b(?:there (?:are|is) )?(?:currently )?no (?:open roles|current openings|open positions|vacancies)\b/i.test(document.text(node)))
    reader.check()
    const jobs = []
    const evidence = { ...audit(), publisher: 'Nektar.ai', publicRolesDocument: roles.url,
      hasRecruitingContact, explicitEmptyStatement, vacancyInventoryVerified: false }
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: evidence })
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', firstParty: true, surface: roles.url,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: evidence.originalResponses.length,
      verifiedAt: options.now?.() ?? new Date().toISOString(), reason: 'nektarai-public-roles-document-without-qualified-vacancy-inventory' })
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.defineProperty(error, 'nativeCollectionEvidence', { configurable: true, value: audit() })
    }
    throw error
  } finally {
    reader.close()
  }
}

export const createNektarAIScraper = () => ({
  async run(options = {}) {
    const { fetchPage } = options
    if (!fetchPage) return runCurrentNektar(options)
    const readPage = async (url) => {
      const page = await fetchPage(url)
      if (Number.isInteger(page?.status) && page.status !== 200) {
        throw Object.assign(buildHttpError({
          status: page.status,
          url: page.url,
          headers: new Headers(page.headers),
        }, url), { sourceScopeComplete: false, lifecycleCleanupAllowed: false })
      }
      return page
    }
    const careersResponse = await readPage(CAREERS_URL)
    let openRolesPage = careersResponse
    let applyFormTarget = APPLY_FORM_URL
    let applyFormPage = null

    if (isExpectedTimedOutSurface(careersResponse)) {
      const [
        homepageResponse,
        timeoutPathOpenRolesPage,
        timeoutPathApplyFormPage,
      ] = await Promise.all([
        readPage(HOMEPAGE_URL),
        readPage(OPEN_ROLES_URL),
        readPage(APPLY_FORM_URL),
      ])

      if (!isExpectedTimedOutSurface(homepageResponse)) {
        throw new Error('Nektar AI homepage no longer matches the verified timeout-only first-party surface')
      }

      openRolesPage = timeoutPathOpenRolesPage
      applyFormPage = timeoutPathApplyFormPage
    } else if (sameUrl(careersResponse.url, CAREERS_URL)) {
      if (!hasOfficialCareersLandingSignal(careersResponse.html)) {
        throw new Error('Nektar AI careers surface no longer matches the verified first-party landing page')
      }

      const targets = extractOfficialCodaTargets(careersResponse.html)
      if (!matchesKnownOpenRolesUrl(targets.openRolesUrl) || !matchesKnownApplyFormUrl(targets.applyFormUrl)) {
        throw new Error('Nektar AI careers surface no longer links to the verified Coda targets')
      }

      openRolesPage = await readPage(targets.openRolesUrl)
      applyFormTarget = targets.applyFormUrl
    }

    if (
      openRolesPage.status !== 200
      || !matchesKnownOpenRolesUrl(openRolesPage.url || OPEN_ROLES_URL)
      || !hasOfficialOpenRolesSignal(openRolesPage.html)
    ) {
      throw new Error('Nektar AI open roles surface no longer matches the verified public document')
    }

    if (pageExposesPublicJobListings(openRolesPage.html)) {
      throw new Error('Nektar AI open roles surface now exposes public job listings')
    }

    if (!applyFormPage) {
      applyFormPage = await readPage(applyFormTarget)
    }

    if (
      applyFormPage.status !== 200
      || !matchesKnownApplyFormUrl(applyFormPage.url || APPLY_FORM_URL)
      || !hasOfficialApplyFormSignal(applyFormPage.html)
    ) {
      throw new Error('Nektar AI apply form no longer matches the verified public handoff')
    }

    if (pageExposesPublicJobListings(applyFormPage.html)) {
      throw new Error('Nektar AI apply form now exposes public job listings')
    }

    return []
  },
})

export const run = async (options = {}) => createNektarAIScraper().run(options)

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
