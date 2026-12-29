import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'telestoenergy'
export const COMPANY = 'Telesto Energy'
export const HOMEPAGE_URL = 'https://www.telestoenergy.com/'
export const DECLARED_COMPANY_PROFILE = 'https://sg.linkedin.com/company/telesto-energy'
export const NO_PUBLIC_CAREERS_ROUTE_URLS = [
  'https://www.telestoenergy.com/careers',
  'https://www.telestoenergy.com/careers/',
  'https://www.telestoenergy.com/career',
  'https://www.telestoenergy.com/career/',
  'https://www.telestoenergy.com/jobs',
  'https://www.telestoenergy.com/jobs/',
]

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/\u2014/g, '-')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&#39;|&apos;|&rsquo;/gi, "'")
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const OFFICIAL_SITE_TEXT_PATTERNS = [
  /telesto energy/i,
  /global capability centre for subsurface/i,
  /ai-driven subsurface intelligence/i,
]

const OFFICIAL_SITE_LINK_PATTERNS = [
  /mailto:contact@telestoenergy\.com/i,
  /https:\/\/sg\.linkedin\.com\/company\/telesto-energy/i,
]

const defaultFetchPage = async (url, { signal } = {}) => {
  const response = await fetch(url, {
    signal,
    redirect: 'manual',
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
  })

  return {
    status: response.status,
    url: response.url,
    html: await response.text(),
  }
}

const hasLegacySiteSignal = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return OFFICIAL_SITE_TEXT_PATTERNS.every((pattern) => pattern.test(normalized))
    && OFFICIAL_SITE_LINK_PATTERNS.every((pattern) => pattern.test(rawHtml))
}

const currentCorporateSurface = (html) => {
  const { titles } = activeHead(html)
  if (titles.length !== 1 || titles[0] !== 'STRATA — Global Capability Centre for Subsurface | Telesto Energy') return null
  const doc = readNativeDocument(html)
  const about = doc.nodes(node => node.tag === 'section' && node.attrs.id === 'about')
  const footer = doc.nodes(node => node.tag === 'footer')
  const directProfile = doc.nodes(node => node.tag === 'a' && node.attrs.href === DECLARED_COMPANY_PROFILE
    && doc.text(node) === 'LinkedIn')
  return about.length === 1 && doc.text(about[0]).includes("Telesto Energy's Global Capability Centre for Subsurface")
    && footer.some(node => doc.text(node).includes('A Telesto Energy enterprise.')) && directProfile.length === 1 ? doc : null
}

export const hasOfficialSiteSignal = (html) => hasLegacySiteSignal(html) || Boolean(currentCorporateSurface(html))

const isDeclaredJobsLink = (doc) => doc.nodes(node => node.tag === 'a' && URL.canParse(node.attrs.href, HOMEPAGE_URL))
  .some(node => {
    const url = new URL(node.attrs.href, HOMEPAGE_URL)
    return /(?:^|\/)(?:careers?|jobs|vacancies|openings)\/?$/i.test(url.pathname)
      || url.searchParams.has('f_C') || /^(?:see jobs|view all jobs|jobs at telesto energy)$/i.test(doc.text(node))
  })

const isReciprocalCompanyProfile = (doc) => doc.nodes(node => node.tag === 'a' && node.attrs['data-tracking-control-name'] === 'about_website')
  .some(node => {
    if (!URL.canParse(node.attrs.href)) return false
    const target = new URL(node.attrs.href).searchParams.get('url')
    if (!target || !URL.canParse(target)) return false
    const website = new URL(target)
    return ['https:', 'http:'].includes(website.protocol) && website.host === new URL(HOMEPAGE_URL).host
      && website.pathname === '/' && !website.username && !website.password
  })

const currentCoverageError = (message, status) => Object.assign(Error(message), {
  failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  ...(Number.isInteger(status) ? { status } : {}),
})

const runCurrentCorporateSurface = async (homepageDoc, read) => {
  if (isDeclaredJobsLink(homepageDoc)) throw currentCoverageError('Telesto Energy current site declares a separate recruiting destination')
  const profile = await read(DECLARED_COMPANY_PROFILE)
  if (profile.status !== 200 || profile.url !== DECLARED_COMPANY_PROFILE) {
    throw currentCoverageError('Telesto Energy declared company profile could not be verified', profile.status)
  }

  const profileDoc = readNativeDocument(profile.html)
  const { titles } = activeHead(profile.html)
  const canonicals = profileDoc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (titles.length !== 1 || titles[0] !== 'Telesto Energy | LinkedIn'
    || canonicals.length !== 1 || canonicals[0].attrs.href !== DECLARED_COMPANY_PROFILE
    || !isReciprocalCompanyProfile(profileDoc) || isDeclaredJobsLink(profileDoc)) {
    throw currentCoverageError('Telesto Energy declared company profile changed its verified recruiting scope')
  }

  return attachInventoryEvidence([], { status: 'coverage-gap', surface: HOMEPAGE_URL, firstParty: true,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 2, reportedTotal: null,
    indiaFacetCount: null, verifiedAt: new Date().toISOString(), reason: 'telesto-current-corporate-and-reciprocal-profile-without-vacancy-inventory' })
}

export const isMissingCareerRoute = (page) => Number(page?.status) === 404

export const createTelestoEnergyScraper = () => ({
  async run({ fetchPage = defaultFetchPage, signal } = {}) {
    const read = url => fetchPage(url, { signal })
    const homepage = await read(HOMEPAGE_URL)
    const current = homepage.status === 200 && homepage.url === HOMEPAGE_URL && currentCorporateSurface(homepage.html)
    if (current) return runCurrentCorporateSurface(current, read)

    if (homepage.status !== 200 || !hasLegacySiteSignal(homepage.html)) {
      throw new Error('Telesto Energy official homepage no longer matches the verified official homepage')
    }

    for (const routeUrl of NO_PUBLIC_CAREERS_ROUTE_URLS) {
      const routePage = await read(routeUrl)

      if (!isMissingCareerRoute(routePage)) {
        throw new Error(
          `Telesto Energy route ${routePage.url || routeUrl} no longer matches the verified no-public-careers surface`,
        )
      }
    }

    return []
  },
})

export const run = async (options = {}) => createTelestoEnergyScraper().run(options)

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
