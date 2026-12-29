import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { normalizeCity } from '../../scraper-support/utils/cityNormalizer.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'vayavyalabs'
export const COMPANY = 'Vayavya Labs'
export const HOMEPAGE_URL = 'https://vayavyalabs.com/'
export const CAREERS_URL = 'https://vayavyalabs.com/careers/'

const COMPANY_DOMAIN = 'vayavyalabs.com'
const ATS_PLATFORM = 'official-company-careers'
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const CATEGORY_TO_DEPARTMENT = {
  'agentic-ai': 'Agentic AI',
  'career-automotive': 'Automotive',
  'career-communications-connectivity': 'Communications & Connectivity',
  'eda-semiconductors': 'EDA & Semiconductors',
  'non-technical': 'Non-Technical',
}

const CITY_METADATA = {
  belagavi: { city: 'Belagavi', state: 'Karnataka' },
  bengaluru: { city: 'Bengaluru', state: 'Karnataka' },
  bangalore: { city: 'Bengaluru', state: 'Karnataka' },
  pune: { city: 'Pune', state: 'Maharashtra' },
}

const repairMojibake = (value) => {
  const normalized = String(value ?? '')
  if (!/[ÃÂâ]/.test(normalized)) return normalized

  try {
    const repaired = Buffer.from(normalized, 'latin1').toString('utf8')
    return repaired.includes('\uFFFD') ? normalized : repaired
  } catch {
    return normalized
  }
}

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/[\s\S]*/, (match) => repairMojibake(match))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
  .replace(/&ndash;|&mdash;|&#8211;|&#8212;/gi, '-')
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')
  .replace(/\u00c2/g, '')

const normalizeWhitespace = (value) => {
  const normalized = decodeHtmlEntities(value)
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const stripTags = (value) => normalizeWhitespace(
  decodeHtmlEntities(String(value ?? ''))
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/ul|\/ol)\b[^>]*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n')
    .replace(/<p\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' '),
)

const toAbsoluteUrl = (value, baseUrl = HOMEPAGE_URL) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null

  try {
    return new URL(normalized, baseUrl).toString()
  } catch {
    return null
  }
}

const slugify = (value) => normalizeWhitespace(value)
  ?.toLowerCase()
  .replace(/['"]/g, '')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '') || null

const dedupe = (values) => {
  const seen = new Set()
  const output = []

  for (const value of values) {
    const normalized = normalizeWhitespace(value)
    if (!normalized || seen.has(normalized.toLowerCase())) continue
    seen.add(normalized.toLowerCase())
    output.push(normalized)
  }

  return output
}

const normalizeDepartment = (classNames = '') => {
  const normalized = String(classNames ?? '')
    .split(/\s+/)
    .map((value) => value.trim().toLowerCase())
    .find((value) => CATEGORY_TO_DEPARTMENT[value])

  return normalized ? CATEGORY_TO_DEPARTMENT[normalized] : null
}

const normalizeExperience = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null

  const rangeMatch = normalized.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*years?/i)
  if (rangeMatch) return `${rangeMatch[1]}-${rangeMatch[2]} Years`

  const plusMatch = normalized.match(/(\d+(?:\.\d+)?)\s*\+?\s*years?/i)
  if (plusMatch) return `${plusMatch[1]} Years`

  return normalized
}

const normalizeMailtoUrl = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized || !normalized.toLowerCase().startsWith('mailto:')) return null

  const email = normalized.match(/^mailto:([^?]+)/i)?.[1]
  if (!email) return null

  const subject = normalized.match(/[?&]subject=([^&]+)/i)?.[1]
  return subject
    ? `mailto:${email}?subject=${subject}`
    : `mailto:${email}`
}

const extractPublishedDate = (html) => {
  const match = String(html ?? '').match(/article:published_time" content="(\d{4}-\d{2}-\d{2})T/i)
  return match?.[1] || null
}

