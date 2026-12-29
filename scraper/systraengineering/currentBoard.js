import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const searchFields = ['search', 'domain', 'experience', 'country', 'contract', 'page']
const filterKeys = ['systra_job_country', 'systra_job_domain', 'systra_job_contract', 'systra_job_experience']
const mime = { html: /^text\/html\b/i, script: /^(?:text|application)\/(?:java|ecma)script\b/i, json: /^application\/json\b/i }
const accept = { html: 'text/html,application/xhtml+xml', script: 'application/javascript,text/javascript', json: 'application/json,text/javascript,*/*;q=0.01' }
const coverageGap = message => Object.assign(new Error('Systra Engineering ' + message), {
  failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
})

export function createSystraPublicRead({ fetchImpl, signal }) {
  return async (url, kind, submission) => {
    const headers = { Accept: accept[kind], ...(submission ? {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-WP-Nonce': submission.nonce,
    } : {}) }
    const request = submission ? { method: 'POST', body: submission.body } : { method: 'GET' }
    const packet = await boundedDeclaredPublicRead(url, { request, signal, timeoutMs: 15000,
      overflowError: coverageGap('public response exceeded the body limit'),
      fetchImpl: (target, options) => fetchImpl(target, { ...options, headers, credentials: 'omit' }),
    })
    const response = { ...packet, headers: new Headers(packet.headers) }
    const content = Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
    const challenge = isHttpAccessChallenge(response)
      || /<title[^>]*>\s*(?:Just a moment|Access denied|Forbidden|Attention required|Request unsuccessful)|\bcf-chl-opt\b/i.test(content)
    if (challenge || accessStatuses.has(packet.status)) {
      throw Object.assign(buildHttpError(response, url), {
        accessChallenge: challenge, failureKind: 'blocked_or_access_denied', softFailure: true,
        upstreamOutage: true, abortRetries: true, lifecycleCleanupAllowed: false,
      })
    }
    if (packet.status !== 200 || packet.url !== url || !mime[kind].test(packet.headers['content-type'] ?? '')) {
      throw coverageGap('public response changed status, URL or content type')
    }
    if (kind !== 'json') return content
    try { return JSON.parse(content) } catch { throw coverageGap('public jobs search returned invalid JSON') }
  }
}

export function readSystraPlaceholderBoard(html, { url, endpoint }) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const title = activeHead(html).titles
  if (title.length !== 1 || title[0] !== 'Join Us - SYSTRA' || canonical.length !== 1 || canonical[0].attrs.href !== url
    || !doc.nodes(node => node.tag === 'h1').some(node => doc.text(node) === 'Join Us')) return null
  const forms = doc.nodes(node => node.tag === 'form' && node.attrs.id === 'jobs-filter')
  if (forms.length !== 1 || forms[0].attrs.action !== endpoint) return null
  const named = doc.nodes(node => ['input', 'select', 'textarea', 'button'].includes(node.tag) && node.attrs.name, forms[0])
  if (named.length !== searchFields.length || named.some((node, index) => node.attrs.name !== searchFields[index] || Object.hasOwn(node.attrs, 'disabled'))
    || named[0].tag !== 'input' || named[0].attrs.type !== 'text' || named[0].attrs.value !== ''
    || named[5].tag !== 'input' || named[5].attrs.type !== 'hidden' || named[5].attrs.value !== '1') return null
  const defaults = named.slice(1, 5).every(select => {
    const options = doc.nodes(node => node.tag === 'option', select)
    return select.tag === 'select' && options.length === 1 && options[0].attrs.value === '' && !Object.hasOwn(options[0].attrs, 'disabled')
  })
  if (!defaults) return null
  const scripts = doc.nodes(node => node.tag === 'script' && node.attrs.id === 'jobs-js' && node.attrs.src)
  const records = doc.nodes(node => node.tag === 'script' && !node.attrs.src && !node.attrs.type && /\bvar\s+SYSTRA\s*=/.test(node.raw ?? ''))
  if (scripts.length !== 1 || records.length !== 1) return null
  let program, config
  try {
    program = new URL(scripts[0].attrs.src, url)
    config = JSON.parse(records[0].raw.match(/\bvar\s+SYSTRA\s*=\s*(\{[^\n]+\});/)?.[1] ?? 'null')
  } catch { return null }
  if (program.origin !== new URL(url).origin || program.pathname !== '/wp-content/themes/systra/dist/theme/jobs.js'
    || !/^\?ver=[A-Za-z\d._-]+$/.test(program.search) || program.username || program.password || program.hash
    || config?.jobs_listing_endpoint !== endpoint || config.lang !== 'en' || !/^[a-f\d]{10}$/i.test(config.jobs_listing_nonce ?? '')) return null
  return { url, endpoint, program: program.href, nonce: config.jobs_listing_nonce,
    body: new URLSearchParams([...searchFields.map(name => [name, name === 'page' ? '1' : '']), ['lang', config.lang]]).toString() }
}

const declaresInitialSearch = program => [
  'e("#jobs-filter").serialize()', 'o+="&lang="+SYSTRA.lang', 'const a=SYSTRA.jobs_listing_endpoint',
  'i=SYSTRA.jobs_listing_nonce', 'method:"POST",data:o', 'setRequestHeader("X-WP-Nonce",i)', 'a(!1),e(".page-template-template-job-list")',
].every(marker => program.includes(marker))

function isNativeZero(payload) {
  const { jobs, search, params, stats } = payload ?? {}
  if (typeof jobs !== 'string' || search !== '' || !params || Object.keys(params).length !== filterKeys.length
    || filterKeys.some(key => params[key] !== '') || stats?.c !== 0 || stats?.cp !== 1 || stats?.mp !== 0 || stats?.l !== 10) return false
  const html = readNativeDocument(jobs)
  const empties = html.nodes(node => node.tag === 'div' && html.hasClass(node, 'no-result'))
  const cards = html.nodes(node => node.tag === 'a' || html.hasClass(node, 'job'))
  return empties.length === 1 && html.text(empties[0]) === 'No results match the search criteria' && cards.length === 0
}

export async function collectSystraPlaceholderBoard({ opening, read, now, source }) {
  if (!declaresInitialSearch(await read(opening.program, 'script'))) throw coverageGap('declared public jobs program changed')
  let pagesFetched = 1
  let empty = false
  if (isNativeZero(await read(opening.endpoint, 'json', opening))) {
    const closing = readSystraPlaceholderBoard(await read(opening.url, 'html'), opening)
    if (closing?.program === opening.program && closing.body === opening.body) {
      pagesFetched += 1
      empty = isNativeZero(await read(closing.endpoint, 'json', closing))
    }
  }
  const jobs = []
  if (empty) attachSourceObservationEvidence(jobs, { source, recordKind: 'vacancy-rows', observedRecordCount: 0, observedVacancyCount: 0,
    sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null })
  return attachInventoryEvidence(jobs, { status: empty ? 'verified-empty' : 'coverage-gap', surface: opening.endpoint,
    firstParty: true, listingComplete: empty, pagesFetched, reportedTotal: empty ? 0 : null, indiaFacetCount: null,
    verifiedAt: now(), lifecycleCleanupAllowed: false, reason: empty ? 'systra-configured-english-board-unfiltered-verified-empty'
      : 'Systra public English board did not confirm a stable empty roster with no selections. Role or country evidence is needed.',
  })
}
