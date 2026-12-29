import { setTimeout as delay } from 'node:timers/promises'
import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { LIVPURE_CATALOG as provider } from './catalog.js'

const { homepageUrl, jobListingsUrl, portalOrigin } = provider
const api = portalOrigin + '/api/cp/rest/altone/cp/'
const tenantUrl = api + 'urlinfo'
const rosterUrl = api + 'jobs/v1?offset=0&limit=45'
const accepts = {
  html: ['text/html,application/xhtml+xml', /text\/html|application\/xhtml\+xml/i],
  js: ['application/javascript', /(?:application|text)\/(?:x-)?(?:java|ecma)script/i],
  json: ['application/json', /application\/json\b/i],
}
const accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const text = value => String(value ?? '').replace(/\s+/g, ' ').trim()

const coverageError = message => Object.assign(new Error('Livpure ' + message), {
  failureKind: 'coverage_gap', softFailure: true, abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
})

function homepageDelegates(html) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const titles = doc.nodes(node => node.tag === 'title')
  const careers = doc.nodes(node => node.tag === 'a' && /^Careers$/i.test(doc.text(node)))
  return canonical.length === 1 && canonical[0].attrs.href === homepageUrl
    && titles.length === 1 && /^Livpure RO Water Purifier on Rent\b/i.test(text(titles[0].raw))
    && careers.length > 0 && careers.every(node => node.attrs.href === jobListingsUrl)
}

function portalProgram(html) {
  const doc = readNativeDocument(html)
  const titles = doc.nodes(node => node.tag === 'title')
  const bases = doc.nodes(node => node.tag === 'base')
  const roots = doc.nodes(node => node.tag === 'app-root' && node.attrs['data-testid'] === 'src-index-app-root-page-1')
  const modules = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'module'
    && /^\/?main-[A-Za-z\d]+\.js$/.test(node.attrs.src ?? ''))
  if (titles.length !== 1 || text(titles[0].raw) !== 'Candidate Portal' || bases.length !== 1
    || bases[0].attrs.href !== '/' || roots.length !== 1 || modules.length !== 1) return null
  return new URL(modules[0].attrs.src, portalOrigin + '/').href
}

const declaresRoster = program => program.includes('/api/cp/rest/altone/cp/')
  && /this\.http\.get\(this\.orgUrl\+[`"']urlinfo[`"']\)/.test(program)
  && /this\.makePostReq\([`"']jobs\/v1\?offset=/.test(program) && program.includes('this.offset=0,this.limit=45')

function rosterCount(payload) {
  const count = payload?.totalRecords
  const rows = payload?.response
  if (payload?.messageCode?.code !== 200 || payload.messageCode.messages !== 'success'
    || !Number.isSafeInteger(count) || count < 0 || !Array.isArray(rows) || rows.length !== Math.min(count, 45)) {
    throw coverageError('public roster response did not establish a valid configured-board count')
  }
  return count
}

export async function readCurrentLivpure({ fetchImpl = globalThis.fetch, signal: callerSignal, now }) {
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
    if (result.status !== 200 && !(url === jobListingsUrl && result.status === 404)) throw buildHttpError(response, url)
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

  if (!homepageDelegates(await read(homepageUrl, 'html'))) throw coverageError('official homepage Careers handoff changed')
  const program = portalProgram(await read(jobListingsUrl, 'html'))
  if (!program || !declaresRoster(await read(program, 'js'))) throw coverageError('linked PeopleStrong public roster program changed')
  const tenant = await read(tenantUrl, 'json')
  if (tenant?.messageCode?.code !== 200 || tenant.response?.url !== new URL(portalOrigin).hostname) {
    throw coverageError('linked PeopleStrong tenant identity changed')
  }

  const opening = rosterCount(await read(rosterUrl, 'json', { method: 'POST', body: '{}' }))
  const closing = rosterCount(await read(rosterUrl, 'json', { method: 'POST', body: '{}' }))
  const empty = opening === 0 && closing === 0
  return attachInventoryEvidence([], {
    status: empty ? 'verified-empty' : 'coverage-gap', surface: rosterUrl, firstParty: true,
    listingComplete: empty, pagesFetched: 2, reportedTotal: empty ? 0 : null, indiaFacetCount: empty ? 0 : null,
    lifecycleCleanupAllowed: false, verifiedAt: now(),
    reason: empty ? 'livpure-configured-peoplestrong-board-verified-empty'
      : 'Livpure public roster requires current role-level evidence. Company-wide vacancy totals are unknown.',
  })
}
