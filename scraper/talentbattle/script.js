import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'talentbattle'
export const COMPANY = 'Talent Battle'
export const HOME_URL = 'https://talentbattle.in/'
export const JOBS_URL = 'https://talentbattle.in/Jobs'
export const CAREERS_URL = 'https://talentbattle.in/careers'
export const CAREER_URL = 'https://talentbattle.in/career'
export const JOIN_US_URL = 'https://talentbattle.in/join-us'
const publisherOrigin = new URL(HOME_URL).origin

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const OFFICIAL_HOMEPAGE_SIGNALS = [
  'talent battle | one-stop platform for placement preparation and upskilling',
  'preparing for placement?',
  'apply to jobs',
  'get off-campus updates',
  'one stop platform for your placement preparation.',
]

const PLACEMENT_BOARD_SHELL_SIGNALS = [
  'job posting',
  'filter jobs',
  'view as',
  'domain',
  'companies',
  'status',
  'apply to jobs',
  'one stop platform for your placement preparation.',
]

const TALENT_BATTLE_HIRING_SIGNAL =
  /\b(?:careers|career|current openings|open positions|jobs?)\s+at\s+talent\s+battle\b|\btalent\s+battle\s+is\s+hiring\b|\bwork\s+with\s+us\s+at\s+talent\s+battle\b|\bjoin\s+talent\s+battle\s+as\b/i

const hasLegacyHomepageSignal = (html) => {
  const normalized = normalizeWhitespace(html).toLowerCase()
  return OFFICIAL_HOMEPAGE_SIGNALS.every((signal) => normalized.includes(signal))
}

const hasLegacyPlacementBoardSignal = (html) => {
  const normalized = normalizeWhitespace(html).toLowerCase()
  return PLACEMENT_BOARD_SHELL_SIGNALS.every((signal) => normalized.includes(signal))
}

export const isNextNotFoundPage = (html) => {
  const page = String(html ?? '')
  const normalized = normalizeWhitespace(page)

  return normalized.includes('404: This page could not be found')
    && (
      normalized.includes('This page could not be found.')
      || /"errorStatus"\s*:\s*404/.test(page)
    )
}

export const hasTalentBattleHiringSignal = (html) =>
  TALENT_BATTLE_HIRING_SIGNAL.test(normalizeWhitespace(html))

const publisherDocument = (html, title, url) => {
  const { titles } = activeHead(html)
  if (titles.length !== 1 || titles[0] !== title) return null
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return canonical.length === 1 && URL.canParse(canonical[0].attrs.href)
    && new URL(canonical[0].attrs.href).href === url ? doc : null
}

const currentHomepage = (html) => {
  const doc = publisherDocument(html, 'Talent Battle | Placement preparation for TCS, Infosys, Accenture and more', HOME_URL)
  return doc && doc.nodes(node => node.tag === 'a' && node.attrs.href === '/Jobs' && doc.text(node) === 'Jobs').length > 0
    ? doc : null
}

const currentPlacementBoard = (html) => {
  const doc = publisherDocument(html, 'Jobs and internships for freshers · Talent Battle', JOBS_URL)
  if (!doc || doc.nodes(node => node.tag === 'h1' && doc.text(node) === 'Jobs and internships').length !== 1) return null
  const main = doc.nodes(node => node.tag === 'main')
  return main.length === 1 && doc.text(main[0]).includes("Openings for freshers and students, collected by our team. You apply on the employer's own page.")
    ? doc : null
}

export const hasOfficialHomepageSignal = (html) => hasLegacyHomepageSignal(html) || Boolean(currentHomepage(html))
export const hasPlacementBoardShellSignal = (html) => hasLegacyPlacementBoardSignal(html) || Boolean(currentPlacementBoard(html))

const declaresCompanyRecruiting = (doc) => {
  if (doc.nodes(node => ['a', 'h1', 'h2', 'h3', 'main'].includes(node.tag)
    && TALENT_BATTLE_HIRING_SIGNAL.test(doc.text(node))).length) return true
  return doc.nodes(node => node.tag === 'a' && URL.canParse(node.attrs.href, HOME_URL)).some(node => {
    const url = new URL(node.attrs.href, HOME_URL)
    return url.origin === publisherOrigin && /^\/(?:careers?|join-us)\/?$/i.test(url.pathname)
  })
}

const currentCoverageError = message => Object.assign(Error(message), {
  failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
})

const readCurrentPlacementBoard = async (homepage, read) => {
  if (declaresCompanyRecruiting(homepage)) {
    throw currentCoverageError('Talent Battle current homepage declares a separate recruiting route')
  }
  const board = currentPlacementBoard(await read(JOBS_URL))
  if (!board || declaresCompanyRecruiting(board)) {
    throw currentCoverageError('Talent Battle current placement board changed its verified employer scope')
  }
  return attachInventoryEvidence([], { status: 'coverage-gap', surface: JOBS_URL, firstParty: true,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 2, reportedTotal: null,
    indiaFacetCount: null, verifiedAt: new Date().toISOString(), reason: 'talent-battle-curated-external-employer-openings' })
}

const defaultFetchText = (url, { signal } = {}) => fetchTextWithRetry(url, {
  signal,
  redirect: 'manual',
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: SOURCE,
  timeoutMs: 15000,
})

export const createTalentBattleScraper = () => ({
  async run({ fetchText = defaultFetchText, signal } = {}) {
    const read = url => fetchText(url, { signal })
    const homepageHtml = await read(HOME_URL)
    const homepage = currentHomepage(homepageHtml)
    if (homepage) return readCurrentPlacementBoard(homepage, read)
    if (!hasLegacyHomepageSignal(homepageHtml)) {
      throw new Error('Talent Battle official homepage changed; refusing to assume zero public company jobs')
    }

    const jobsHtml = await read(JOBS_URL)
    if (!hasLegacyPlacementBoardSignal(jobsHtml)) {
      throw new Error('Talent Battle placement jobs shell changed; refusing to assume it is still a non-employer board')
    }

    if (hasTalentBattleHiringSignal(jobsHtml)) {
      throw new Error('Talent Battle jobs surface now appears to advertise company hiring')
    }

    const careersRouteUrls = [CAREERS_URL, CAREER_URL, JOIN_US_URL]

    for (const routeUrl of careersRouteUrls) {
      const routeHtml = await read(routeUrl)
      if (!isNextNotFoundPage(routeHtml)) {
        throw new Error(`Talent Battle now exposes a first-party careers route at ${routeUrl}`)
      }
    }

    return []
  },
})

export const run = async (options = {}) => createTalentBattleScraper().run(options)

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
