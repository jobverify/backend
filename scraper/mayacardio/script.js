import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'mayacardio'
export const COMPANY = 'MayaCardio'
export const HOMEPAGE_URL = 'https://mayacardio.com/'
export const NO_PUBLIC_CAREERS_ROUTE_URLS = [
  'https://mayacardio.com/careers',
  'https://mayacardio.com/jobs',
]

const CURRENT_MARKETING_LINKS = new Map([
  ['#hero', 'Home'],
  ['#about', 'About'],
  ['#services', 'Solutions'],
  ['/blog', 'Blog'],
])

const HOMEPAGE_SIGNALS = [
  'mayacardio',
  'majahealth',
  'ai-powered cardiovascular monitoring',
  'empowering health & well being.',
  'beats@majahealth.io',
  'new jersey and new delhi',
]

const NO_PUBLIC_JOBS_ROUTE_SIGNALS = [
  'mayacardio',
  'empowering health & well being.',
  'beats@majahealth.io',
  'new jersey and new delhi',
]

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /\bcurrent openings\b/i,
  /\bopen positions\b/i,
  /\bsearch jobs\b/i,
  /\bjob openings\b/i,
  /\bapply now\b/i,
  /\bview jobs\b/i,
  /jobs\.lever\.co/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /ashbyhq\.com/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
  /greenhouse\.io/i,
]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&#39;|&apos;|&rsquo;/gi, "'")
  .replace(/&quot;/gi, '"')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const defaultFetchPage = async (url, { signal } = {}) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: Error('MayaCardio public page exceeded the read boundary'),
    fetchImpl: (request, init) => fetch(request, { ...init, credentials: 'omit', cache: 'no-store' }),
  })
  return {
    ...response,
    html: new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(response.bodyBase64, 'base64')),
  }
}

export const hasOfficialHomepageSignal = (html) => {
  const normalized = normalizeWhitespace(html).toLowerCase()
  return HOMEPAGE_SIGNALS.every((signal) => normalized.includes(signal))
}

export const hasPublicJobsSignal = (html) =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

const currentPublisherScope = html => {
  const { titles, metas } = activeHead(html)
  if (titles.length !== 1 || titles[0] !== COMPANY
    || metas.filter(meta => meta.name === 'author' && meta.content === 'MajaHealth').length !== 1) return false

  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const footer = document.nodes(node => node.tag === 'footer').map(document.text)
  const navigation = document.nodes(node => node.tag === 'nav' && document.hasClass(node, 's-header__nav-wrap'))
  if (canonicals.length !== 1 || canonicals[0].attrs.href !== HOMEPAGE_URL || navigation.length !== 1
    || !footer.some(value => /New Jersey and New Delhi/i.test(value) && /MajaHealth/.test(value))) return false

  const links = document.nodes(node => node.tag === 'a' && typeof node.attrs.href === 'string', navigation[0])
  const contact = document.nodes(node => node.tag === 'a' && node.attrs.href === 'mailto:buildwithus@mayacardio.io'
    && document.text(node) === 'Get In Touch')
  const hiringMarkup = document.nodes(node => (node.tag === 'a' && /\b(?:careers?|jobs?|vacancies|join our team)\b/i.test(
    document.text(node) + ' ' + (node.attrs.href ?? ''),
  )) || (node.tag === 'script' && node.attrs.type === 'application/ld+json' && /"JobPosting"/.test(node.raw ?? '')))

  if (hasPublicJobsSignal(html) || hiringMarkup.length > 0) {
    throw Error('MayaCardio homepage now appears to expose a public jobs surface')
  }

  return contact.length === 1 && links.length === CURRENT_MARKETING_LINKS.size
    && new Set(links.map(node => node.attrs.href)).size === CURRENT_MARKETING_LINKS.size
    && links.every(node => CURRENT_MARKETING_LINKS.get(node.attrs.href) === document.text(node))
}

export const isVerifiedNoPublicJobsRoute = (page = {}) => {
  if (Number(page?.status) !== 200) {
    return false
  }

  if (hasPublicJobsSignal(page?.html)) {
    return false
  }

  const normalized = normalizeWhitespace(page?.html).toLowerCase()
  return NO_PUBLIC_JOBS_ROUTE_SIGNALS.every((signal) => normalized.includes(signal))
}

export const createMayacardioScraper = () => ({
  async run({ fetchPage = defaultFetchPage, signal } = {}) {
    signal?.throwIfAborted()
    const homepage = await fetchPage(HOMEPAGE_URL, { signal })
    signal?.throwIfAborted()
    if ([401, 402, 403, 406, 407, 429, 451].includes(homepage.status)
      || homepage.headers?.['cf-mitigated'] === 'challenge'
      || /cf-chl-|challenge-platform|verify you are human/i.test(homepage.html ?? '')) {
      throw Object.assign(Error('MayaCardio public homepage was denied or challenged'), {
        failureKind: 'blocked_or_access_denied',
        abortRetries: true,
      })
    }

    if (homepage.status === 200 && homepage.url === HOMEPAGE_URL && currentPublisherScope(homepage.html)) {
      return attachInventoryEvidence([], {
        status: 'coverage-gap',
        surface: HOMEPAGE_URL,
        firstParty: true,
        listingComplete: false,
        pagesFetched: 1,
        verifiedAt: new Date().toISOString(),
        lifecycleCleanupAllowed: false,
        reason: 'current-mayacardio-marketing-navigation-without-a-declared-vacancy-inventory',
      })
    }


    if (homepage.status !== 200 || !hasOfficialHomepageSignal(homepage.html)) {
      throw new Error('MayaCardio verified official homepage no longer matches the known public surface')
    }

    if (hasPublicJobsSignal(homepage.html)) {
      throw new Error('MayaCardio homepage now appears to expose a public jobs surface')
    }

    for (const careersRouteUrl of NO_PUBLIC_CAREERS_ROUTE_URLS) {
      signal?.throwIfAborted()
      const careersRoute = await fetchPage(careersRouteUrl, { signal })

      if (!isVerifiedNoPublicJobsRoute(careersRoute)) {
        throw new Error('MayaCardio careers/jobs routes changed materially or now expose public jobs')
      }
    }

    return []
  },
})

export const run = async (options = {}) => createMayacardioScraper().run(options)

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
