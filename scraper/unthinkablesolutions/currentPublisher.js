import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { CANONICAL_CITIES } from '../../scraper-support/utils/cities.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { UNTHINKABLE_SOLUTIONS_CATALOG as provider } from './catalog.js'

export const HOMEPAGE_URL = provider.homepageUrl
export const CURRENT_CAREERS_URL = provider.companyCareerPage
export const JOBS_URL = new URL('/api/jobs', HOMEPAGE_URL).href

const ACCESS_STATUSES = new Set([401, 402, 403, 406, 407, 429, 451])
const JOB_ID = /^[a-f\d]{24}$/i
const SECTION_KEYS = new Set(['role', 'do', 'fit', 'why'])
const BLOCK_TYPES = new Set(['p', 'li', 'h'])
const EMPLOYER_NAMES = new Set(['unthinkable', 'unthinkable solutions', 'unthinkable solutions llp'])
const text = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

const resolve = (value, base) => {
  if (typeof value !== 'string' || !value.trim()) return null
  try { return new URL(value, base).href } catch { return null }
}

const hasCanonical = (document, url) => {
  const heads = document.nodes(node => node.tag === 'head')
  if (heads.length !== 1 || document.nodes(node => node.tag === 'base' && node.attrs.href, heads[0]).length) return false
  const links = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical', heads[0])
  return links.length === 1 && resolve(links[0].attrs.href, url) === url
}

const hasNavigation = (document, from, to, label) => document.nodes(node => node.tag === 'a' && node.attrs.href)
  .some(node => document.text(node) === label && resolve(node.attrs.href, from) === to)

const hasEmployerIdentity = html => {
  const document = readNativeDocument(html)
  const entities = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .flatMap(node => {
      try {
        const value = JSON.parse(node.raw)
        return Array.isArray(value?.['@graph']) ? value['@graph'] : Array.isArray(value) ? value : [value]
      } catch {
        return []
      }
    }).filter(entity => entity?.['@type'] === 'Organization')
  return hasCanonical(document, HOMEPAGE_URL) && entities.length === 1
    && entities[0].name === provider.companyName && resolve(entities[0].url, HOMEPAGE_URL) === HOMEPAGE_URL
    && hasNavigation(document, HOMEPAGE_URL, CURRENT_CAREERS_URL, 'Careers')
}

