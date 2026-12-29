import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { nativeDate } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { normalizeCity } from '../../scraper-support/utils/cityNormalizer.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'promantiabusinesssolutionspvtltd'
export const COMPANY = 'PROMANTIA Business Solutions Pvt. Ltd.'
export const CAREERS_URL = 'https://promantia.in/career/'
export const CAREERS_EMAIL = 'careers@promantia.com'
export const APPLY_POPUP_CLASS = 'sg-popup-id-1251'
export const APPLY_POPUP_CONTAINER = 'sgpb-main-popup-data-container-1251'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&#x([0-9a-f]+);/gi, (_, codePoint) => String.fromCodePoint(Number.parseInt(codePoint, 16)))
  .replace(/&#(\d+);/g, (_, codePoint) => String.fromCodePoint(Number.parseInt(codePoint, 10)))
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
  .replace(/&ndash;|&mdash;|[\u2012\u2013\u2014\u2015]/g, '-')
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')

const normalizeWhitespace = (value) => decodeHtmlEntities(String(value ?? ''))
  .replace(/<br\s*\/?>/gi, ' ')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim() || null

const stripTags = (value) => normalizeWhitespace(
  decodeHtmlEntities(String(value ?? ''))
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' '),
)

const toAbsoluteUrl = (value) => {
  try {
    return new URL(value, CAREERS_URL).toString()
  } catch {
    return null
  }
}

const toJobSlug = (url) => {
  try {
    return new URL(url).pathname.replace(/\/+$/, '').split('/').filter(Boolean).at(-1) || null
  } catch {
    return null
  }
}

