import { setTimeout as delay } from 'node:timers/promises'
import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { MATRIMONYCOM_CATALOG as provider } from './catalog.js'

const { companyCareerPage: careersUrl, jobListingsUrl: listingsUrl, portalOrigin } = provider
const api = portalOrigin + '/api/cp/rest/altone/cp/'
const tenantUrl = api + 'urlinfo'
const rosterUrl = api + 'jobs/v1?offset=0&limit=45'
const accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const accepts = {
  html: ['text/html,application/xhtml+xml', /text\/html|application\/xhtml\+xml/i],
  js: ['application/javascript', /(?:application|text)\/(?:x-)?(?:java|ecma)script/i],
  json: ['application/json', /application\/json\b/i],
}
const text = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const historicalPortalUrl = new URL('/', portalOrigin).href

const coverageError = message => Object.assign(new Error('Matrimony.com ' + message), {
  failureKind: 'coverage_gap', softFailure: true, abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
})

export function declaredPortal(doc) {
  const anchors = doc.nodes(node => node.tag === 'a' && /^(?:Apply Now|Begin here!?)$/i.test(doc.text(node)))
  const urls = new Set()
  for (const anchor of anchors) {
    if (!anchor.attrs.href || !URL.canParse(anchor.attrs.href, careersUrl)) return null
    urls.add(new URL(anchor.attrs.href, careersUrl).href)
  }
  if (urls.size !== 1) return null
  const [target] = urls
  return [listingsUrl, historicalPortalUrl].includes(target) ? target : null
}

function currentEmployer(html) {
  const doc = readNativeDocument(html)
  const titles = doc.nodes(node => node.tag === 'title')
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return canonical.length === 1 && canonical[0].attrs.href === careersUrl
    && titles.length === 1 && /^Careers at Matrimony\.com\b/i.test(text(titles[0].raw)) && declaredPortal(doc) === listingsUrl
}

function portalProgram(html) {
  const doc = readNativeDocument(html)
  const titles = doc.nodes(node => node.tag === 'title')
  const bases = doc.nodes(node => node.tag === 'base')
  const roots = doc.nodes(node => node.tag === 'app-root' && node.attrs['data-testid'] === 'src-index-app-root-page-1')
  const scripts = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'module'
    && /^\/?main-[A-Za-z\d]+\.js$/.test(node.attrs.src ?? ''))
  if (titles.length !== 1 || text(titles[0].raw) !== 'Candidate Portal' || bases.length !== 1
    || bases[0].attrs.href !== '/' || roots.length !== 1 || scripts.length !== 1) return null
  return new URL(scripts[0].attrs.src, portalOrigin + '/').href
}

const declaresPublicRoster = program => program.includes('/api/cp/rest/altone/cp/')
  && /this\.http\.get\(this\.orgUrl\+[`"']urlinfo[`"']\)/.test(program)
  && /this\.makePostReq\([`"']jobs\/v1\?offset=/.test(program) && program.includes('this.offset=0,this.limit=45')

function countRoster(payload) {
  const count = payload?.totalRecords
  const rows = payload?.response
  if (payload?.messageCode?.code !== 200 || payload.messageCode.messages !== 'success'
    || !Number.isSafeInteger(count) || count < 0 || !Array.isArray(rows) || rows.length !== Math.min(count, 45)) {
    throw coverageError('public roster did not establish a valid configured-board count')
  }
  return count
}

export async function readCurrentMatrimonycom({ fetchImpl = globalThis.fetch, signal: callerSignal }) {
  const deadline = AbortSignal.timeout(60000)
  const signal = callerSignal ? AbortSignal.any([callerSignal, deadline]) : deadline
  let lastRead = -Infinity
  async function read(url, kind, request = { method: 'GET' }) {
    const wait = lastRead + 1000 - performance.now()
    if (wait > 0) await delay(Math.ceil(wait), undefined, { signal })
    signal.throwIfAborted()
    lastRead = performance.now()
    const [accept, mime] = accepts[kind]
    const result = await boundedDeclaredPublicRead(url, { request, signal, timeoutMs: 16000,
      fetchImpl: (target, init) => fetchImpl(target, { ...init, credentials: 'omit', headers: {
        Accept: accept, ...(request.method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      } }),
      overflowError: coverageError('public response exceeded the byte limit'),
    })
    const response = { ...result, headers: new Headers(result.headers) }
    const payload = Buffer.from(result.bodyBase64, 'base64').toString('utf8')
    const accessChallenge = isHttpAccessChallenge(response) || (/^\s*</.test(payload)
      && /<title[^>]*>\s*(?:Just a moment|Access denied|Request unsuccessful|Attention required)|\bcf-chl-opt\b/i.test(payload))
    if (accessChallenge || accessStatuses.has(result.status)) throw Object.assign(buildHttpError(response, url), {
      accessChallenge, abortRetries: true, softFailure: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    })
    if (result.status !== 200 && !(url === listingsUrl && result.status === 404)) throw buildHttpError(response, url)
    if (result.url !== url || !mime.test(result.headers['content-type'] ?? '')) {
      throw coverageError('public response returned an unexpected URL or content type')
    }
    if (kind !== 'json') return payload
    let parsed
    try { parsed = JSON.parse(payload) } catch { throw coverageError('public native response was invalid JSON') }
    if (accessStatuses.has(parsed?.messageCode?.code)) throw Object.assign(
      buildHttpError({ ...response, status: parsed.messageCode.code }, url), {
        abortRetries: true, softFailure: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied', lifecycleCleanupAllowed: false,
      },
    )
    return parsed
  }

  if (!currentEmployer(await read(careersUrl, 'html'))) throw coverageError('official careers listing handoff changed')
  const program = portalProgram(await read(listingsUrl, 'html'))
  if (!program || !declaresPublicRoster(await read(program, 'js'))) throw coverageError('linked PeopleStrong public roster program changed')
  const tenant = await read(tenantUrl, 'json')
  if (tenant?.messageCode?.code !== 200 || tenant.response?.url !== new URL(portalOrigin).hostname) {
    throw coverageError('linked PeopleStrong tenant identity changed')
  }
  const opening = countRoster(await read(rosterUrl, 'json', { method: 'POST', body: '{}' }))
  const closing = countRoster(await read(rosterUrl, 'json', { method: 'POST', body: '{}' }))
  const empty = opening === 0 && closing === 0
  return attachInventoryEvidence([], {
    status: empty ? 'verified-empty' : 'coverage-gap', surface: rosterUrl, firstParty: true,
    listingComplete: empty, pagesFetched: 2, reportedTotal: empty ? 0 : null, indiaFacetCount: empty ? 0 : null,
    lifecycleCleanupAllowed: false, verifiedAt: new Date().toISOString(),
    reason: empty ? 'matrimonycom-configured-peoplestrong-board-verified-empty'
      : 'Matrimony.com public roster requires current role-level evidence. Company-wide vacancy totals are unknown.',
  })
}
