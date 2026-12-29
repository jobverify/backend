import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { ASHBY_JOBS_URL, hasCurrentAshbyPublisher, isPoshmarkAshbyRole, runCurrentAshby } from './ashbyCareers.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'poshmark'
export const COMPANY = 'Poshmark'
export const CAREERS_URL = 'https://poshmark.com/careers'
export const GREENHOUSE_BOARD_URL = 'https://job-boards.greenhouse.io/poshmark'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = decodeHtmlEntities(value)
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const stripTags = (value) => normalizeWhitespace(
  String(value ?? '').replace(/<[^>]+>/g, ' '),
)

export const hasUpgradeEmailHandoffSignal = (html) => {
  const text = (stripTags(html) || '').toLowerCase()

  return text.includes("we're currently upgrading our careers page to serve you better!")
    && text.includes('please email your application to')
    && text.includes('talent@poshmark.com')
}

export const hasOfficialCareersSignal = (html) => {
  const page = String(html ?? '')
  const text = stripTags(page) || ''
  const boardUrl = extractBoardUrl(page)
  const hasLegacyBoardLink = boardUrl === GREENHOUSE_BOARD_URL
  const hasCurrentBrandedShell = text.includes('Poshmark comes to life with our core values')
    && text.includes('FOCUS ON PEOPLE')

  return text.includes('Join us as we reimagine the future of shopping')
    && text.includes('talent@poshmark.com')
    && text.includes('Current Openings')
    && hasUpgradeEmailHandoffSignal(page)
    && (hasLegacyBoardLink || hasCurrentBrandedShell)
}

export const extractBoardUrl = (html) => {
  const page = String(html ?? '')
  const match = page.match(/<a[^>]+href="([^"]*job-boards\.greenhouse\.io\/poshmark[^"]*)"[^>]*>/i)

  if (!match) return null

  try {
    return new URL(match[1], CAREERS_URL).toString()
  } catch {
    return null
  }
}

export const hasZeroJobsSignal = (html) => {
  const page = String(html ?? '')
  const normalized = normalizeWhitespace(page)

  return /Current openings at Poshmark/i.test(page)
    && normalized?.includes('Create a Job Alert')
    && normalized?.includes('There are no current openings.')
}

const challengePage = /<title[^>]*>\s*(?:just a moment|access denied|attention required)|cf-chl-|sucuri_cloudproxy_js/i

function createPublicReader(options) {
  const fetchPublic = options.fetchImpl ?? (options.fetchPage ? null : globalThis.fetch)
  const fetchImpl = fetchPublic && ((url, init) => fetchPublic(url, {
    ...init, headers: { ...init.headers, 'User-Agent': USER_AGENT, Accept: url === ASHBY_JOBS_URL ? 'application/json'
      : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
  }))
  const reader = createCurrentNativeReader({ ...options, fetchImpl }, {
    source: SOURCE, admitted: [[CAREERS_URL, 'html'], [GREENHOUSE_BOARD_URL, 'html'], [ASHBY_JOBS_URL, 'json']],
    learnedURL: (url, kind) => kind === 'html' && isPoshmarkAshbyRole(url) })
  return {
    ...reader,
    async read(url) {
      const page = await reader.read(url)
      if (url !== ASHBY_JOBS_URL && challengePage.test(page.body)) {
        throw firstPartyFailure(SOURCE, 'Public careers access challenge', { status: page.status,
          accessChallenge: true, failureKind: 'blocked_or_access_denied', upstreamOutage: true })
      }
      return page
    },
  }
}

export const createPoshmarkScraper = () => ({
  async run(options = {}) {
    const { fetchText, now = () => new Date().toISOString() } = options
    const reader = fetchText ? null : createPublicReader(options)
    const readText = fetchText ?? (async url => (await reader.read(url)).body)
    try {
      const careersHtml = await readText(CAREERS_URL)
      if (hasCurrentAshbyPublisher(careersHtml)) {
        if (!reader) throw firstPartyFailure(SOURCE, 'Original HTTP metadata is required for the current Ashby listing')
        return await runCurrentAshby(reader, new Date(now()).toISOString())
      }
      if (!hasOfficialCareersSignal(careersHtml)) {
        throw new Error('Poshmark careers page no longer matches the verified official careers surface')
      }

      const boardUrl = extractBoardUrl(careersHtml)
      if (!boardUrl && hasUpgradeEmailHandoffSignal(careersHtml)) return []
      if (boardUrl !== GREENHOUSE_BOARD_URL) {
        throw new Error('Poshmark careers page no longer links to the verified Greenhouse board')
      }
      const boardHtml = await readText(GREENHOUSE_BOARD_URL)
      if (!hasZeroJobsSignal(boardHtml)) {
        throw new Error('Poshmark public jobs board now exposes openings or changed shape')
      }
      return []
    } finally { reader?.close() }
  },
})

export const run = async (options = {}) => createPoshmarkScraper().run(options)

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
