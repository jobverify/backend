import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { nativeDate } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, activeScripts, decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'nethuestechnologies'
export const COMPANY = 'Nethues Technologies'
export const CAREER_PAGE_URL = 'https://www.nethues.com/careers/'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = String(value)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|ul|ol|small|span|strong|b)>/gi, ' ')
    .replace(/<li\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&#8211;/gi, '-')
    .replace(/[Â]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const normalizeTitle = (value) => normalizeWhitespace(value)?.replace(/\s{2,}/g, ' ') || null

const MONTHS = {
  january: '01',
  february: '02',
  march: '03',
  april: '04',
  may: '05',
  june: '06',
  july: '07',
  august: '08',
  september: '09',
  october: '10',
  november: '11',
  december: '12',
}

const parsePostedOnDate = (value) => {
  const normalized = normalizeWhitespace(value)?.replace(/^Posted On\s+/i, '')
  if (!normalized) return null

  const match = normalized.match(/^(\d{1,2})\s+([A-Za-z]+),\s+(\d{4})$/)
  if (!match) return null

  const [, day, monthName, year] = match
  const month = MONTHS[monthName.toLowerCase()]
  if (!month) return null

  return `${year}-${month}-${day.padStart(2, '0')}`
}

const extractCity = (location) => {
  const normalized = normalizeWhitespace(location)
  if (!normalized) return null
  const parenMatch = normalized.match(/\(([^)]+)\)/)
  if (parenMatch) return normalizeWhitespace(parenMatch[1])
  return normalizeWhitespace(normalized.split(',')[0])
}

const buildSectionMap = (html) => {
  const sections = new Map()
  const content = String(html ?? '')
  const matches = [...content.matchAll(/<div class="positions (list\d+)\s*[^"]*">/gi)]

  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index]
    const sectionId = normalizeWhitespace(match[1])
    const blockStart = match.index + match[0].length
    const blockEnd = index + 1 < matches.length
      ? matches[index + 1].index
      : content.indexOf('</div>\n</div>\n    </div>', blockStart)
    const block = content.slice(blockStart, blockEnd > -1 ? blockEnd : undefined)
    if (!sectionId) continue

    sections.set(sectionId, {
      title: normalizeTitle(block.match(/<strong class="blockTxt">([\s\S]*?)<\/strong>/i)?.[1]),
      location: normalizeWhitespace(
        block.match(/<strong class="blockTxt">[\s\S]*?<\/strong>\s*([\s\S]*?)<small/i)?.[1],
      ),
      postingDate: parsePostedOnDate(
        block.match(/<span class="posdate">([\s\S]*?)<\/span>/i)?.[1] || null,
      ),
      bodyHtml: block.match(/<div class="pos_description">([\s\S]*?)$/i)?.[1] || '',
    })
  }

  return sections
}

const extractSummaryCards = (html) =>
  [...String(html ?? '').matchAll(/<div class="posnav_header[^"]*" id="(list\d+)">[\s\S]*?<strong class="blockTxt">([\s\S]*?)<\/strong>\s*([\s\S]*?)<br>[\s\S]*?<small>([\s\S]*?)<\/small>/gi)]
    .map((match) => ({
      sectionId: normalizeWhitespace(match[1]),
      title: normalizeTitle(match[2]),
      location: normalizeWhitespace(match[3]),
      postingDate: parsePostedOnDate(match[4]),
    }))

const extractDescription = (html) =>
  normalizeWhitespace(
    String(html ?? '')
      .replace(/<p><strong>\s*Minimum Experience:\s*<\/strong>[\s\S]*?<\/p>/gi, '')
      .replace(/<p>&nbsp;<\/p>/gi, ''),
  )

const extractExperience = (html) =>
  normalizeWhitespace(
    String(html ?? '').match(/<p><strong>\s*Minimum Experience:\s*<\/strong>\s*([\s\S]*?)<\/p>/i)?.[1]
      || null,
  )

const buildApplyUrl = () => new URL('#applyNow', CAREER_PAGE_URL).toString()
const buildSourceUrl = (sectionId) => new URL(`#${sectionId}`, CAREER_PAGE_URL).toString()

export const extractSearchResults = (html) => {
  const sections = buildSectionMap(html)

  return extractSummaryCards(html)
    .map((card) => {
      const details = sections.get(card.sectionId)
      if (!card.sectionId || !card.title || !card.location || !details) return null

      return {
        title: card.title,
        company: COMPANY,
        department: null,
        location: `${card.location}, India`,
        city: extractCity(card.location),
        state: null,
        country: 'India',
        jobId: card.sectionId,
        requisitionId: card.sectionId,
        sourceUrl: buildSourceUrl(card.sectionId),
        applyUrl: buildApplyUrl(),
        employmentType: null,
        experienceRequired: extractExperience(details.bodyHtml),
        minimumQualification: null,
        preferredQualification: null,
        requiredSkills: [],
        postingDate: details.postingDate || card.postingDate,
        closingDate: null,
        jobDescription: extractDescription(details.bodyHtml),
        remoteStatus: 'On-site',
      }
    })
    .filter(Boolean)
}

const verifiedTabProgram = 'e6993d86531c4e059d2b2cd4a9c0cc81fb60a818ef0d0de76ee9daff0780b858'
const fail = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  failureKind: 'surface_drift_or_fail_closed', sourceScopeComplete: false, ...fields,
})