const normalizeComparableTitle = (value) => normalizeWhitespace(value)
  ?.replace(/\b20\d{2}\b/g, ' ')
  .replace(/[^a-z0-9]+/gi, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase() || null

const titlesMatch = (listingTitle, candidateTitle) => {
  const listing = normalizeComparableTitle(listingTitle)
  const candidate = normalizeComparableTitle(candidateTitle)

  return Boolean(listing && candidate && (candidate.includes(listing) || listing.includes(candidate)))
}

const extractLabelValue = (html, label) => {
  const pattern = new RegExp(
    `<(?:strong|b)[^>]*>\\s*${label}:\\s*<\\/(?:strong|b)>\\s*([^<]+)`,
    'i',
  )

  return normalizeWhitespace(String(html ?? '').match(pattern)?.[1] ?? null)
}

const inferLocationFromText = (value) => {
  const text = stripTags(value)
  if (!text) return { location: null, city: null }

  if (/\b(?:bangalore|bengaluru)\b/i.test(text)) {
    return { location: 'Bangalore, India', city: 'Bangalore' }
  }

  if (/\bNCR\b/i.test(text)) {
    return { location: 'NCR, India', city: null }
  }

  if (/\bIndia\b/i.test(text)) {
    const normalized = normalizeWhitespace(text)
    const city = normalizeCity(normalized.replace(/,\s*India$/i, ''))
    return { location: normalized, city: city === normalized ? null : city }
  }

  return { location: null, city: null }
}

const inferExperience = (value) => {
  const text = stripTags(value)
  if (!text) return null

  const match = text.match(/(\d+\s*(?:-\s*\d+)?\+?)\s*years?/i)
  return normalizeWhitespace(match?.[1] ? `${match[1]} years` : null)
}

const extractDetailTitle = (html) => {
  const page = String(html ?? '')
  const candidates = [
    extractLabelValue(page, 'Job Title'),
    normalizeWhitespace(
      page.match(/font-size:\s*xx-large[^>]*>\s*<b>([\s\S]*?)<\/b>/i)?.[1] ?? null,
    ),
    normalizeWhitespace(
      page.match(/font-size:\s*xx-large[^>]*>\s*([\s\S]*?)<\/span>/i)?.[1] ?? null,
    ),
    normalizeWhitespace(page.match(/<h1[^>]*class=["'][^"']*\bentry-title\b[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? null),
  ]

  return candidates.find(Boolean) || null
}

const extractPopupPageTitle = (html) => normalizeWhitespace(
  String(html ?? '').match(/<input[^>]+name=["']page-title["'][^>]+value=["']([^"']+)["']/i)?.[1] ?? null,
)

const extractEntryContentText = (html) => {
  const page = String(html ?? '')
  const start = page.indexOf('<div class="entry-content">')
  if (start === -1) return stripTags(page)

  const popupIndex = page.indexOf('sgpb-main-popup-data-container-1251', start)
  const articleIndex = page.indexOf('</article>', start)
  let end = popupIndex
  if (end === -1 || (articleIndex !== -1 && articleIndex < end)) {
    end = articleIndex
  }
  if (end === -1) end = page.length

  const chunk = page
    .slice(start, end)
    .replace(/<a[^>]*sg-popup-id-1251[^>]*>[\s\S]*?<\/a>/gi, ' ')

  return stripTags(chunk)
}

export const hasOfficialCareersSignal = (html) => {
  const page = String(html ?? '')
  const text = stripTags(page) || ''

  return /<title>\s*Career\s*-\s*Promantia Business Solutions Pvt\. Ltd\.\s*<\/title>/i.test(page)
    && /The following are the positions for which we are currently recruiting/i.test(text)
    && new RegExp(`mailto:${CAREERS_EMAIL}`, 'i').test(page)
    && (new RegExp(APPLY_POPUP_CONTAINER).test(page) || new RegExp(APPLY_POPUP_CLASS).test(page))
    && (
      /Upload Your Resume/i.test(text)
      || (/name=["']resume["']/i.test(page) && /type=["']file["']/i.test(page))
    )
}

export const extractListings = (html) => {
  if (!hasOfficialCareersSignal(html)) {
    throw new Error('Promantia verified careers page no longer matches the trusted first-party public jobs surface')
  }

  const jobs = [...String(html ?? '').matchAll(
    /<p>\s*<strong>([\s\S]*?)<\/strong>\s*<\/p>\s*<p>([\s\S]*?)<\/p>\s*<p[^>]*>\s*<a[^>]+href=["']([^"']+)["'][^>]*>\s*For more details\s*<\/a>\s*<\/p>/gi,
  )]
    .map((match) => {
      const title = normalizeWhitespace(match[1])
      const summary = stripTags(match[2])
      const sourceUrl = toAbsoluteUrl(match[3])
      const jobSlug = toJobSlug(sourceUrl)

      if (!title || !summary || !sourceUrl || !jobSlug) return null

      return {
        title,
        summary,
        sourceUrl,
        applyUrl: sourceUrl,
        jobId: `${SOURCE}-${jobSlug}`,
        requisitionId: `${SOURCE}-${jobSlug}`,
      }
    })
    .filter(Boolean)

  if (jobs.length === 0) {
    throw new Error('Promantia verified careers page no longer exposes the expected public job blocks')
  }

  return jobs
}

export const extractJobDetail = (html, listing = {}) => {
  const page = String(html ?? '')
  const detailTitle = extractDetailTitle(page)
  const popupPageTitle = extractPopupPageTitle(page)
  const detailMatchesListing = titlesMatch(listing.title, detailTitle) || titlesMatch(listing.title, popupPageTitle)
  const fallbackLocation = inferLocationFromText(listing.summary)
  const fallbackExperience = inferExperience(listing.summary)

  if (!detailMatchesListing) {
    return {
      ...listing,
      location: fallbackLocation.location,
      city: fallbackLocation.city,
      country: 'India',
      employmentType: null,
      minimumQualification: null,
      preferredQualification: null,
      requiredSkills: [],
      postingDate: null,
      closingDate: null,
      experienceRequired: fallbackExperience,
      jobDescription: listing.summary || null,
    }
  }

  const detailText = extractEntryContentText(page)
  const locationInfo = inferLocationFromText(extractLabelValue(page, 'Location') || detailText || listing.summary)
  const experienceRequired = inferExperience(extractLabelValue(page, 'Experience') || detailText || listing.summary)

  return {
    ...listing,
    title: listing.title || detailTitle || popupPageTitle || null,
    location: locationInfo.location || fallbackLocation.location,
    city: locationInfo.city || fallbackLocation.city,
    country: 'India',
    employmentType: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: [],
    postingDate: null,
    closingDate: null,
    experienceRequired: experienceRequired || fallbackExperience,
    jobDescription: detailText || listing.summary || null,
  }
}

const publisherFailure = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  failureKind: 'surface_drift_or_fail_closed', sourceScopeComplete: false, ...fields,
})

const isDeclaredRoleUrl = (value) => {
  if (!URL.canParse(value)) return false
  const url = new URL(value)
  return url.href !== CAREERS_URL && url.origin === new URL(CAREERS_URL).origin && !url.username && !url.password
    && !url.search && !url.hash && /^\/[a-z\d-]+\/?$/.test(url.pathname)
}

const readExactResponse = async (url, init, fetchImpl) => {
  const request = () => fetchImpl(url, { ...init, headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' } })
  let response
  try {
    response = await request()
  } catch (error) {
    if (!['UND_ERR_CONNECT_TIMEOUT', 'ETIMEDOUT'].includes(error.cause?.code ?? error.code)) throw error
    await delay(500, undefined, { signal: init.signal })
    response = await request()
  }
  const status = response.status
  const access = isHttpAccessChallenge(response) || response.headers.get('x-vercel-mitigated') === 'challenge'
    || [401, 403, 406, 407, 423, 429, 451].includes(status)
    || /\/(?:authwall|checkpoint|login|sign-in|signin|sso|wp-login\.php)(?:[/?#]|$)/i.test(response.headers.get('location') ?? '')
  if (access || status !== 200 || response.url !== url) {
    void response.body?.cancel().catch(() => {})
    const unavailableRole = !access && url === response.url && isDeclaredRoleUrl(url) && response.headers.get('retry-after') === null
      && [404, 410, 500, 502, 503, 504].includes(status)
    throw publisherFailure(`original public response returned HTTP ${status}`, {
      status, httpStatus: status, requestedUrl: url, responseUrl: response.url, unavailableRole,
      failureKind: access ? 'blocked_or_access_denied' : status >= 500 ? 'network_or_timeout' : 'surface_drift_or_fail_closed',
    })
  }
  return response
}

const readPromantiaDocument = (page) => {
  const document = readNativeDocument(page.body)
  const { titles, metas } = activeHead(page.body)
  if (titles.some(title => /^(?:Just a moment|Access Denied|Forbidden|Verify You Are Human|Attention Required)\b/i.test(title))) {
    throw publisherFailure('public publisher access restricted', {
      failureKind: 'blocked_or_access_denied', status: page.status, requestedUrl: page.url,
    })
  }
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const entries = document.nodes(node => node.tag === 'div' && document.hasClass(node, 'entry-content'))
  return titles.length === 1 && / - Promantia Business Solutions Pvt\. Ltd\.$/i.test(titles[0])
    && canonicals.length === 1 && canonicals[0].attrs.href === page.url
    && !document.nodes(node => node.tag === 'base').length && entries.length === 1
    ? { document, entry: entries[0], title: titles[0], metas } : null
}

const readCurrentCards = async (reader) => {
  const publication = readPromantiaDocument(await reader.read(CAREERS_URL))
  if (publication?.title !== 'Career - Promantia Business Solutions Pvt. Ltd.') throw publisherFailure('exact careers publisher identity changed')
  const { document, entry } = publication
  const introduction = document.nodes(node => node.tag === 'p'
    && /^The following are the positions for which we are currently recruiting\.$/i.test(document.text(node)), entry)
  const sharedResume = document.nodes(node => node.tag === 'a' && node.attrs.href === `mailto:${CAREERS_EMAIL}`, entry)
  const cards = document.nodes(node => node.tag === 'div' && document.hasClass(node, 'career-box'), entry)
  if (introduction.length !== 1 || !sharedResume.length || !cards.length || cards.length > 48) throw publisherFailure('current career cards or shared resume declaration changed')
  const seen = new Set()
  return cards.map(card => {
    const paragraphs = document.nodes(node => node.tag === 'p', card)
    const links = document.nodes(node => node.tag === 'a' && /^for more details$/i.test(document.text(node)), card)
    const title = paragraphs.length === 3 ? normalizeWhitespace(document.text(paragraphs[0])) : null
    const summary = paragraphs.length === 3 ? normalizeWhitespace(document.text(paragraphs[1])) : null
    const sourceUrl = links.length === 1 ? toAbsoluteUrl(links[0].attrs.href) : null
    if (!title || !summary || !isDeclaredRoleUrl(sourceUrl) || seen.has(sourceUrl)) throw publisherFailure('current role card link or identity changed')
    seen.add(sourceUrl)
    const jobId = `${SOURCE}-${toJobSlug(sourceUrl)}`
    return { title, summary, sourceUrl, jobId, requisitionId: jobId }
  })
}

const roleLines = (document, entry) => document.nodes(node => node.tag === 'p', entry).flatMap(paragraph => {
  const lines = ['']
  for (const child of paragraph.children) {
    if (child?.tag === 'br' && !child.inert) lines.push('')
    else lines[lines.length - 1] += typeof child === 'string' ? decodeNativeEntities(child) : document.text(child)
  }
  return lines.map(normalizeWhitespace).filter(Boolean)
})

const authoredField = (lines, label) => {
  const prefix = new RegExp(`^${label}\\s*:\\s*`, 'i')
  const values = lines.filter(line => prefix.test(line)).map(line => normalizeWhitespace(line.replace(prefix, ''))).filter(Boolean)
  return values.length === 1 ? values[0] : null
}

const verifiedWorksite = (value) => {
  if (/^(?:Bangalore|Bengaluru)(?:,\s*(?:Karnataka|India))?(?:,\s*India)?$/i.test(value ?? '')
    || /^Work from office at Bangalore and may entail travel to other locations in India\.?$/i.test(value ?? '')) {
    return { location: 'Bangalore, India', city: 'Bangalore', country: 'India' }
  }
  if (/^(?:Delhi\s+)?NCR(?:,\s*India)?$/i.test(value ?? '')) return { location: 'NCR, India', city: null, country: 'India' }
  return { location: value, city: null, country: null }
}

const comparableRoleHeading = value => normalizeWhitespace(value)?.replace(/(?:\s*-\s*|\s+)20\d{2}$/, '').toLowerCase()

const currentDetail = (card, page) => {
  const publication = readPromantiaDocument(page)
  if (!publication) return { hold: 'role-publisher-unverified' }
  const { document, entry, title, metas } = publication
  const headings = document.nodes(node => node.tag === 'h1' && document.hasClass(node, 'entry-title'))
  const expected = comparableRoleHeading(card.title)
  if (headings.length !== 1 || comparableRoleHeading(document.text(headings[0])) !== expected
    || comparableRoleHeading(title.replace(/ - Promantia Business Solutions Pvt\. Ltd\.$/i, '')) !== expected) {
    return { hold: 'role-identity-unverified' }
  }

  const lines = roleLines(document, entry)
  const sourceLocation = authoredField(lines, 'Location')
  const worksite = verifiedWorksite(sourceLocation)
  const popup = document.nodes(node => node.tag === 'a' && document.hasClass(node, APPLY_POPUP_CLASS)
    && /^apply now$/i.test(document.text(node)) && node.attrs.href === 'javascript:void(0);', entry)
  const popupDeclaration = document.nodes(node => document.hasClass(node, APPLY_POPUP_CONTAINER))
  const applyUrl = popup.length === 1 && popupDeclaration.length === 1 ? card.sourceUrl : null
  const dates = [...new Set(metas.filter(meta => meta.property === 'article:published_time').map(meta => meta.content))]
  const date = dates.length === 1 ? dates[0] : null
  let postingDate = null
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(date) && Number.isFinite(Date.parse(date))) {
    try { postingDate = nativeDate(date.slice(0, 10)).raw } catch { /* Hold unverified publication dates. */ }
  }
  const listItems = document.nodes(node => node.tag === 'li', entry).map(document.text)
  const bulletLines = lines.map(line => line.match(/^[●•]\s+(.+)$/u)?.[1])
  const responsibilities = [...new Set([...listItems, ...bulletLines].filter(Boolean))]
  const description = normalizeWhitespace(document.text(entry).replace(/\bAPPLY NOW\s*$/i, ''))
  const qualified = Boolean(worksite.country && postingDate && applyUrl && description && description.length >= 100 && responsibilities.length)
  return {
    ...worksite, sourceLocation, applyUrl, postingDate, jobDescription: qualified ? description : null,
    minimumQualification: authoredField(lines, '(?:qualification|education requirement)'),
    experienceRequired: inferExperience(authoredField(lines, 'Experience') || description),
    requiredSkills: qualified ? responsibilities : [],
    hold: qualified ? null : 'role-criteria-worksite-date-or-application-unverified',
  }
}

const runCurrentPublisher = async (options, maxJobs, now) => {
  const reader = createFirstPartyDocumentReader({ ...options,
    fetchImpl: (url, init) => readExactResponse(url, init, options.fetchImpl ?? fetch),
  }, { source: SOURCE, urls: [CAREERS_URL], roleURL: isDeclaredRoleUrl })
  try {
    const opening = await readCurrentCards(reader)
    const selected = Number.isInteger(maxJobs) && maxJobs > 0 ? opening.slice(0, maxJobs) : opening
    const jobs = [], held = []
    for (const card of selected) {
      reader.allowRole(card.sourceUrl)
      let detail
      let status = 200
      try {
        detail = currentDetail(card, await reader.read(card.sourceUrl))
      } catch (error) {
        if (!error.unavailableRole) throw error
        detail = { hold: 'role-http-unavailable' }
        status = error.status
      }
      const { hold, ...criteria } = detail
      const summaryWorksite = card.summary.match(/\b(?:based|located)\s+in\s+(Bangalore|Bengaluru|NCR)\b/i)?.[1] ?? null
      const worksite = criteria.location ? { location: criteria.location, city: criteria.city, country: criteria.country }
        : verifiedWorksite(summaryWorksite)
      if (hold) {
        held.push({ title: card.title, url: card.sourceUrl, summary: card.summary, status, hold,
          ...worksite, applicationDeclaration: criteria.applyUrl ?? null })
        continue
      }
      jobs.push({ ...card, company: COMPANY, source: SOURCE, link: card.sourceUrl, scrapedAt: now(),
        ...criteria, ...worksite, sourceDetailComplete: true,
        sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      })
    }

    const closing = await readCurrentCards(reader)
    if (JSON.stringify(opening) !== JSON.stringify(closing)) throw publisherFailure('current careers roster changed during closing')
    reader.check()
    attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows', observedVacancyCount: opening.length,
      observedRecordCount: opening.length, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
      openingIds: opening.map(row => row.sourceUrl), closingIds: closing.map(row => row.sourceUrl), held,
      sharedResumeDeclaration: `mailto:${CAREERS_EMAIL}`, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(jobs, { status: jobs.length ? 'discovery-only' : 'coverage-gap',
      surface: CAREERS_URL, firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
      pagesFetched: reader.stats().requests, verifiedAt: now(), reason: 'matched-first-party-roster-with-unverified-company-totals' })
  } finally { reader.close() }
}

export const createPromantiaScraper = ({ maxJobs = null, now = () => new Date().toISOString() } = {}) => ({
  async run({ fetchText, fetchDetailText, now: overrideNow, ...options } = {}) {
    if (!fetchText || options.fetchImpl) return runCurrentPublisher(options, options.maxJobs ?? maxJobs, overrideNow || now)
    const listings = extractListings(await fetchText(CAREERS_URL))
    const selected = Number.isInteger(maxJobs) && maxJobs > 0
      ? listings.slice(0, maxJobs)
      : listings
    const jobs = []
    const detailFetcher = fetchDetailText || fetchText

    for (const listing of selected) {
      let detail = extractJobDetail('', listing)

      try {
        const detailHtml = await detailFetcher(listing.sourceUrl)
        detail = extractJobDetail(detailHtml, listing)
      } catch {
        detail = extractJobDetail('', listing)
      }

      jobs.push({
        ...detail,
        company: COMPANY,
        source: SOURCE,
        link: detail.applyUrl || detail.sourceUrl,
        scrapedAt: (overrideNow || now)(),
      })
    }

    return jobs
  },
})

export const run = async (options = {}) => createPromantiaScraper().run(options)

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