const extractLabeledField = (html, label) => {
  const pattern = new RegExp(`<strong>${label}:<\\/strong>\\s*([\\s\\S]*?)(?:<\\/p>|<br\\s*\\/?>)`, 'i')
  return stripTags(String(html ?? '').match(pattern)?.[1])
}

const extractListItems = (html) => Array.from(
  String(html ?? '').matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi),
  (match) => stripTags(match[1]),
).filter(Boolean)

const getLocationMetadata = (value) => {
  const normalized = normalizeWhitespace(value)
  if (/(?:^|,)\s*United States(?: of America)?$/i.test(normalized ?? '')) {
    const [city, state] = normalized.split(',').map(part => part.trim())
    return { location: normalized, city: city === normalized ? null : city,
      state: /United States/i.test(state ?? '') ? null : state ?? null, country: 'United States' }
  }
  if (!normalized) {
    return {
      location: 'India',
      city: null,
      state: null,
      country: 'India',
    }
  }

  const rawSegments = normalized
    .split('/')
    .map((item) => normalizeWhitespace(item))
    .filter(Boolean)

  const uniqueCities = dedupe(rawSegments
    .map((segment) => segment.split(',')[0]?.trim())
    .map((segment) => {
      const normalizedCity = normalizeCity(segment)
      const metadata = normalizedCity ? CITY_METADATA[normalizedCity.toLowerCase()] : null
      return metadata?.city || normalizedCity
    }))

  const stateCandidates = dedupe(rawSegments.flatMap((segment) => {
    const values = []
    if (/karnataka/i.test(segment)) values.push('Karnataka')
    const firstSegment = segment.split(',')[0]?.trim()
    const normalizedCity = normalizeCity(firstSegment)
    const metadata = normalizedCity ? CITY_METADATA[normalizedCity.toLowerCase()] : null
    if (metadata?.state) values.push(metadata.state)
    return values
  }))

  const state = stateCandidates.length === 1 ? stateCandidates[0] : null
  const city = uniqueCities.length === 1 ? uniqueCities[0] : null
  const locationParts = []

  if (uniqueCities.length > 0) {
    locationParts.push(uniqueCities.join(' / '))
  } else if (normalized) {
    locationParts.push(normalized)
  }

  if (state && !locationParts.some((item) => item.toLowerCase().includes(state.toLowerCase()))) {
    locationParts.push(state)
  }

  if (!locationParts.some((item) => /india/i.test(item))) {
    locationParts.push('India')
  }

  return {
    location: locationParts.join(', '),
    city,
    state,
    country: 'India',
  }
}

const extractPrimaryDetailContent = (html) => {
  const match = String(html ?? '').match(
    /elementor-widget-text-editor[\s\S]*?<div class="elementor-widget-container">\s*([\s\S]*?)\s*<\/div>\s*<\/div>[\s\S]*?elementor-widget-button/i,
  )

  return match?.[1] || null
}

const extractExperienceFromBody = (contentText) => {
  const normalized = normalizeWhitespace(contentText)
  if (!normalized) return null

  const match = normalized.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*years?/i)
    || normalized.match(/(\d+(?:\.\d+)?)\s*\+?\s*years?/i)

  return match ? normalizeExperience(match[0]) : null
}

export const hasOfficialHomepageSignal = (html) => {
  const page = String(html ?? '')

  return /<title>\s*Home\s*-\s*Vayavya Labs Pvt\. Ltd\.\s*<\/title>/i.test(page)
    && /<link rel="canonical" href="https:\/\/vayavyalabs\.com\/"\s*\/?>/i.test(page)
    && /Vayavya Labs Pvt\. Ltd\./i.test(page)
    && /href="https:\/\/vayavyalabs\.com\/careers\/"/i.test(page)
}

export const hasOfficialCareersSignal = (html) => {
  const page = String(html ?? '')

  return /<title>\s*Careers\s*-\s*Vayavya Labs Pvt\. Ltd\.\s*<\/title>/i.test(page)
    && /<link rel="canonical" href="https:\/\/vayavyalabs\.com\/careers\/"\s*\/?>/i.test(page)
    && /Current Openings/i.test(page)
    && /href="https:\/\/vayavyalabs\.com\/current_opening\//i.test(page)
    && /Vayavya Labs Pvt\. Ltd\./i.test(page)
}

