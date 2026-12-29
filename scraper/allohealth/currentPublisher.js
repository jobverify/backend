import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const ALLO_EMPLOYER_PROFILE = 'https://www.linkedin.com/company/allo-healthcare/'
const PROFILE_CANONICALS = new Set([ALLO_EMPLOYER_PROFILE, 'https://in.linkedin.com/company/allo-healthcare'])
const ORGANIZATION_ID = '78381649'
const ACCESS_STATUSES = new Set([401,402,403,406,407,429,451,999])
const CORPORATE_TITLES = { home: 'Allo Health - Sexual Health, Therapy & STI Care in India', about: 'About Allo Health | Leading Sexual Health Care' }

function need(condition, reason) {
  if (!condition) throw Error(`Allo Health public publisher: ${reason}`)
}

function canonical(page) {
  const candidates = page.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return candidates.length === 1 && URL.canParse(candidates[0].attrs.href) ? new URL(candidates[0].attrs.href).href : null
}

function anchors(page, url) {
  return page.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, url)).flatMap(node => {
    const target = new URL(node.attrs.href, url)
    if (target.protocol !== 'https:' || target.username || target.password || target.port || target.hash) return []
    return [{ target, label: page.text(node), tracking: node.attrs['data-tracking-control-name'] }]
  })
}

function employerDeclarations(links) {
  return [...new Set(links.filter(({ target, label }) => {
    const domain = target.hostname
    if (['www.linkedin.com','in.linkedin.com'].includes(domain)) {
      return /^\/jobs\/view\/[^/]+-\d+$/.test(target.pathname)
        || target.pathname.startsWith('/jobs/') && target.searchParams.getAll('f_C').includes(ORGANIZATION_ID)
        || /^\/company\/allo-healthcare\/jobs\/?$/.test(target.pathname)
    }
    return ['www.allohealth.com','allohealth.com'].includes(domain) && /^\/(?:careers?|jobs|recruitment|open-positions)(?:\/|$)/i.test(target.pathname)
      || /(?:^|\.)(?:greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|smartrecruiters\.com)$/.test(domain)
        && /\b(?:career|careers|jobs|positions|openings)\b/i.test(label)
  }).map(({ target }) => target.origin + target.pathname))]
}

export function inspectAlloCorporate(html, routes, type) {
  const url = routes[type]
  const page = readNativeDocument(html)
  const { titles } = activeHead(html)
  need(titles.length === 1 && titles[0] === CORPORATE_TITLES[type] && canonical(page) === url, 'exact company title or canonical changed')
  const declared = anchors(page, url)
  const team = declared.filter(row => row.target.href === routes.teamForm && row.label === 'Join Our Team')
  const employer = declared.filter(row => row.target.href === ALLO_EMPLOYER_PROFILE)
  need(team.length === 1 && employer.length === 1, 'active team or employer declaration changed')
  if (type === 'home') {
    const organizations = page.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json').flatMap(node => {
      const value = JSON.parse(node.raw)
      return value['@graph'] ?? value
    }).filter(row => row?.['@type'] === 'MedicalOrganization' && row.name === 'Allo Health'
      && URL.canParse(row.url) && new URL(row.url).href === routes.home)
    need(organizations.length === 1 && declared.some(row => row.target.href === routes.about && row.label === 'About us'),
      'company identity or authored About link changed')
  } else need(page.nodes(node => node.tag === 'h1' && page.text(node) === 'About Allo Health').length === 1,
    'corporate About page heading changed')
  return { teamIntake: team[0].target.href, employer: employer[0].target.href, vacancyLinks: employerDeclarations(declared) }
}

export function inspectAlloEmployer(html, routes) {
  const page = readNativeDocument(html)
  need(PROFILE_CANONICALS.has(canonical(page)) && page.nodes(node => node.tag === 'h1' && page.text(node) === 'Allo Health').length === 1
    && page.nodes(node => node.attrs['data-semaphore-content-urn'] === `urn:li:organization:${ORGANIZATION_ID}`).length === 1,
  'exact employer identity changed')
  const declared = anchors(page, ALLO_EMPLOYER_PROFILE)
  const corporate = declared.filter(row => row.tracking === 'about_website').flatMap(({ target }) => {
    const website = target.origin === 'https://www.linkedin.com' && target.pathname === '/redir/redirect'
      && target.searchParams.getAll('url').length === 1 ? target.searchParams.get('url') : target.href
    if (!website || !URL.canParse(website)) return []
    const value = new URL(website)
    if (!['http:', 'https:'].includes(value.protocol) || value.username || value.password || value.port || value.hash || value.search) return []
    value.protocol = 'https:'
    return value.href === routes.home ? [website] : []
  })
  need(corporate.length > 0, 'reciprocal employer website missing')
  return { organizationId: ORGANIZATION_ID, reciprocalWebsite: corporate[0], vacancyLinks: employerDeclarations(declared) }
}

