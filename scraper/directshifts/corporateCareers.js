import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { countryName, geography } from '../../scraper-support/native-sources/jobPostingData.js'
import { readLiteralModel } from '../../scraper-support/native-sources/literalModel.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { nativeDate } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { findExplicitNativeClosure } from '../../scraper-support/utils/sourceAvailability.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { CAREERS_PAGE_URL, extractExperienceRequired } from './script.js'

const source = 'directshifts', company = 'DirectShifts', country = 'United States'
const origin = new URL(CAREERS_PAGE_URL).origin
const rolePath = /^\/careers\/open-jobs\/[a-z0-9-]+$/
const accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const challengeTitle = /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)\b/i
const norm = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

function need(condition, message) {
  if (!condition) throw Object.assign(Error(`DirectShifts corporate careers: ${message}`), {
    abortRetries: true, softFailure: true, failureKind: 'parser_or_contract_error', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}

function below(root, predicate) {
  const result = []
  for (const child of root.children) {
    if (typeof child === 'string' || child.inert || ['form', 'iframe', 'template'].includes(child.tag)) continue
    if (predicate(child)) result.push(child)
    result.push(...below(child, predicate))
  }
  return result
}

function publisherDocument(html, url) {
  const document = readVisibleNativeDocument(html, { strict: true })
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  need(canonicals.length === 1 && canonicals[0].attrs.href === url && !document.nodes(node => node.tag === 'base').length,
    'exact public canonical unavailable')
  need(activeHead(html).titles.some(title => /\bDirectShifts\b/.test(title)), 'corporate publisher title unavailable')
  return document
}

export function readCorporateCards(html) {
  const document = publisherDocument(html, CAREERS_PAGE_URL)
  const sections = document.nodes(node => node.tag === 'section' && node.attrs.id === 'open_roles')
  need(sections.length === 1 && below(sections[0], node => node.tag === 'h2' && document.text(node) === 'We are currently hiring for').length === 1,
    'corporate hiring section unavailable')
  const cards = below(sections[0], node => document.hasClass(node, 'site-emp-card')).map(card => {
    const titles = below(card, node => node.tag === 'h3')
    const links = below(card, node => node.tag === 'a' && node.attrs.href)
    need(titles.length === 1 && norm(document.text(titles[0])) && links.length === 1, 'ambiguous corporate role card')
    const url = new URL(links[0].attrs.href, CAREERS_PAGE_URL)
    need(url.origin === origin && !url.search && !url.hash && !url.username && !url.password && rolePath.test(url.pathname), 'unverified corporate role link')
    const tags = below(card, node => document.hasClass(node, 'site-tag-text')).map(node => norm(document.text(node)))
    return { url: url.href, title: norm(document.text(titles[0])), tags }
  })
  need(cards.length > 0 && new Set(cards.map(card => card.url)).size === cards.length, 'missing or duplicate corporate roles')
  return cards
}

function postingModel(html, url) {
  const doc = readNativeDocument(html), models = []
  for (const script of doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')) {
    const { value, validJSON } = readLiteralModel(script.raw || '')
    need(validJSON, 'invalid structured job publication')
    if (value?.['@type'] === 'WebPage' && value.url === url && value.mainEntity?.['@type'] === 'JobPosting') models.push(value.mainEntity)
  }
  need(models.length === 1, 'unique structured JobPosting unavailable')
  return models[0]
}

function roleGeography(model) {
  const physical = geography(model)
  const requirements = [model.applicantLocationRequirements].flat().filter(Boolean)
  const applicants = requirements.map(location => location?.['@type'] === 'Country' ? countryName(location) : null)
  const scopes = new Set([...applicants, ...physical.countries])
  need(!scopes.has(null) && scopes.size === 1 && (!model.jobLocation || !physical.unresolved), 'role country scope unresolved')
  if (model.jobLocationType === 'TELECOMMUTE') need(applicants.length > 0, 'remote applicant country unavailable')
  else need(physical.locations.length > 0, 'role postal worksite unavailable')
  const selected = [...scopes][0]
  return { country: selected, city: physical.city, state: physical.state, location: physical.location || `Remote, ${selected}`, applicants }
}

export function readCorporateRole(html, card, now = new Date().toISOString()) {
  const document = publisherDocument(html, card.url), model = postingModel(html, card.url)
  const sections = document.nodes(node => node.tag === 'section' && document.hasClass(node, 'career-jobs-content-section'))
  need(sections.length === 1, 'role content section unavailable')
  const [section] = sections, titles = below(section, node => node.tag === 'h1')
  need(titles.length === 1 && norm(document.text(titles[0])) === card.title && norm(model.title) === card.title && model.url === card.url,
    'corporate card and role identity disagree')
  need(model.hiringOrganization?.name === company && new URL(model.hiringOrganization.url).origin === origin, 'role employer is unverified')
  const blocks = below(section, node => ['h3', 'h4', 'p'].includes(node.tag)).map(node => document.text(node)).filter(Boolean)
  const description = blocks.join('\n\n')
  need(!findExplicitNativeClosure([description]) && hasSourceDescription({ sourceDescription: description }) && norm(model.qualifications),
    'current role criteria unavailable')
  const posted = nativeDate(model.datePosted), deadline = nativeDate(model.validThrough)
  if (deadline.iso) need(deadline.exact ? Date.parse(deadline.iso) >= Date.parse(now) : deadline.iso.slice(0, 10) >= now.slice(0, 10), 'role deadline elapsed')
  const worksite = roleGeography(model)
  const visibleCountry = card.tags.find(value => /\b(?:United States|US|USA|India|Canada|United Kingdom)\s*$/i.test(value))
  if (visibleCountry) need(countryName(visibleCountry.split(/\s*-\s*/).at(-1)) === worksite.country, 'corporate card and role countries disagree')
  const qualification = norm(model.qualifications), range = /^(\d+)\s*[-–]\s*(\d+)(\+)?\s+years?\b/i.exec(qualification)
  const experience = range ? `${range[1]}-${range[2]}${range[3] ?? ''} years` : extractExperienceRequired(qualification)
  const id = new URL(card.url).pathname.split('/').at(-1)
  return { source, company, title: card.title, jobId: id, sourceJobId: id, requisitionId: null,
    companyCareerPage: CAREERS_PAGE_URL, sourceUrl: card.url, applyUrl: card.url, link: card.url,
    applicationLinkSource: 'publisher-declared-role-page', applicationSubmitted: false,
    country: worksite.country, city: worksite.city, state: worksite.state, location: worksite.location,
    employmentType: model.employmentType === 'FULL_TIME' ? 'Full-time' : norm(model.employmentType) || null,
    department: card.tags[0] ?? null, experienceRequired: experience || null,
    minimumQualification: norm(model.educationRequirements?.credentialCategory) || null,
    preferredQualification: null, requiredSkills: Array.isArray(model.skills) ? model.skills.filter(value => typeof value === 'string') : [],
    postingDate: posted.raw, closingDate: deadline.raw, jobDescription: description, sourceDescription: description,
    sourceDetailComplete: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    sourceNativePosting: model, sourceNativeUsWorkplace: worksite, scrapedAt: now }
}

export async function run({ fetchImpl = globalThis.fetch, signal, onAudit, fetchText, fetchJson, fetchPage } = {}) {
  need(fetchText === undefined && fetchJson === undefined && fetchPage === undefined, 'original HTTP metadata required')
  const receipts = [], now = new Date().toISOString()
  const read = async url => {
    const receipt = { url, method: 'GET' }
    receipts.push(receipt)
    const failure = (message, failureKind) => Object.assign(Error(`DirectShifts corporate careers: ${message}`), {
      failureKind, status: receipt.status, httpStatus: receipt.status, requestedUrl: url, responseUrl: receipt.finalUrl,
      softFailure: true, abortRetries: true, upstreamOutage: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    })
    const packet = await boundedDeclaredPublicGet(url, { signal, timeoutMs: 20000, overflowError: Error('DirectShifts response limit exceeded'),
      fetchImpl: async (input, init) => {
        const response = await fetchImpl(input, { ...init, credentials: 'omit' })
        Object.assign(receipt, { status: response.status, finalUrl: response.url, mime: response.headers.get('content-type') })
        const blocked = isHttpAccessChallenge(response) || accessStatuses.has(response.status)
        if (blocked || response.status !== 200 || response.url !== url) {
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw failure(`HTTP ${response.status} at ${url}`, blocked ? 'blocked_or_access_denied' : 'upstream_unavailable')
        }
        return response
      },
    })
    const bytes = Buffer.from(packet.bodyBase64, 'base64'), html = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    Object.assign(receipt, { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
    if (/^text\/html\b/i.test(receipt.mime ?? '') && activeHead(html).titles.some(title => challengeTitle.test(title.trim()))) {
      throw failure(`public access challenge at ${url}`, 'blocked_or_access_denied')
    }
    need(/^text\/html\b/i.test(receipt.mime ?? ''), 'public role HTML MIME unavailable')
    return html
  }
  const snapshot = async () => {
    const cards = readCorporateCards(await read(CAREERS_PAGE_URL)), roles = [], holds = []
    for (const card of cards) {
      const html = await read(card.url)
      try { roles.push(readCorporateRole(html, card, now)) } catch (error) { holds.push({ url: card.url, reason: error.message }) }
    }
    return { cards, roles, holds }
  }
  const opening = await snapshot(), closing = await snapshot()
  const byUrl = new Map(closing.roles.map(role => [role.sourceUrl, role]))
  const stable = opening.roles.filter(role => isDeepStrictEqual(role, byUrl.get(role.sourceUrl)))
  const complete = isDeepStrictEqual(opening.cards, closing.cards) && stable.length === opening.cards.length
  const jobs = stable.filter(role => role.country === country).map(role => ({ ...role, sourceListingComplete: complete }))
  const observation = { source, recordKind: 'vacancy-rows', observedRecordCount: opening.cards.length, observedVacancyCount: opening.cards.length,
    companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false }
  const audit = { ...observation, opening, closing, receipts, configuredUsRoleCount: complete ? jobs.length : null, lifecycleCleanupAllowed: false }
  attachSourceObservationEvidence(jobs, observation)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
  onAudit?.(structuredClone(audit))
  signal?.throwIfAborted()
  return attachInventoryEvidence(jobs, { surface: CAREERS_PAGE_URL, status: complete ? 'complete-inventory' : 'coverage-gap', firstParty: true, listingComplete: complete,
    lifecycleCleanupAllowed: false, pagesFetched: receipts.length, reportedTotal: complete ? opening.cards.length : null, indiaFacetCount: null,
    verifiedAt: now, reason: complete ? 'paired-corporate-careers-published-role-roster' : 'corporate-careers-role-scope-unresolved' })
}