export const extractJobCards = (html) => {
  if (!hasOfficialCareersSignal(html)) {
    throw new Error('Vayavya Labs verified careers page no longer matches the trusted first-party surface')
  }

  const cards = Array.from(
    String(html ?? '').matchAll(
      /<div class="premium-blog-post-outer-container ([^"]*\bcurrent-openings\b[^"]*)"[\s\S]*?<a href="([^"]+)" target="_self"[^>]*>\s*([\s\S]*?)\s*<\/a>[\s\S]*?<p class="premium-blog-post-content">([\s\S]*?)<\/p>/gi,
    ),
    (match) => {
      const sourceUrl = toAbsoluteUrl(match[2], CAREERS_URL)
      const title = stripTags(match[3])
      const summary = stripTags(match[4])

      if (!sourceUrl || !title || !summary) return null

      return {
        title,
        sourceUrl,
        department: normalizeDepartment(match[1]),
        summary,
      }
    },
  ).filter(Boolean)

  if (cards.length === 0) {
    throw new Error('Vayavya Labs careers page no longer exposes first-party current opening cards')
  }

  return Array.from(
    new Map(cards.map((card) => [card.sourceUrl, card])).values(),
  )
}

export const extractJobDetail = (card, html) => {
  const page = String(html ?? '')
  if (!/Vayavya Labs Pvt\. Ltd\./i.test(page)) {
    throw new Error(`Vayavya Labs detail page no longer verifies the exact first-party company identity for ${card.sourceUrl}`)
  }

  const canonicalUrl = toAbsoluteUrl(
    page.match(/<link rel="canonical" href="([^"]+)"/i)?.[1],
    card.sourceUrl,
  )
  if (canonicalUrl && canonicalUrl !== card.sourceUrl) {
    throw new Error(`Vayavya Labs detail page canonical changed for ${card.sourceUrl}`)
  }

  const contentHtml = extractPrimaryDetailContent(page)
  if (!contentHtml) {
    throw new Error(`Vayavya Labs detail page no longer exposes the verified primary job content block for ${card.sourceUrl}`)
  }

  const title = stripTags(page.match(/<h2 style="padding-top:15px;">([\s\S]*?)<\/h2>/i)?.[1]) || card.title
  const locationValue = extractLabeledField(contentHtml, 'Location')
  const locationMeta = getLocationMetadata(locationValue)
  const minimumQualification = extractLabeledField(contentHtml, 'Education Requirement')
  const experienceRequired = normalizeExperience(extractLabeledField(contentHtml, 'Experience'))
    || extractExperienceFromBody(stripTags(contentHtml))
  const applyUrl = normalizeMailtoUrl(
    page.match(/<a class="elementor-button[^"]*" href="([^"]+)"/i)?.[1],
  )
  const requiredSkills = extractListItems(contentHtml)
  const requisitionId = slugify(new URL(card.sourceUrl).pathname.split('/').filter(Boolean).pop())
  const jobDescription = stripTags(contentHtml)

  if (!title || !requisitionId || !jobDescription) {
    throw new Error(`Vayavya Labs detail page no longer exposes stable job metadata for ${card.sourceUrl}`)
  }

  return {
    title,
    company: COMPANY,
    department: card.department,
    location: locationMeta.location,
    city: locationMeta.city,
    state: locationMeta.state,
    country: locationMeta.country,
    jobId: `${SOURCE}-${requisitionId}`,
    requisitionId,
    sourceUrl: card.sourceUrl,
    applyUrl,
    employmentType: null,
    experienceRequired,
    minimumQualification,
    preferredQualification: null,
    requiredSkills,
    postingDate: extractPublishedDate(page),
    closingDate: null,
    jobDescription,
    remoteStatus: 'On-site',
  }
}

