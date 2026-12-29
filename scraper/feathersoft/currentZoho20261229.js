import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, activeIframeDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const SOURCE = 'feathersoft'
export const HOMEPAGE_URL = 'https://www.feathersoft.com/'
export const CAREERS_URL = 'https://www.feathersoft.com/careers/'
const FRAME = 'https://recruit.zoho.com/recruit/Portal.na'
const TENANT = 'https://feathersoft.zohorecruit.com/recruit/Portal.na'
const DETAIL = 'https://feathersoft.zohorecruit.com/recruit/PortalDetail.na'
const FRAME_SHA = 'b8991c93d644ab1a83b979071f70f35db2f6891686978f51db050e48a6c66989'
const QUERY = ['digest','iframe']
const DETAIL_QUERY = ['digest','embedsource','iframe','jobid','widgetid']
const blockedStatuses = new Set([401,402,403,406,407,429,451,999])
const challengeHTML = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in|security verification|verify you are human)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|px-captcha|id=["']challenge-form/i
const sha = body => createHash('sha256').update(body).digest('hex')
const publicPath = url => { const parsed = new URL(url); return parsed.origin + parsed.pathname }
const exactKeys = (url, keys) => isDeepStrictEqual([...url.searchParams.keys()].sort(), keys)
const cleanURL = url => !url.username && !url.password && !url.hash
const gap = (message, fields) => firstPartyFailure(SOURCE, message, { source: SOURCE, code: 'FEATHERSOFT_ZOHO_COVERAGE_GAP',
  sourceScopeComplete: false, failureKind: 'surface_drift_or_fail_closed', ...fields })
const need = (condition, message) => { if (!condition) throw gap(message) }

function inventory(pagesFetched, reason, firstParty = true) {
  return normalizeInventoryEvidence({ status: 'coverage-gap', surface: CAREERS_URL, firstParty,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched, reportedTotal: null, indiaFacetCount: null, verifiedAt: null, reason })
}

function readCompany(page, url, title) {
  const document = readNativeDocument(page)
  const titles = activeHead(page).titles
  const canonicals = document.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))
  need(titles.length === 1 && titles[0] === title && canonicals.length === 1 && canonicals[0].attrs.href === url,
    'Current Feathersoft publisher title or canonical changed')
  return document
}

function frameDeclaration(page) {
  const document = readCompany(page, CAREERS_URL, 'Find Your Dream Job at Feathersoft Career - Apply Online')
  const roleHeading = document.nodes(node => node.tag === 'h3' && document.text(node) === 'Jobs and Career at Feathersoft')
  const frames = activeIframeDeclarations(page)
  need(roleHeading.length === 1 && frames.length === 1 && URL.canParse(frames[0].href, CAREERS_URL), 'Current recruiting frame declaration changed')
  const frame = new URL(frames[0].href, CAREERS_URL)
  need(cleanURL(frame) && publicPath(frame) === FRAME && exactKeys(frame, QUERY) && frame.searchParams.get('iframe') === 'true'
    && sha(frame.href) === FRAME_SHA, 'The current employer-declared Zoho frame changed')
  return frame
}

function parseOpeningDate(value) {
  const parts = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value)
  need(parts, 'A native opening date changed format')
  const iso = `${parts[3]}-${parts[2]}-${parts[1]}`
  const time = Date.parse(iso)
  need(Number.isFinite(time) && new Date(time).toISOString().startsWith(iso), 'A native opening date is invalid')
  return iso
}