const fetchExactCareers = async (url, init, fetchImpl) => {
  const request = () => fetchImpl(url, { ...init, headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' } })
  let response
  try {
    response = await request()
  } catch (error) {
    if (!['UND_ERR_CONNECT_TIMEOUT', 'ETIMEDOUT'].includes(error.cause?.code ?? error.code)) throw error
    await delay(500, undefined, { signal: init.signal })
    response = await request()
  }
  const access = isHttpAccessChallenge(response) || response.headers.get('x-vercel-mitigated') === 'challenge'
    || [401, 403, 406, 407, 423, 429, 451].includes(response.status)
    || /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i.test(response.headers.get('location') ?? '')
  if (access || response.status !== 200 || response.url !== url) {
    void response.body?.cancel().catch(() => {})
    throw fail(`exact public careers response returned HTTP ${response.status}`, {
      status: response.status, httpStatus: response.status, requestedUrl: url, responseUrl: response.url,
      failureKind: access ? 'blocked_or_access_denied' : response.status >= 500 ? 'network_or_timeout' : 'surface_drift_or_fail_closed',
    })
  }
  return response
}

const one = (nodes, label) => {
  if (nodes.length !== 1) throw fail(`missing or ambiguous ${label}`)
  return nodes[0]
}

const worksite = (document, paragraph, title) => {
  const children = paragraph.children.slice(paragraph.children.indexOf(title) + 1)
  const end = children.findIndex(node => node?.tag === 'br' || node?.tag === 'small')
  const location = normalizeWhitespace(children.slice(0, end < 0 ? undefined : end)
    .map(node => typeof node === 'string' ? decodeNativeEntities(node) : document.text(node)).join(' '))
  if (!/^(?:North Delhi \(Rohini\)|Rohini(?: \((?:Rotational|Flexible) shifts\))?)$/i.test(location ?? '')) {
    throw fail('authored Nethues worksite requires verification')
  }
  return location
}

const roleHeading = (document, node) => {
  const title = one(document.nodes(child => child.tag === 'strong' && document.hasClass(child, 'blockTxt'), node), 'role title')
  const paragraph = one(document.nodes(child => child.tag === 'p' && child.children.includes(title), node), 'role worksite block')
  return { title: document.text(title), location: worksite(document, paragraph, title) }
}

const publishDate = (document, node) => {
  const date = parsePostedOnDate(document.text(node))
  try { return nativeDate(date, { required: true }).raw } catch { throw fail('missing or invalid authored role posting date') }
}

const currentListings = async reader => {
  const page = await reader.read(CAREER_PAGE_URL)
  const { titles } = activeHead(page.body)
  if (titles.some(title => /^(?:Just a moment|Access Denied|Forbidden|Verify You Are Human|Attention Required)\b/i.test(title))) {
    throw fail('public careers publisher access restricted', { status: page.status, requestedUrl: page.url, failureKind: 'blocked_or_access_denied' })
  }
  const document = readNativeDocument(page.body)
  const canonical = one(document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'employer canonical URL')
  if (titles.length !== 1 || titles[0] !== 'We Are Hiring, Latest IT Jobs in Delhi - Nethues Technologies'
    || canonical.attrs.href !== CAREER_PAGE_URL || document.nodes(node => node.tag === 'base').length) throw fail('exact Nethues employer publisher changed')
  const tabProgram = activeScripts(page.body).filter(program => createHash('sha256').update(program).digest('hex') === verifiedTabProgram)
  if (tabProgram.length !== 1) throw fail('public inline role and shared intake controls changed')
  const apply = one(document.nodes(node => node.tag === 'button' && node.attrs.id === 'applyNow'
    && document.text(node) === 'Apply Now'), 'shared application control')
  const applyButton = one(document.nodes(node => document.hasClass(node, 'btnDiv') && node.children.includes(apply)), 'application control container')
  one(document.nodes(node => node.children.some((child, index) => child === applyButton
    && document.hasClass(node.children.slice(index + 1).find(item => typeof item !== 'string') ?? { attrs: {} }, 'applyForm'))), 'shared application declaration')

  const tabs = document.nodes(node => node.tag === 'div' && document.hasClass(node, 'posnav_header'))
  const panes = document.nodes(node => node.tag === 'div' && document.hasClass(node, 'positions'))
  if (!tabs.length || tabs.length !== panes.length || tabs.length > 48) throw fail('current Nethues role roster changed')
  const ids = new Set()
  return tabs.map(tab => {
    const id = tab.attrs.id
    if (!/^list\d+$/.test(id ?? '') || ids.has(id)) throw fail('duplicate or invalid inline role identifier')
    ids.add(id)
    const pane = one(panes.filter(candidate => document.hasClass(candidate, id)), 'role detail pane')
    const header = one(document.nodes(node => document.hasClass(node, 'pos_header'), pane), 'detail pane title and worksite')
    const summary = roleHeading(document, tab)
    const detail = roleHeading(document, header)
    const postingDate = publishDate(document, one(document.nodes(node => node.tag === 'small', tab), 'list publication date'))
    const detailDate = publishDate(document, one(document.nodes(node => document.hasClass(node, 'posdate'), header), 'detail publication date'))
    if (!summary.title || summary.title !== detail.title || summary.location !== detail.location || postingDate !== detailDate) {
      throw fail('inline role identity, worksite or publication date conflicts')
    }

    const content = one(document.nodes(node => document.hasClass(node, 'pos_description'), pane), 'role criteria body')
    const blocks = document.nodes(node => ['p', 'li', 'h4'].includes(node.tag), content).map(document.text).filter(Boolean)
    const experienceRequired = blocks.find(line => /^Minimum Experience:/i.test(line))?.replace(/^Minimum Experience:\s*/i, '') ?? null
    const jobDescription = blocks.filter(line => !/^(?:Minimum Experience|Email|Contact)\s*:/i.test(line)).join(' ')
    if (jobDescription.length < 100) throw fail('authored role criteria unavailable')
    return { title: detail.title, company: COMPANY, department: null, location: 'Rohini, Delhi, India', sourceWorksite: detail.location,
      city: 'Rohini', state: 'Delhi', country: 'India', jobId: id, requisitionId: id,
      sourceUrl: buildSourceUrl(id), applyUrl: buildApplyUrl(), employmentType: null, experienceRequired,
      minimumQualification: null, preferredQualification: null, requiredSkills: [], postingDate, closingDate: null,
      jobDescription, remoteStatus: null, sourceDetailComplete: true, sourceListingComplete: false,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false }
  })
}

const runCurrentPublisher = async (options, now, maxJobs, decorate) => {
  const reader = createFirstPartyDocumentReader({ ...options,
    fetchImpl: (url, init) => fetchExactCareers(url, init, options.fetchImpl ?? fetch),
  }, { source: SOURCE, urls: [CAREER_PAGE_URL] })
  try {
    const opening = await currentListings(reader)
    const closing = await currentListings(reader)
    if (JSON.stringify(opening) !== JSON.stringify(closing)) throw fail('closing Nethues role roster changed')
    reader.check()
    const jobs = decorate(opening, maxJobs)
    attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows', observedVacancyCount: opening.length,
      observedRecordCount: opening.length, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
      tabProgramSha256: verifiedTabProgram, openingIds: opening.map(job => job.jobId), closingIds: closing.map(job => job.jobId),
      sharedApplicationDeclarationUrl: buildApplyUrl(), companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(jobs, { status: 'discovery-only', surface: CAREER_PAGE_URL, firstParty: true,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: reader.stats().requests, verifiedAt: now(),
      reason: 'matched-inline-role-details-with-original-posting-dates-and-unverified-company-totals' })
  } finally { reader.close() }
}

export const createNethuesTechnologiesScraper = ({
  maxJobs = null,
  now = () => new Date().toISOString(),
} = {}) => ({
  async run({ fetchText, now: overrideNow, ...options } = {}) {
    const timestamp = overrideNow || now
    const decorate = (jobs, limit) => {
      const selectedJobs = Number.isFinite(limit) ? jobs.slice(0, limit) : jobs
      const scrapedAt = timestamp()
      return selectedJobs.map(job => ({ ...job, source: SOURCE, link: job.applyUrl || job.sourceUrl, scrapedAt }))
    }
    if (!fetchText || options.fetchImpl) return runCurrentPublisher(options, timestamp, maxJobs, decorate)
    return decorate(extractSearchResults(await fetchText(CAREER_PAGE_URL)), maxJobs)
  },
})

export const run = async (options = {}) => createNethuesTechnologiesScraper(options).run(options)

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