const publishedProgram = html => {
  const document = readNativeDocument(html)
  const body = document.nodes(node => node.tag === 'body' && node.attrs['data-page'] === 'careers')
  const titles = document.nodes(node => node.tag === 'title')
  const markup = html.replace(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
  // The publisher renders an empty hidden list and opens it after receiving vacancies.
  const mounts = [...markup.matchAll(/<ul\b[^>]*\sdata-jobs(?:\s|=|>)/gi)]
  if (!hasCanonical(document, CURRENT_CAREERS_URL) || body.length !== 1 || mounts.length !== 1
    || titles.length !== 1 || titles[0].raw?.trim() !== 'Careers at Unthinkable | Unthinkable'
    || !hasNavigation(document, CURRENT_CAREERS_URL, HOMEPAGE_URL, 'Home')) return null
  const programs = document.nodes(node => node.tag === 'script' && node.attrs.src)
    .map(node => resolve(node.attrs.src, CURRENT_CAREERS_URL))
    .filter(url => /^https:\/\/www\.unthinkable\.co\/assets\/site\.js\?v=[a-z\d]+$/i.test(url ?? ''))
  return programs.length === 1 ? programs[0] : null
}

const declaresLocomoReads = javascript => javascript.includes('document.querySelector("[data-jobs]")')
  && javascript.includes('if (jobsList) fetch("/api/jobs")')
  && javascript.includes('a.href = `/careers/${encodeURIComponent(j.id)}`')
  && javascript.includes('fetch(`/api/jobs?id=${encodeURIComponent(id)}`)')
  && /hiringOrganization:\s*\{\s*"@type":\s*"Organization",\s*name:\s*"Unthinkable Solutions",\s*sameAs:\s*location\.origin\s*\}/.test(javascript)

const normalizeIndiaLocation = value => {
  const location = text(value)
  const alias = location.toLowerCase()
  if (Object.hasOwn(CANONICAL_CITIES, alias) && !/^(?:remote|none)$/i.test(CANONICAL_CITIES[alias])) {
    const city = CANONICAL_CITIES[alias]
    return { city, location: city + ', India' }
  }
  if (/(?:^|,)\s*India$/i.test(location)) {
    const city = /^India$/i.test(location) ? null : location.split(',')[0].trim()
    return { city, location }
  }
  return null
}

const datePosted = value => {
  if (!/^\d{4}-\d\d-\d\d$/.test(value ?? '')) return null
  const date = new Date(value + 'T00:00:00Z')
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value
}

const descriptionFrom = sections => {
  if (!Array.isArray(sections) || !sections.length) return null
  const descriptions = []
  for (const section of sections) {
    if (!SECTION_KEYS.has(section?.key) || !Array.isArray(section.blocks) || !section.blocks.length) return null
    const lines = []
    for (const block of section.blocks) {
      if (!BLOCK_TYPES.has(block?.t) || !Array.isArray(block.parts) || !block.parts.length
        || !block.parts.every(part => Array.isArray(part) && typeof part[0] === 'string'
          && (part.length === 1 || part.length === 2 && [0, 1, false, true].includes(part[1])))) {
        return null
      }
      const line = text(block.parts.map(part => part[0]).join(''))
      if (line) lines.push(block.t === 'li' ? '• ' + line : line)
    }
    if (lines.length) descriptions.push(lines.join('\n'))
  }
  const description = descriptions.join('\n\n')
  return description.length >= 100 ? description : null
}

const employerAgrees = (role, description) => {
  const employers = [role.hiringOrganization, role.company, role.companyName, role.employer].filter(value => value != null)
  return employers.every(value => EMPLOYER_NAMES.has(text(typeof value === 'object' ? value.name : value).toLowerCase()))
    && !/\bDaffodil Software(?: (?:Private Limited|Pvt\.? Ltd\.?))?\s+is\s+(?:hiring|looking for|seeking|recruiting)\b/i.test(description)
}

const readRole = (role, card, now) => {
  if (!role || role.id !== card.id || text(role.title) !== text(card.title)
    || text(role.department) !== text(card.department) || text(role.location) !== text(card.location)) return null
  const geography = normalizeIndiaLocation(role.location)
  const description = descriptionFrom(role.sections)
  if (!geography || !description || !employerAgrees(role, description)) return null
  const sourceUrl = new URL('/careers/' + encodeURIComponent(role.id), HOMEPAGE_URL).href
  const experience = text(role.experience)
  return {
    title: text(role.title), company: provider.companyName, country: 'India', ...geography,
    department: text(role.department) || null, source: provider.source, jobId: role.id, requisitionId: null,
    experienceRequired: experience ? experience + ' years' : null, requiredSkills: [],
    postingDate: datePosted(role.posted), closingDate: null,
    sourceUrl, applyUrl: sourceUrl, link: sourceUrl, jobDescription: description, sourceDescription: description,
    sourceDetailComplete: true, sourceDetailUrl: JOBS_URL + '?id=' + encodeURIComponent(role.id),
    sourceDetailVerifiedAt: now(), sourceScopeComplete: false, lifecycleCleanupAllowed: false, scrapedAt: now(),
  }
}

const readResponse = async (url, fetchImpl, signal, accept) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal, timeoutMs: 15000, overflowError: Error('Unthinkable Solutions public response exceeded the read limit'),
    fetchImpl: (target, options) => fetchImpl(target, { ...options, credentials: 'omit', headers: { Accept: accept } }),
  })
  const html = Buffer.from(response.bodyBase64, 'base64').toString('utf8')
  const accessChallenge = response.headers['cf-mitigated'] === 'challenge' || response.headers['x-amzn-waf-action'] === 'challenge'
    || /<title[^>]*>\s*(?:Just a moment|Access denied|Request unsuccessful|Attention required)|\bcf-chl-opt\b/i.test(html)
  const locked = accessChallenge || ACCESS_STATUSES.has(response.status)
  if (response.url !== url || response.status !== 200 || locked) {
    throw Object.assign(new Error('Unthinkable Solutions public read stopped at HTTP ' + response.status), {
      status: response.status, accessChallenge, retryAfter: response.headers['retry-after'] ?? null,
      ...(locked ? { abortRetries: true, softFailure: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied' } : {}),
    })
  }
  return { html, type: response.headers['content-type'] ?? '' }
}

export async function runCurrentPublisher({ fetchImpl = fetch, signal, now = () => new Date().toISOString() } = {}) {
  const read = async (url, accept, mime) => {
    const response = await readResponse(url, fetchImpl, signal, accept)
    if (!mime.test(response.type)) throw new Error('Unthinkable Solutions public response has an unexpected media type')
    return response.html
  }
  const acceptHtml = 'text/html,application/xhtml+xml'
  const htmlType = /^text\/html\b/i
  const jsonType = /^application\/json\b/i
  const homepage = await read(HOMEPAGE_URL, acceptHtml, htmlType)
  if (!hasEmployerIdentity(homepage)) throw new Error('Unthinkable Solutions official employer identity could not be verified')
  const program = publishedProgram(await read(CURRENT_CAREERS_URL, acceptHtml, htmlType))
  if (!program) throw new Error('Unthinkable Solutions current careers and vacancy program could not be verified')
  const javascript = await read(program, 'application/javascript,text/javascript', /(?:java|ecma)script\b/i)
  if (!declaresLocomoReads(javascript)) throw new Error('Unthinkable Solutions public Locomo vacancy contract changed')
  const listing = JSON.parse(await read(JOBS_URL, 'application/json', jsonType))
  const cards = listing?.jobs
  if (!Array.isArray(cards) || cards.some(card => typeof card?.id !== 'string' || !JOB_ID.test(card.id) || !text(card.title))
    || new Set(cards.map(card => card.id.toLowerCase())).size !== cards.length) {
    throw new Error('Unthinkable Solutions public Locomo listing is malformed or ambiguous')
  }
  const jobs = []
  let detailIssue = null
  for (const card of cards) {
    try {
      const detailUrl = JOBS_URL + '?id=' + encodeURIComponent(card.id)
      const response = JSON.parse(await read(detailUrl, 'application/json', jsonType))
      const job = readRole(response?.job, card, now)
      if (job) jobs.push(job)
    } catch (error) {
      signal?.throwIfAborted()
      detailIssue = error.message
      break
    }
  }
  return attachInventoryEvidence(jobs, {
    status: 'coverage-gap', surface: CURRENT_CAREERS_URL, firstParty: true, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: 1, reportedTotal: null, indiaFacetCount: null, verifiedAt: now(),
    reason: [cards.length + ' openings observed in the first-party Locomo feed.',
      cards.length - jobs.length + ' openings held for incomplete native criteria or scope.',
      'Company-wide and India vacancy totals are unverified.', detailIssue].filter(Boolean).join(' '),
  })
}