const PUBLISHER_NAME = 'Vayavya Labs Pvt. Ltd.'
const detailUnavailable = new Set([404, 410, 500, 502, 503, 504])
const fail = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  failureKind: 'surface_drift_or_fail_closed', sourceScopeComplete: false, ...fields,
})

const isExactRoleUrl = (value) => {
  if (!URL.canParse(value)) return false
  const url = new URL(value)
  return url.origin === new URL(HOMEPAGE_URL).origin && !url.username && !url.password && !url.search && !url.hash
    && /^\/current_opening\/[a-z\d-]+\/$/.test(url.pathname)
}

const readPublicResponse = async (url, init, fetchImpl) => {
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
    || /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i.test(response.headers.get('location') ?? '')
  if (access || response.url !== url || status !== 200) {
    void response.body?.cancel().catch(() => {})
    const unavailableDetail = !access && response.url === url && detailUnavailable.has(status)
      && response.headers.get('retry-after') === null && isExactRoleUrl(url)
    throw fail(`original public response returned HTTP ${status}`, {
      status, httpStatus: status, requestedUrl: url, responseUrl: response.url, unavailableDetail,
      failureKind: access ? 'blocked_or_access_denied' : status >= 500 ? 'network_or_timeout' : 'surface_drift_or_fail_closed',
    })
  }
  return response
}

const readPublisherDocument = (page, expectedTitle) => {
  const document = readNativeDocument(page.body)
  const { titles, metas } = activeHead(page.body)
  if (titles.some(title => /^(?:Just a moment|Access Denied|Forbidden|Verify You Are Human|Attention Required)\b/i.test(title))) {
    throw fail('public publisher access restricted', {
      failureKind: 'blocked_or_access_denied', status: page.status, requestedUrl: page.url,
    })
  }
  const names = new Set([`${PUBLISHER_NAME} - ${expectedTitle}`, `${expectedTitle} - ${PUBLISHER_NAME}`])
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (!titles.length || titles.some(title => !names.has(normalizeWhitespace(title))) || !canonicals.length
    || canonicals.some(node => node.attrs.href !== page.url) || document.nodes(node => node.tag === 'base').length) {
    throw fail(`exact publisher identity changed at ${page.url}`, { unverifiedDetail: isExactRoleUrl(page.url) })
  }
  return { document, metas }
}

const readCurrentRoster = async (reader) => {
  const homepage = readPublisherDocument(await reader.read(HOMEPAGE_URL), 'Home').document
  if (!homepage.nodes(node => node.tag === 'a' && toAbsoluteUrl(node.attrs.href) === CAREERS_URL
    && /^(?:careers|job openings)$/i.test(homepage.text(node))).length) throw fail('homepage Careers declaration changed')

  const careers = readPublisherDocument(await reader.read(CAREERS_URL), 'Careers').document
  const heading = careers.nodes(node => /^h[1-4]$/.test(node.tag) && careers.text(node) === 'Current Openings')
  const containers = careers.nodes(node => careers.hasClass(node, 'premium-blog-post-outer-container') && careers.hasClass(node, 'current-openings'))
  if (heading.length !== 1 || !containers.length || containers.length > 48) throw fail('current vacancy section or card bounds changed')
  const seen = new Set()
  return containers.map(container => {
    const names = careers.nodes(node => node.tag === 'h2' && careers.hasClass(node, 'premium-blog-entry-title'), container)
    const links = names.length === 1 ? careers.nodes(node => node.tag === 'a', names[0]) : []
    const title = links.length === 1 ? normalizeWhitespace(careers.text(links[0])) : null
    const sourceUrl = links.length === 1 ? toAbsoluteUrl(links[0].attrs.href, CAREERS_URL) : null
    if (!title || !isExactRoleUrl(sourceUrl) || seen.has(sourceUrl)) throw fail('current vacancy role link changed')
    seen.add(sourceUrl)
    return { title, sourceUrl, department: normalizeDepartment(container.attrs.class) }
  })
}

