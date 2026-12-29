import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { parseExpressionAt } from 'acorn'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const SOURCE = 'simplyfi'
export const COMPANY = 'SimplyFI Softech Pvt. Ltd.'
export const HOMEPAGE_URL = 'https://www.simplyfi.tech/'
export const CAREERS_URL = 'https://www.simplyfi.tech/careers'
export const CAREERS_MODULE_URL = 'https://www.simplyfi.tech/assets/index-OG9UEISP.js'

const HOMEPAGE_TITLE = 'SimplyFI · AI agents for trade, banking and lending operations'
const CAREERS_TITLE = 'Careers · Build the agentic layer for finance · SimplyFI'
const CAREERS_MODULE_SHA256 = 'b412e9e36c7ed2d46afb68ef5b4a84f0a3fa538412ee950461be66dad9bf03f5'
const ROLE_FIELDS = ['id', 'title', 'team', 'location', 'type', 'experience', 'overview', 'responsibilities', 'requirements']
const INDIA_CITIES = new Set(['Bengaluru', 'Mumbai'])

const normalize = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const check = (condition, message) => nativeContract(condition, 'SimplyFI: ' + message)
const absolute = (value, base) => typeof value === 'string' && URL.canParse(value, base) ? new URL(value, base) : null

const hasIdentity = (document, html, url, title) => {
  const titles = activeHead(html).titles
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return titles.length === 1 && titles[0] === title && canonical.length === 1 && canonical[0].attrs.href === url
    && !document.nodes(node => node.tag === 'base').length
}

const hasReviewedModule = (document, base) => document.nodes(node => node.tag === 'script'
  && node.attrs.type === 'module' && absolute(node.attrs.src, base)?.href === CAREERS_MODULE_URL).length === 1
  && document.nodes(node => node.attrs.id === 'root').length === 1

export const hasOfficialHomepageSignal = html => {
  const document = readNativeDocument(html)
  return hasIdentity(document, html, HOMEPAGE_URL, HOMEPAGE_TITLE)
    && hasReviewedModule(document, HOMEPAGE_URL)
    && document.nodes(node => node.tag === 'a' && document.text(node) === 'Careers'
      && absolute(node.attrs.href, HOMEPAGE_URL)?.href === CAREERS_URL).length > 0
}

const readCardText = (document, card, className) => {
  const values = document.nodes(node => document.hasClass(node, className), card)
  return values.length === 1 ? normalize(document.text(values[0])) : ''
}

const readCareersList = html => {
  const document = readNativeDocument(html)
  check(hasIdentity(document, html, CAREERS_URL, CAREERS_TITLE) && hasReviewedModule(document, CAREERS_URL),
    'official Careers page or its current role module declaration changed')

  const lists = document.nodes(node => document.hasClass(node, 'roles-list'))
  const counts = document.nodes(node => document.hasClass(node, 'roles-count-bar'))
  check(lists.length === 1 && counts.length === 1, 'public role-list section changed')
  const count = /^(\d+) roles? across \d+ teams?$/i.exec(document.text(counts[0]))?.[1]
  const anchors = document.nodes(node => node.tag === 'a' && document.hasClass(node, 'role-item-link'), lists[0])
  check(anchors.length > 0 && anchors.length === Number(count), 'public role cards do not match their displayed count')

  const roles = anchors.map(card => {
    const url = absolute(card.attrs.href, CAREERS_URL)
    const id = url?.searchParams.get('r')
    check(id && /^r[1-9]\d{0,3}$/.test(id) && url.href === CAREERS_URL + '/role?r=' + id,
      'public role card declares an unsupported detail destination')
    const title = readCardText(document, card, 'role-title')
    const team = readCardText(document, card, 'team-badge')
    const type = readCardText(document, card, 'type-badge')
    const overview = readCardText(document, card, 'role-desc')
    const [location, experience, ...extra] = document.nodes(node => document.hasClass(node, 'role-meta-item'), card)
      .map(node => normalize(document.text(node)))
    check(title && team && type && overview && location && experience && extra.length === 0
      && card.attrs['aria-label'] === 'View role: ' + title, 'public role card identity or criteria summary changed')
    return { id, url: url.href, title, team, type, overview, location, experience }
  })

  check(new Set(roles.map(role => role.id)).size === roles.length, 'public role cards contain duplicate identities')
  return roles
}

const literalRoleValue = node => {
  if (node.type === 'Literal' && typeof node.value === 'string') return normalize(node.value)
  check(node.type === 'ArrayExpression' && node.elements.length > 0
    && node.elements.every(item => item?.type === 'Literal' && typeof item.value === 'string' && normalize(item.value)),
  'current role model contains unsupported criteria')
  return node.elements.map(item => normalize(item.value))
}

const readRoleModels = program => {
  check(createHash('sha256').update(program).digest('hex') === CAREERS_MODULE_SHA256,
    'reviewed public role module changed')
  // The reviewed module binds this literal to its Careers list and r-keyed role renderer.
  const start = program.indexOf(',OS=[{id:"r1",title:') + 4
  const end = program.indexOf(',DS={note:BS,items:OS}', start)
  check(start >= 4 && end > start, 'current module role collection is missing')
  const literal = program.slice(start, end)
  const expression = parseExpressionAt(literal, 0, { ecmaVersion: 'latest' })
  check(expression.type === 'ArrayExpression' && expression.end === literal.length, 'current roles are not a static array')

  return expression.elements.map(item => {
    check(item?.type === 'ObjectExpression' && item.properties.length === ROLE_FIELDS.length, 'role model fields changed')
    const model = Object.create(null)
    for (const property of item.properties) {
      const name = property.key?.name
      check(property.type === 'Property' && property.kind === 'init' && !property.computed && !property.shorthand
        && ROLE_FIELDS.includes(name) && !Object.hasOwn(model, name), 'role model identity is not a static property')
      model[name] = literalRoleValue(property.value)
    }
    check(ROLE_FIELDS.filter(field => field !== 'responsibilities' && field !== 'requirements')
      .every(field => typeof model[field] === 'string' && model[field])
      && Array.isArray(model.responsibilities) && Array.isArray(model.requirements), 'role model is missing its original criteria')
    return model
  })
}