function readBoard(html, tenant) {
  const document = readNativeDocument(html)
  const titles = activeHead(html).titles
  const headers = document.nodes(node => node.tag === 'th').map(node => document.text(node))
  const body = document.text(document.nodes(node => node.tag === 'root')[0])
  need(titles.length === 1 && titles[0] === 'Careers' && ['Date Opened','Job Opening ID','Posting Title','Job Type','City']
    .every(label => headers.includes(label) || body.includes(label)), 'Current native Zoho job-list schema changed')
  const rows = document.nodes(node => node.tag === 'tr' && document.hasClass(node,'jobDetailRow'))
  need(rows.length > 0 && rows.length <= 24, 'The current native job rows are unavailable or exceed the reviewed read budget')
  const ids = new Set(), rowIds = new Set()
  return rows.map(row => {
    const [dateOpened,id,title,employmentType,city] = row.children.filter(node => typeof node !== 'string' && node.tag === 'td').map(node => document.text(node))
    const rowId = row.attrs['data-rowid'], widget = row.attrs['data-wid']
    need(/^ZR_\d+_JOB$/.test(id) && /^\d{12,24}$/.test(rowId) && /^\d{12,24}$/.test(widget)
      && title && employmentType && city && !ids.has(id) && !rowIds.has(rowId), 'The current native role row identity changed')
    ids.add(id); rowIds.add(rowId)
    const links = document.nodes(node => node.tag === 'a' && document.hasClass(node,'jobdetail'),row)
    need(links.length === 1 && document.text(links[0]) === dateOpened && URL.canParse(links[0].attrs.href, tenant), 'The native role opening-date link changed')
    const target = new URL(links[0].attrs.href,tenant)
    need(cleanURL(target) && publicPath(target) === DETAIL && exactKeys(target,DETAIL_QUERY)
      && target.searchParams.get('iframe') === 'true' && target.searchParams.get('jobid') === rowId
      && target.searchParams.get('widgetid') === widget, 'The exact public role detail binding changed')
    return { id,rowId,title,dateOpened,nativeOpeningDate:parseOpeningDate(dateOpened),employmentType,city,target }
  })
}

function detailEvidence(page, role) {
  const titles = activeHead(page).titles
  need(titles.length === 1 && titles[0] === role.title, 'The native role detail title disagrees with its list row')
  const document = readNativeDocument(page)
  const activeText = document.text(document.nodes(node => node.tag === 'root')[0])
  const body = /<body\b[^>]*>/i.exec(page)
  const inactiveBody = Boolean(body && !document.nodes(node=>node.tag==='body').length)
  const markup = inactiveBody ? readNativeDocument(page.slice(body.index+body[0].length)) : document
  const originalCountry = markup.nodes(node=>node.tag==='tr').flatMap(row=>{
    const cells=row.children.filter(child=>typeof child!=='string'&&['th','td'].includes(child.tag)).map(cell=>markup.text(cell))
    return cells.length===2&&/^country:?$/i.test(cells[0])?[cells[1]]:[]
  })
  const { target, ...record } = role
  return { ...record, detailPath: publicPath(target), detailDeclarationSha256: sha(target.href), activeDetailTextLength: activeText.length,
    inactiveBody, authoredCountryFields:[...new Set(originalCountry)], explicitWorkCountry: null,
    renderedCriteriaQualified: false, applicationQualified: false, publicationEligible: false }
}