const paragraphLines = (document, editor) => document.nodes(node => node.tag === 'p', editor).flatMap(paragraph => {
  const lines = ['']
  for (const child of paragraph.children) {
    if (child?.tag === 'br' && !child.inert) lines.push('')
    else lines[lines.length - 1] += typeof child === 'string' ? decodeNativeEntities(child) : document.text(child)
  }
  return lines.map(normalizeWhitespace).filter(Boolean)
})

const qualifyWorksite = (location) => {
  if (!location) return null
  if (/(?:^|,)\s*United States(?: of America)?$/i.test(location)) return getLocationMetadata(location)
  const parts = location.split(/\s*[|/]\s*/)
  const cities = parts.map(part => {
    const match = /^([a-z]+)(?:\s*,\s*(Karnataka|Maharashtra|client location|India))?(?:\s*,\s*India)?(?:\s*\(\s*\d+\s+days?\s+WFO\s*\))?$/i.exec(part)
    const city = match && CITY_METADATA[match[1].toLowerCase()]
    if (!city || (/^(?:Karnataka|Maharashtra)$/i.test(match[2] ?? '') && match[2].toLowerCase() !== city.state.toLowerCase())) return null
    return city.city
  })
  return cities.every(Boolean) ? getLocationMetadata(cities.join(' / ')) : null
}

const readCurrentDetail = (card, page) => {
  const { document, metas } = readPublisherDocument(page, card.title)
  const title = document.nodes(node => node.tag === 'h2' && normalizeWhitespace(document.text(node)) === card.title)
  const articles = document.nodes(node => node.attrs['data-elementor-type'] === 'wp-post')
  if (title.length !== 1 || articles.length !== 1) return { hold: 'role-heading-or-content-root-unverified', status: page.status }
  const [article] = articles
  const editors = document.nodes(node => node.attrs['data-widget_type'] === 'text-editor.default'
    && document.hasClass(node, 'elementor-widget-text-editor'), article)
  const fields = editors.map(editor => ({ editor, lines: paragraphLines(document, editor) }))
    .filter(entry => entry.lines.some(line => /^location\s*:/i.test(line)))
  if (fields.length !== 1) return { hold: 'role-detail-or-worksite-unverified', status: page.status }
  const [{ editor, lines }] = fields
  const locationLines = lines.filter(line => /^location\s*:/i.test(line))
  const sourceLocation = locationLines.length === 1 ? normalizeWhitespace(locationLines[0].replace(/^location\s*:\s*/i, '')) : null
  const worksite = qualifyWorksite(sourceLocation)
  if (!worksite) return { hold: 'role-worksite-unverified', status: page.status }
  if (worksite.country === 'United States') return { hold: 'confirmed-foreign-worksite', status: page.status, sourceLocation, country: worksite.country }

  const jobDescription = normalizeWhitespace(document.text(editor))
  const dates = dedupe(metas.filter(meta => meta.property === 'article:published_time').map(meta => meta.content))
  if (!jobDescription || jobDescription.length < 100 || dates.length > 1
    || (dates.length && !/^\d{4}-\d{2}-\d{2}T/.test(dates[0]))) return { hold: 'role-criteria-or-date-unverified', status: page.status }
  const applyLinks = document.nodes(node => node.tag === 'a' && /\bapply\b/i.test(document.text(node))
    && /^mailto:[^?]+@vayavyalabs\.com(?:\?|$)/i.test(node.attrs.href ?? ''), article)
  const declaredApply = dedupe(applyLinks.map(node => normalizeMailtoUrl(node.attrs.href)))
  const experience = lines.find(line => /^(?:years of )?experience\s*:/i.test(line))
  const education = lines.find(line => /^(?:education requirement|qualifications?)\s*:/i.test(line))
  const requisitionId = slugify(new URL(card.sourceUrl).pathname.split('/').at(-2))
  return { job: {
    title: card.title, company: COMPANY, department: card.department, ...worksite, sourceLocation,
    jobId: `${SOURCE}-${requisitionId}`, requisitionId, sourceUrl: card.sourceUrl,
    applyUrl: declaredApply.length === 1 ? declaredApply[0] : null, employmentType: null,
    experienceRequired: experience ? normalizeExperience(experience.replace(/^[^:]+:\s*/, '')) : extractExperienceFromBody(jobDescription),
    minimumQualification: education ? normalizeWhitespace(education.replace(/^[^:]+:\s*/, '')) : null,
    preferredQualification: null, requiredSkills: dedupe(document.nodes(node => node.tag === 'li', editor).map(document.text)),
    postingDate: dates[0]?.slice(0, 10) ?? null, closingDate: null, jobDescription,
    remoteStatus: /\bWFO\b/i.test(sourceLocation) ? 'On-site' : null, sourceDetailComplete: true,
    sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  } }
}

