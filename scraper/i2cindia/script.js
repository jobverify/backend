import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { parseBoundedProgram } from '../../scraper-support/utils/remoteScriptData.js'

import { I2C_INDIA_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = I2C_INDIA_CATALOG.source
export const COMPANY = I2C_INDIA_CATALOG.companyName
export const PROVIDER_METADATA = I2C_INDIA_CATALOG
export const CAREERS_LANDING_URL = I2C_INDIA_CATALOG.officialCareersLandingUrl
export const JOBS_LIST_URL = I2C_INDIA_CATALOG.officialJobsListUrl

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&#39;|&apos;|&#x27;|&#8217;|&rsquo;/gi, "'")
  .replace(/&#8211;|&#8212;|&ndash;|&mdash;/gi, '-')
  .replace(/&amp;|&#038;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const normalizeText = (value) => normalizeWhitespace(value).toLowerCase()

const inventoryGap = (message) => Object.assign(new Error(message), {
  failureKind: 'coverage_gap',
  abortRetries: true,
})

const requireUnblockedPage = (html) => {
  if (hasVerifiedPortalBotChallenge(html)) {
    throw Object.assign(new Error('The official i2c recruiting surface is blocked by a bot challenge'), {
      failureKind: 'blocked_or_access_denied', softFailure: true, upstreamOutage: true, abortRetries: true,
    })
  }
}

const readPublicText = async (url, { headers, ...options }) => {
  const response = await fetchTextWithRetry(url, {
    ...options,
    headers: { 'User-Agent': USER_AGENT, ...headers },
    redirect: 'manual',
    includeResponseMetadata: true,
    attempts: 1,
    label: SOURCE,
    timeoutMs: 15000,
  })
  if (response.status !== 200) throw inventoryGap(`HTTP ${response.status} for i2c recruiting surface ${url}`)
  if (response.url !== url) throw inventoryGap('The i2c recruiting surface redirected away from the requested URL')
  return response.html
}

const defaultFetchText = (url, { signal } = {}) => readPublicText(url, {
  headers: { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
  signal,
})

export const hasOfficialCareersLandingSignal = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeText(rawHtml)

  const knownCopy = (normalized.includes('race ahead make your mark') && normalized.includes('the future won'))
    || (normalized.includes('build the fintech future together')
      && normalized.includes('we build careers that grow with you and your family')
      && normalized.includes('kick your i2c journey into high gear'))
  const titles = activeHead(rawHtml).titles
  return titles.length === 1 && /^careers\s*-\s*be a part of i2c\s*-\s*current openings$/i.test(titles[0])
    && knownCopy
    && extractVerifiedJobsListUrl(rawHtml) === JOBS_LIST_URL
}

export const extractVerifiedJobsListUrl = (html) =>
  readNativeDocument(html ?? '').nodes(node => node.tag === 'a' && node.attrs.href === JOBS_LIST_URL).length
    ? JOBS_LIST_URL : null

export const hasOfficialJobsListSignal = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeText(rawHtml)

  const titles = activeHead(rawHtml).titles
  return titles.length === 1 && /^i2c recruitment portal\s*\|\s*jobs list$/i.test(titles[0])
    && normalized.includes('open positions')
    && normalized.includes('all locations')
}

export const hasVerifiedPortalBotChallenge = (html) => {
  const page = String(html ?? '')

  return page.includes('window["bobcmn"]')
    && page.includes('window["failureConfig"]')
    && /TSPD_\d+/i.test(page)
}

export const extractLocationFacetSegment = (html) => {
  const page = String(html ?? '')
  const patterns = [
    /all locations([\s\S]*?)learn more about i2c/i,
    /all locations([\s\S]*?)<\/section>/i,
    /all locations([\s\S]*?)copyright/i,
    /all locations([\s\S]*?)<\/main>/i,
  ]

  for (const pattern of patterns) {
    const match = page.match(pattern)
    if (match?.[1]) {
      return normalizeWhitespace(match[1])
    }
  }

  return ''
}

export const hasIndiaLocationFilter = (html) => /\bindia\b/i.test(extractLocationFacetSegment(html))


export const JOBS_API_URL = I2C_INDIA_CATALOG.listingApiUrl
const PAGE_SIZE = 32

const objectProperty = (node, name) => {
  const fields = node?.type === 'ObjectExpression' ? node.properties.filter(property =>
    property.type === 'Property' && !property.computed && property.key.name === name) : []
  return fields.length === 1 ? fields[0].value : null
}

const hasPublicJobsPager = (html) => {
  const document = readNativeDocument(html)
  const scripts = document.nodes(node => node.tag === 'script' && !node.attrs.src
    && (!node.attrs.type || /^(?:text|application)\/javascript$/i.test(node.attrs.type))
    && node.raw?.includes('getJobsPager'))
  return scripts.some(script => {
    let program
    try { program = parseBoundedProgram(script.raw) } catch { return false }
    const statements = program.body.flatMap(node => node.type === 'FunctionDeclaration' ? node.body.body : [node])
    return statements.some(({ expression: call }) => {
      if (call?.type !== 'CallExpression' || call.callee.type !== 'MemberExpression' || call.callee.computed
        || call.callee.object.name !== '$' || call.callee.property.name !== 'ajax') return false
      const [route, settings] = call.arguments
      return route?.type === 'Literal' && route.value === './../ajax.php'
        && objectProperty(settings, 'type')?.value === 'POST'
        && objectProperty(objectProperty(settings, 'data'), 'f')?.value === 'getJobsPager'
    })
  })
}

const defaultFetchJobsPage = async (start, { signal } = {}) => {
  const html = await readPublicText(JOBS_API_URL, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    body: new URLSearchParams({ f: 'getJobsPager', s: '', st: String(start), pp: String(PAGE_SIZE), cf: String(start / PAGE_SIZE + 1) }),
    signal,
  })
  requireUnblockedPage(html)
  return JSON.parse(html)
}

export const verifyNonIndiaInventory = async (fetchJobsPage, { signal } = {}) => {
  const records = new Map()
  let expectedCount, expectedPositions, totalPositions = 0, received = 0
  for (let pageNumber = 0; pageNumber < 100; pageNumber += 1) {
    signal?.throwIfAborted()
    const page = await fetchJobsPage(received)
    signal?.throwIfAborted()
    const positions = Number(page?.totalOpenings)
    if (!page || !Number.isInteger(page.jobCount) || page.jobCount < 1 || typeof page.html !== 'string'
      || !/^(0|[1-9]\d*)$/.test(String(page.totalOpenings)) || !Number.isSafeInteger(positions)
      || String(page.startValue) !== String(received) || Number(page.postPerpage) !== PAGE_SIZE || page.limit !== PAGE_SIZE
      || String(page.counterField) !== String(pageNumber + 1)) {
      throw inventoryGap('i2c public jobs inventory totals, schema or pagination changed')
    }
    expectedCount ??= page.jobCount
    expectedPositions ??= positions
    if (page.jobCount !== expectedCount || positions !== expectedPositions) throw inventoryGap('i2c public jobs inventory totals changed during pagination')
    const document = readNativeDocument(page.html)
    const cards = document.nodes(node => node.tag === 'article')
    if (cards.some(card => !document.hasClass(card, 'joblisting-box'))) throw inventoryGap('i2c inventory card markup changed')
    if (cards.length > PAGE_SIZE || !cards.length) throw inventoryGap('i2c incomplete public jobs inventory')
    for (const card of cards) {
      const links = document.nodes(node => node.tag === 'a' && node.attrs.href, card)
      const titles = document.nodes(node => node.tag === 'h2', card)
      const locations = document.nodes(node => node.tag === 'span' && document.hasClass(node, 'joblisting-location'), card)
      const counts = document.nodes(node => node.tag === 'strong', card)
      if ([links, titles, locations, counts].some(matches => matches.length !== 1)) throw inventoryGap('i2c inventory record markup is malformed')
      const title = document.text(titles[0])
      const country = document.text(locations[0])
      const countText = document.text(counts[0])
      const count = Number(countText)
      let url
      try { url = new URL(links[0].attrs.href, JOBS_LIST_URL) } catch { throw inventoryGap('i2c inventory job URL is invalid') }
      if (url.origin !== 'https://careers.i2cinc.com' || url.href !== url.origin + url.pathname
        || !/^\/careers\/index\.php\/showjob\/[a-z0-9-]+$/i.test(url.pathname)
        || !title || !/^[1-9]\d*$/.test(countText) || !Number.isSafeInteger(count)) throw inventoryGap('i2c inventory record is malformed')
      const countryKey = country.toLowerCase()
      if (!['pakistan', 'united states'].includes(countryKey)) throw inventoryGap('i2c public inventory exposes India or unresolved country location: ' + country)
      const identity = url.pathname.toLowerCase()
      if (records.has(identity)) throw inventoryGap('i2c public jobs inventory contains duplicate identities')
      records.set(identity, { url: url.href, title, country: countryKey, count })
      totalPositions += count
      if (totalPositions > expectedPositions) throw inventoryGap('i2c public jobs inventory exceeds its advertised positions')
    }
    received += cards.length
    if (received > expectedCount) throw inventoryGap('i2c public jobs inventory exceeds its advertised count')
    if (received === expectedCount) {
      if (totalPositions !== expectedPositions) throw inventoryGap('i2c public jobs inventory positions do not match the advertised total')
      return {
        records: received, positions: totalPositions, pagesFetched: pageNumber + 1,
        roster: [...records.values()].sort((a, b) => a.url.localeCompare(b.url)),
      }
    }
    if (cards.length < PAGE_SIZE) throw inventoryGap('i2c incomplete public jobs inventory stopped before its advertised count')
  }
  throw inventoryGap('i2c public jobs inventory pagination limit reached')
}

export const createI2cIndiaScraper = () => ({
  async run({
    fetchText = defaultFetchText,
    fetchJobsPage,
    signal,
  } = {}) {
    signal?.throwIfAborted()
    const landingHtml = await fetchText(CAREERS_LANDING_URL, { signal })
    signal?.throwIfAborted()
    requireUnblockedPage(landingHtml)
    if (!hasOfficialCareersLandingSignal(landingHtml)) {
      throw inventoryGap('The official i2c careers landing page no longer matches the verified public surface')
    }

    const jobsListHtml = await fetchText(JOBS_LIST_URL, { signal })
    signal?.throwIfAborted()
    requireUnblockedPage(jobsListHtml)
    if (!hasOfficialJobsListSignal(jobsListHtml)) {
      throw inventoryGap('The official i2c jobs list no longer matches the verified public portal surface')
    }

    if (hasIndiaLocationFilter(jobsListHtml)) {
      throw inventoryGap('The official i2c jobs list now exposes an India location filter or India jobs')
    }
    if (!hasPublicJobsPager(jobsListHtml)) {
      throw inventoryGap('The official i2c jobs list no longer advertises the verified public jobs pager')
    }

    const fetchPage = fetchJobsPage ?? (start => defaultFetchJobsPage(start, { signal }))
    const opening = await verifyNonIndiaInventory(fetchPage, { signal })
    const closing = await verifyNonIndiaInventory(fetchPage, { signal })
    signal?.throwIfAborted()
    if (JSON.stringify(opening.roster) !== JSON.stringify(closing.roster)) {
      throw inventoryGap('i2c public jobs inventory changed between reads')
    }

    return attachInventoryEvidence([], {
      status: 'verified-empty', surface: JOBS_LIST_URL, firstParty: true, listingComplete: true,
      lifecycleCleanupAllowed: false, pagesFetched: opening.pagesFetched + closing.pagesFetched,
      reportedTotal: 0, indiaFacetCount: 0, verifiedAt: new Date().toISOString(),
      reason: 'i2c-public-portal-inventory-reconciled-twice-all-roles-have-non-india-locations',
    })
  },
})

export const run = async (options = {}) => createI2cIndiaScraper().run(options)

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