export async function runCurrentFeathersoft(options = {}) {
  options.signal?.throwIfAborted()
  const sourceTimeoutMs = options.sourceTimeoutMs ?? 60000, requestTimeoutMs = options.requestTimeoutMs ?? 15000
  if (!Number.isSafeInteger(sourceTimeoutMs) || sourceTimeoutMs < 1 || sourceTimeoutMs > 120000
    || !Number.isSafeInteger(requestTimeoutMs) || requestTimeoutMs < 1 || requestTimeoutMs > 15000) throw RangeError('Invalid Feathersoft native read deadline')
  const signal = AbortSignal.any([AbortSignal.timeout(sourceTimeoutMs), ...(options.signal ? [options.signal] : [])])
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const receipts = []
  let bytes = 0, nextStart = 0, corporateQualified = false

  const read = async (url, expectedStatus, phase) => {
    signal.throwIfAborted()
    if (nextStart > performance.now()) await delay(nextStart-performance.now(), undefined, { signal })
    nextStart = performance.now() + 500
    const requested = String(url), requestUrl = publicPath(requested)
    const receipt = { requestUrl, phase, bodyComplete: false }
    receipts.push(receipt)
    let redirect
    const result = await boundedDeclaredPublicGet(requested, { signal, timeoutMs: requestTimeoutMs,
      overflowError: gap('Native response exceeded the byte ceiling'), fetchImpl: async (input, init) => {
        const response = await fetchImpl(input,{ ...init, credentials: 'omit', headers: { ...init.headers, Accept: 'text/html' } })
        try {
          init.signal.throwIfAborted()
          const destination = response.headers.get('location')
          redirect = destination && URL.canParse(destination,requested) ? new URL(destination,requested) : null
          const account = redirect && /\b(?:login|sign[ -]?in|authwall|checkpoint)\b/i.test(redirect.pathname)
          const challenge = isHttpAccessChallenge(response) || Boolean(account)
          Object.assign(receipt,{ status:response.status, finalUrl:response.url && URL.canParse(response.url) ? publicPath(response.url) : null,
            accessChallenge:challenge, retryAfter:response.headers.get('retry-after') })
          const status = response.status
          const withheld = challenge || blockedStatuses.has(status)
          if (withheld || status !== expectedStatus || response.url !== requested || response.redirected) {
            throw gap(`Unexpected Feathersoft native HTTP ${status}`, { status,httpStatus:status,requestUrl,
              accessChallenge:challenge, retryAfter:receipt.retryAfter,
              failureKind:withheld ? 'blocked_or_access_denied' : status >= 500 ? 'network_or_timeout' : 'surface_drift_or_fail_closed' })
          }
          if (expectedStatus === 302) {
            receipt.location = redirect ? publicPath(redirect) : null
            void disposeResponseBody(response,{ bestEffort:true }).catch(()=>{})
            return { status,url:response.url,headers:response.headers,body:null }
          }
          need(/^text\/html(?:;|$)/i.test(response.headers.get('content-type') ?? ''),'Current Feathersoft response MIME changed')
          return response
        } catch (error) { void disposeResponseBody(response,{ bestEffort:true }).catch(()=>{}); throw error }
      } })
    if (expectedStatus === 302) return { redirect }
    const body = Buffer.from(result.bodyBase64,'base64')
    bytes += body.length
    need(bytes <= 8*1024*1024, 'Feathersoft source exceeded its aggregate byte budget')
    Object.assign(receipt,{ bodyComplete:true, bytes:body.length, sha256:sha(body) })
    const html = new TextDecoder('utf8',{ fatal:true }).decode(body)
    if (challengeHTML.test(html)) {
      receipt.accessChallenge = true
      throw gap('Feathersoft native HTTP 200 access challenge',{ status:200,httpStatus:200,requestUrl,accessChallenge:true,failureKind:'blocked_or_access_denied' })
    }
    return { html }
  }

  const collect = async phase => {
    const home = readCompany((await read(HOMEPAGE_URL,200,phase)).html,HOMEPAGE_URL,'Feathersoft | Offshore Software Development Services Company')
    need(home.nodes(node=>node.tag==='a'&&home.text(node)==='Careers'&&URL.canParse(node.attrs.href,HOMEPAGE_URL)
      &&new URL(node.attrs.href,HOMEPAGE_URL).href===CAREERS_URL).length>0,'Current corporate Careers handoff changed')
    const frame = frameDeclaration((await read(CAREERS_URL,200,phase)).html)
    corporateQualified = true
    const { redirect:tenant } = await read(frame,302,phase)
    need(tenant && cleanURL(tenant) && publicPath(tenant)===TENANT && exactKeys(tenant,QUERY)
      && QUERY.every(key=>tenant.searchParams.get(key)===frame.searchParams.get(key)),'The exact Feathersoft Zoho tenant redirect changed')
    const listed = readBoard((await read(tenant,200,phase)).html,tenant)
    const roles = []
    for(const role of listed) roles.push(detailEvidence((await read(role.target,200,phase)).html,role))
    return { frameDeclarationSha256:sha(frame.href), nativeTenantHrefSha256:sha(tenant.href), roles }
  }

  try {
    const opening = await collect('opening'), closing = await collect('closing')
    need(isDeepStrictEqual(opening,closing),'Native Feathersoft role or publisher observations changed across the pass')
    const jobs = [], evidence = inventory(receipts.length,'native Feathersoft role details leave work country, rendered criteria and application unresolved')
    const scope = { source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:opening.roles.length,observedVacancyCount:opening.roles.length,
      sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null }
    attachInventoryEvidence(jobs,evidence)
    attachSourceObservationEvidence(jobs,scope)
    Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{ ...scope, roles:opening.roles, receipts, bytes,
      sourceListingComplete:false, lifecycleCleanupAllowed:false, firstParty:true, nativeDelegationReconciled:true, observedEligibleCount:0, applicationReads:0 }})
    return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    const failure = error?.code === 'FEATHERSOFT_ZOHO_COVERAGE_GAP' || error?.name === 'TimeoutError' ? error : gap('Feathersoft transport or role inventory is unavailable')
    Object.assign(failure,{ abortRetries:true,softFailure:true,lifecycleCleanupAllowed:false,inventoryEvidence:inventory(receipts.length,failure.message,corporateQualified),
      nativeCollectionEvidence:{ source:SOURCE,receipts,bytes,companyIndiaTotal:null,companyGlobalTotal:null,lifecycleCleanupAllowed:false } })
    throw failure
  }
}