const defaultFetchPage = (url, { fetchImpl, signal }) => boundedDeclaredPublicGet(url, {
  signal,
  overflowError: new Error('SimplyFI public response exceeds the document byte limit'),
  fetchImpl: (request, init) => fetchImpl(request, { ...init, credentials: 'omit', cache: 'no-store' }),
})

const readPublicPage = async (url, { fetchPage, fetchImpl, signal }, { missingDetail = false, javascript = false } = {}) => {
  signal?.throwIfAborted()
  const page = await fetchPage(url, { fetchImpl, signal })
  const headers = new Headers(page.headers)
  const response = { status: page.status, url: page.url, headers, body: null }
  if (!(missingDetail && page.status === 404 && page.url === url && !isHttpAccessChallenge(response))) {
    await requireNativeHttpResponse(response, url, { signal, context: 'SimplyFI public document unavailable' })
  }
  const contentType = headers.get('content-type')
  const expectedMime = javascript ? /^(?:application|text)\/(?:x-)?javascript(?:;|$)/i : /^text\/html(?:;|$)/i
  check(!contentType || expectedMime.test(contentType), 'public document returned an unexpected MIME type')
  const text = typeof page.bodyBase64 === 'string'
    ? new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(page.bodyBase64, 'base64'))
    : page.html
  check(typeof text === 'string', 'public document body is unavailable')
  if (!javascript && (/<title[^>]*>\s*(?:Just a moment|Attention Required|Access Denied|Robot Check|Verify you are human)/i.test(text)
    || /\/cdn-cgi\/challenge-platform|id=["']challenge-form["']/i.test(text))) {
    throw Object.assign(new Error('SimplyFI public document returned an access challenge'), {
      softFailure: true, upstreamOutage: true, abortRetries: true, accessChallenge: true,
      failureKind: 'blocked_or_access_denied', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    })
  }
  return { status: page.status, text }
}

export const createSimplyFiScraper = ({ now = () => new Date().toISOString() } = {}) => ({
  async run({ fetchPage = defaultFetchPage, fetchImpl = globalThis.fetch, signal, now: overrideNow } = {}) {
    const options = { fetchPage, fetchImpl, signal }
    const home = await readPublicPage(HOMEPAGE_URL, options)
    check(hasOfficialHomepageSignal(home.text), 'official homepage no longer declares the verified Careers handoff')

    const careers = await readPublicPage(CAREERS_URL, options)
    const cards = readCareersList(careers.text)
    const modulePage = await readPublicPage(CAREERS_MODULE_URL, options, { javascript: true })
    const models = readRoleModels(modulePage.text)
    const byId = new Map(models.map(model => [model.id, model]))
    check(byId.size === models.length && byId.size === cards.length, 'public module and listing role totals disagree')
    for (const card of cards) {
      const model = byId.get(card.id)
      check(model && ['title', 'team', 'location', 'type', 'experience', 'overview'].every(field => model[field] === card[field]),
        'published role card disagrees with its original criteria model')
    }

    const observations = []
    const jobs = []
    const scrapedAt = (overrideNow || now)()
    for (const card of cards) {
      const detail = await readPublicPage(card.url, options, { missingDetail: true })
      const document = readNativeDocument(detail.text)
      const fallback = detail.text === home.text
      const direct = detail.status === 200
        && document.nodes(node => node.tag === 'h1' && document.text(node) === card.title).length === 1
      const detailVerified = (fallback || direct) && hasReviewedModule(document, card.url)
      const country = INDIA_CITIES.has(card.location) ? 'India' : null
      observations.push({ ...card, country, detailStatus: detail.status, clientRoleVerified: detailVerified,
        ...(detailVerified ? {} : { holdReason: 'unverified-role-detail' }) })
      if (!detailVerified || !country) continue

      const { requirements, responsibilities } = byId.get(card.id)
      jobs.push({
        source: SOURCE, company: COMPANY, companyCareerPage: CAREERS_URL, companyDomain: 'simplyfi.tech',
        atsPlatform: 'official-company-careers', jobId: card.id, requisitionId: card.id, title: card.title,
        department: card.team, employmentType: card.type, experienceRequired: card.experience,
        country, city: card.location, location: card.location + ', India',
        sourceUrl: card.url, applyUrl: card.url, link: card.url,
        jobDescription: [card.overview, 'Responsibilities', ...responsibilities, 'Requirements', ...requirements].join('\n'),
        requiredSkills: requirements, postingDate: null, closingDate: null, scrapedAt,
      })
    }

    const closing = await readPublicPage(CAREERS_URL, options)
    check(isDeepStrictEqual(cards, readCareersList(closing.text)), 'public role listing changed during the read')
    attachSourceObservationEvidence(jobs, {
      source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: cards.length,
      observedVacancyCount: cards.length, sourceScopeComplete: false,
    })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', {
      configurable: true,
      value: { ...jobs.nativeCollectionEvidence, observations, lifecycleCleanupAllowed: false },
    })
    return attachInventoryEvidence(jobs, {
      status: 'coverage-gap', surface: CAREERS_URL, firstParty: true, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: 4 + cards.length, verifiedAt: scrapedAt,
      reason: 'configured-simplyfi-careers-publication-company-inventory-unproven',
    })
  },
})

export const run = async (options = {}) => createSimplyFiScraper().run(options)