export async function runCurrentAlloHealth(routes, { fetchImpl = globalThis.fetch, signal, now = () => new Date(), onAudit } = {}) {
  signal?.throwIfAborted()
  const limit = AbortSignal.timeout(55000)
  const combined = signal ? AbortSignal.any([signal, limit]) : limit
  const responses = [], observations = []
  let firstParty = false
  const inventory = reason => normalizeInventoryEvidence({ status: 'coverage-gap', surface: routes.home, firstParty, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: responses.filter(row => row.bodyComplete).length, reportedTotal: null, indiaFacetCount: null,
    verifiedAt: typeof now === 'function' ? now() : now, reason })
  const gap = (message, details = {}) => Object.assign(Error(`Allo Health public publisher: ${message}`), { softFailure: true,
    abortRetries: true, failureKind: 'coverage_gap', lifecycleCleanupAllowed: false, sourceScopeComplete: false,
    inventoryEvidence: inventory(message), sourceAudit: { responses, observations, companyIndiaTotal: null, companyGlobalTotal: null }, ...details })
  const read = async url => {
    const receipt = { url, bodyComplete: false }
    responses.push(receipt)
    const stop = (response, challenge) => {
      const original = buildHttpError(response, url)
      Object.assign(receipt, { terminal: true, accessChallenge: challenge, retryAfter: response.headers.get('retry-after') })
      return gap(`HTTP ${response.status} held the exact public recruitment read`, { status: response.status, httpStatus: response.status,
        requestUrl: url, accessChallenge: challenge, cause: original, upstreamOutage: true, failureKind: 'blocked_or_access_denied' })
    }
    const packet = await boundedDeclaredPublicGet(url, { signal: combined, timeoutMs: 16000,
      overflowError: gap('public response exceeded its byte limit'), fetchImpl: async (requested, init) => {
        const response = await fetchImpl(requested, { ...init, credentials: 'omit', headers: { ...init.headers, Accept: 'text/html' } })
        const location = response.headers.get('location')
        const accountRedirect = location && URL.canParse(location, url)
          && /^\/(?:login|sign-in|authwall|checkpoint|uas\/login)(?:\/|$)/i.test(new URL(location, url).pathname)
        const challenge = isHttpAccessChallenge(response)
        Object.assign(receipt, { status: response.status, finalUrl: response.url, location })
        if (challenge || ACCESS_STATUSES.has(response.status) || accountRedirect) {
          void disposeResponseBody(response, { bestEffort: true }).catch(() => {})
          throw stop(response, challenge)
        }
        if (response.status !== 200 || response.url !== url) {
          void disposeResponseBody(response, { bestEffort: true }).catch(() => {})
          throw gap(`public HTTP ${response.status} or final identity changed`, { status: response.status, requestUrl: url })
        }
        return response
      },
    })
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    const html = new TextDecoder('utf8', { fatal: true }).decode(bytes)
    if (activeHead(html).titles.some(title => /^(?:just a moment|request blocked|access denied|attention required|linkedin login|sign in)/i.test(title))
        || /\b(?:_cf_chl_opt|challenge-running|challenge-form)\b/i.test(html.slice(0, 18000))) {
      throw stop({ status: packet.status, url: packet.url, headers: new Headers(packet.headers) }, true)
    }
    need(/^text\/html\b/i.test(packet.headers['content-type'] ?? ''), 'public source media type changed')
    Object.assign(receipt, { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), bodyComplete: true })
    return html
  }

  try {
    const home = inspectAlloCorporate(await read(routes.home), routes, 'home')
    firstParty = true
    const about = inspectAlloCorporate(await read(routes.about), routes, 'about')
    const profile = inspectAlloEmployer(await read(home.employer), routes)
    const vacancyLinks = [...new Set([...home.vacancyLinks, ...about.vacancyLinks, ...profile.vacancyLinks])]
    observations.push({ kind: 'generic-team-intake', url: home.teamIntake }, { kind: 'reciprocal-employer-profile', url: home.employer,
      organizationId: profile.organizationId, reciprocalWebsite: profile.reciprocalWebsite, declaredVacancyLinks: vacancyLinks })
    const jobs = attachInventoryEvidence([], inventory(vacancyLinks.length
      ? 'The exact publisher declares recruiting links whose vacancy inventory is unavailable to this reader.'
      : 'The verified company and reciprocal employer profile have no current employer-specific vacancy declaration. India and wider totals remain unknown.'))
    attachSourceObservationEvidence(jobs, { source: 'allohealth', recordKind: 'hiring-signals', observedRecordCount: observations.length,
      observedVacancyCount: 0, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null })
    const audit = { responses, observations, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false }
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    if (typeof onAudit === 'function') await onAudit(audit)
    return jobs
  } catch (error) {
    signal?.throwIfAborted()
    if (error?.inventoryEvidence) throw error
    throw gap(error.message, { cause: error })
  }
}