const runCurrentPublisher = async (options, decorate, now) => {
  const reader = createFirstPartyDocumentReader({ ...options,
    fetchImpl: (url, init) => readPublicResponse(url, init, options.fetchImpl ?? fetch),
  }, { source: SOURCE, urls: [HOMEPAGE_URL, CAREERS_URL], roleURL: isExactRoleUrl })
  try {
    const opening = await readCurrentRoster(reader)
    const jobs = [], held = []
    for (const card of opening) {
      reader.allowRole(card.sourceUrl)
      let detail
      try {
        detail = readCurrentDetail(card, await reader.read(card.sourceUrl))
      } catch (error) {
        if (!error.unavailableDetail && !error.unverifiedDetail) throw error
        detail = { hold: error.unavailableDetail ? 'detail-http-unavailable' : 'detail-identity-unverified', status: error.status ?? 200 }
      }
      if (detail.job) jobs.push(decorate(detail.job))
      else held.push({ title: card.title, url: card.sourceUrl, ...detail })
    }
    const closing = await readCurrentRoster(reader)
    const identities = cards => cards.map(({ title, sourceUrl }) => `${sourceUrl} ${title}`).sort()
    if (JSON.stringify(identities(opening)) !== JSON.stringify(identities(closing))) throw fail('first-party closing vacancy roster changed')
    reader.check()
    attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: opening.length,
      observedVacancyCount: opening.length, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { openingIds: identities(opening), closingIds: identities(closing),
      held, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false } })
    return attachInventoryEvidence(jobs, { status: jobs.length ? 'discovery-only' : 'coverage-gap', surface: CAREERS_URL,
      firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: reader.stats().requests,
      verifiedAt: now(), reason: 'matched-first-party-roster-with-partial-detail-and-company-scope' })
  } finally { reader.close() }
}

export const createVayavyaLabsScraper = ({ now = () => new Date().toISOString() } = {}) => ({
  async run({ fetchText, ...options } = {}) {
    const decorate = detail => ({ ...detail, source: SOURCE, link: detail.sourceUrl, companyCareerPage: CAREERS_URL,
      companyDomain: COMPANY_DOMAIN, atsPlatform: ATS_PLATFORM, scrapedAt: now() })
    if (!fetchText || options.fetchImpl) return runCurrentPublisher(options, decorate, now)

    const homepageHtml = await fetchText(HOMEPAGE_URL)
    if (!hasOfficialHomepageSignal(homepageHtml)) {
      throw new Error('Vayavya Labs verified homepage no longer matches the trusted first-party surface')
    }

    const careersHtml = await fetchText(CAREERS_URL)
    const cards = extractJobCards(careersHtml)

    const jobs = await Promise.all(cards.map(async (card) => {
      const detailHtml = await fetchText(card.sourceUrl)
      return decorate(extractJobDetail(card, detailHtml))
    }))

    if (jobs.length === 0) {
      throw new Error('Vayavya Labs verified first-party careers surface returned no public jobs')
    }

    return jobs
  },
})

export const run = async (options = {}) => createVayavyaLabsScraper().run(options)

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
