import { isDeepStrictEqual } from 'node:util'
import { document, norm } from './html.js'
import { runApiPortalScraper } from '../../scraper-support/apiPortal/engine.js'
import { nativeFailureDiagnostics } from '../../scraper-support/shared/nativeFailureDiagnostics.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { corroborateBengaluruWorksite, REVIEWED_BENGALURU_POSTING } from './worksite.js'

export const HOME = 'https://www.halliburton.com/'
export const CAREERS = 'https://careers.halliburton.com/'
export const SEARCH = CAREERS + 'search-jobs'
export const INDIA = CAREERS + 'location/india-jobs/543/1269750/2/'
const terminalStatuses = new Set([401, 402, 403, 406, 407, 429, 451, 999])
const temporaryReadCodes = new Set([
  'ETIMEDOUT', 'ECONNRESET', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET',
])
const requireNative = (ok, message) => { if (!ok) { const e = new Error('Halliburton native contract: ' + message); e.incompleteScope = true; throw e } }
const one = (a, label) => { requireNative(a.length === 1, 'Expected one ' + label); return a[0] }
const integer = value => { requireNative(typeof value === 'string' && /^(0|[1-9]\d*)$/.test(value), 'Missing/invalid count'); const n = Number(value); requireNative(Number.isSafeInteger(n) && n <= 10000, 'Count out of bounds'); return n }
const links = (d, base) => d.nodes(n => n.tag === 'a' && n.attrs.href).flatMap(n => { try { return [new URL(n.attrs.href,base).href] } catch { return [] } })
const rowURL = value => { const u = new URL(value, CAREERS); requireNative(u.origin === new URL(CAREERS).origin && !u.search && !u.hash && /^\/job\/[^/]+\/[^/]+\/543\/[1-9]\d*$/.test(u.pathname), 'Role URL identity changed'); return u.href }
const date = (value, now) => { if (value == null || value === '') return null; requireNative(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 'Public date precision changed'); const d = new Date(value + 'T00:00:00.000Z'); requireNative(Number.isFinite(+d) && d.toISOString().slice(0,10) === value, 'Invalid public date'); return value }

export function parsePage(html, page) {
  const d = document(html), section = one(d.nodes(n => n.attrs.id === 'search-results'), 'native results section'), a = section.attrs
  const total = integer(a['data-total-results']), pages = integer(a['data-total-pages'])
  requireNative(integer(a['data-total-job-results']) === total && integer(a['data-current-page']) === page
    && a['data-records-per-page'] === '15' && pages === Math.max(1,Math.ceil(total / 15)) && page <= pages
    && a['data-facet-term'] === '1269750' && a['data-facet-type'] === '2', 'Pagination or India facet drift')
  const rows = documentTextRows(d, section)
  requireNative(rows.length === Math.min(15,Math.max(0,total - (page - 1) * 15)) && new Set(rows.map(r => r.publicId)).size === rows.length, 'Page row count/identity mismatch')
  const next = d.nodes(n => n.tag === 'a' && d.hasClass(n,'next') && !d.hasClass(n,'disabled'))
  requireNative(page < pages ? next.length === 1 && new URL(next[0].attrs.href,CAREERS).href === INDIA + (page + 1) : next.length === 0, 'Pagination continuation mismatch')
  return {total,pages,page,rows}
}
function documentTextRows(d, section) {
  const visit = n => n.inactive ? [] : [...(n.tag === 'a' && n.attrs['data-job-id'] ? [n] : []), ...n.children.filter(c => typeof c !== 'string').flatMap(visit)]
  return visit(section).map(n => {
    const sourceUrl = rowURL(n.attrs.href), publicId = n.attrs['data-job-id']
    requireNative(sourceUrl.endsWith('/' + publicId), 'Public listing ID mismatch')
    const title = d.text(one(n.children.filter(c => typeof c !== 'string' && c.tag === 'h2' && !c.inactive),'listing title'))
    const location = d.text(one(n.children.filter(c => typeof c !== 'string' && d.hasClass(c,'job-location') && !c.inactive),'listing country'))
    requireNative(title && /,\s*India$/.test(location), 'India listing country unavailable')
    return {publicId,title,sourceUrl,nativeListingLocation:location}
  })
}
function mainDescription(html) {
  requireNative(typeof html === 'string' && html.length > 0, 'Full native description missing')
  const d = document(html); let text = d.text(d.root)
  const start = text.search(/\bJob Duties\b/i), end = text.search(/Halliburton is an Equal Op+ortunity Employer/i)
  requireNative(start >= 0 && end > start, 'Native main JD boundaries unavailable')
  const roleText = text.slice(start,end).trim()
  requireNative(roleText.length >= 180 && /(?:under (?:broad|direct|strict|general) (?:direction|supervision)|responsibilit|qualifications|what you will do|about the role)/i.test(roleText), 'Full native duties unavailable')
  return text
}
export function parseRole(html, row, now = new Date().toISOString(), comparison = {}) {
  const d = document(html), models = d.nodes(n => n.tag === 'script' && n.attrs.type === 'application/ld+json').map(n => JSON.parse(n.raw))
  const j = one(models.filter(m => m?.['@type'] === 'JobPosting'),'native JobPosting')
  requireNative(norm(j.title) === row.title && j.url === row.sourceUrl && j.hiringOrganization?.name === 'HALLIBURTON'
    && j.identifier?.name === 'Job ID' && typeof j.identifier?.value === 'string' && /^[1-9]\d*$/.test(j.identifier.value), 'Native employer/title/requisition identity mismatch')
  requireNative(d.nodes(n => n.tag === 'h2').some(n => d.text(n) === row.title), 'Visible native title unavailable')
  const descriptions = d.nodes(n => d.hasClass(n,'ats-description')).map(n => d.text(n)).filter(Boolean), raw = document(j.description || ''), fullText = raw.text(raw.root)
  requireNative(fullText && descriptions.includes(fullText), 'Native visible full JD and structured content disagree')
  requireNative(Array.isArray(j.jobLocation) && j.jobLocation.length > 0, 'Native geography missing')
  const addresses = j.jobLocation.map(l => l?.address)
  const visible = d.nodes(n => d.hasClass(n,'job-location')).map(n => d.text(n)).filter(Boolean)
  if (addresses.some(a => !a || a.addressCountry !== 'IN' || !norm(a.addressLocality)) || !visible.length || visible.some(v => !/,\s*India$/.test(v))) return null
  const publisherLinks = links(d,row.sourceUrl)
  const apply = [...new Set(publisherLinks.filter(link => link.startsWith('https://career4.successfactors.com/sfcareer/jobreqcareer?')))]
  requireNative(apply.length === 1, 'Application identity missing or ambiguous')
  const u = new URL(apply[0]); requireNative(!u.hash && u.searchParams.get('company') === 'HALprod' && u.searchParams.get('jobId') === j.identifier.value && [...u.searchParams].length === 2, 'Native application company/requisition mismatch')
  const nativeDatePosted = date(j.datePosted,now), jobDescription = mainDescription(j.description)
  // Native role placement prose can contradict its structured office. Keep the
  // ambiguity excluded; a country facet alone cannot overrule the actual JD.
  const placement = fullText.match(/engineering capability in ([A-Z][a-z]+), and these roles are part of building a permanent, locally[- ]owned engineering organization/)
  let worksiteCorroboration = null
  if (placement && !addresses.some(a => norm(a.addressLocality).toLowerCase() === placement[1].toLowerCase())) {
    worksiteCorroboration = corroborateBengaluruWorksite({ ...comparison, row, role: j, addresses, description: fullText, publisherLinks })
    if (!worksiteCorroboration) return null
  }
  requireNative(j.validThrough == null || j.validThrough === '', 'Unreviewed native closing-date precision')
  return {...row,jobId:j.identifier.value,requisitionId:j.identifier.value,company:'Halliburton',nativeEmployer:j.hiringOrganization.name,
    nativeEmployerLabel:j.hiringOrganization.name,legalEmployer:null,originalPublicationDate:null,nativeDatePosted,
    nativeDatePostedPrecision:nativeDatePosted?'day':null,nativeDatePostedMeaning:'native-public-post-date-original-requisition-publication-unknown',
    postingDate:nativeDatePosted,postedAt:nativeDatePosted?nativeDatePosted+'T00:00:00.000Z':null,closingDate:null,sourceClosingDateIsExact:false,
    sourceUrl:row.sourceUrl,applyUrl:apply[0],nativeLocations:addresses,location:addresses.map(a=>[a.addressLocality,a.addressRegion,'India'].filter(Boolean).join(', ')).join(' / '),
    country:'India',city:addresses.length===1?addresses[0].addressLocality:null,jobDescription,sourceDescription:jobDescription,nativeDescriptionHTML:j.description,nativeJobPosting:j,
    ...(worksiteCorroboration ? { sourceCountryEvidence: worksiteCorroboration } : {}),
    sourceDetailComplete:true,sourceDetailStatus:'complete',sourceListingComplete:false,sourceScopeComplete:false,sourceLocationCorroborationComplete:true,scrapedAt:now}
}
async function defaultFetchText(url, { signal, fresh, exact }) {
  const timeout = AbortSignal.timeout(30000)
  const response = await fetch(url, { method: 'GET', signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(fresh ? { cache: 'no-store' } : {}),
    ...(exact ? { redirect: 'error', credentials: 'omit' } : {}) })
  const accessChallenge = isHttpAccessChallenge(response)
  if (!response.ok || accessChallenge) {
    await response.body?.cancel().catch(() => {})
    const error = Object.assign(buildHttpError(response, url), { requestUrl: url })
    if (accessChallenge || terminalStatuses.has(response.status)) Object.assign(error, { abortRetries: true, accessChallenge })
    throw error
  }
  const html = await response.text()
  if (exact) requireNative(response.url === url && Buffer.byteLength(html) <= 2 * 1024 * 1024, 'Unqualified worksite comparison response')
  return html
}

function detailFailure(row, error) {
  const status = error?.status ?? error?.httpStatus
  if (terminalStatuses.has(status) || error?.accessChallenge) return null
  const diagnostics = nativeFailureDiagnostics(error)
  const unavailable = status === 404 || status === 410
  const temporary = (status >= 500 && status < 600) || diagnostics.name === 'TimeoutError'
    || temporaryReadCodes.has(error?.code) || temporaryReadCodes.has(error?.cause?.code)
  const invalidDetail = error?.incompleteScope === true || error instanceof SyntaxError
  if (!unavailable && !temporary && !invalidDetail) return null
  return { id: row.publicId, sourceUrl: row.sourceUrl, status: status ?? null,
    kind: unavailable ? 'role-unavailable' : temporary ? 'temporary-detail-failure' : 'unqualified-role-detail',
    reason: diagnostics.message }
}

export async function runNative({fetchText = defaultFetchText, now = new Date().toISOString(), signal} = {}) {
  requireNative(Number.isFinite(Date.parse(now)), 'Invalid observation clock')
  const get = (url, fresh = false, exact = false) => {
    signal?.throwIfAborted()
    return fetchText(url, { signal, fresh, ...(exact ? { exact } : {}) })
  }
  const home = document(await get(HOME)), careers = document(await get(CAREERS))
  requireNative(links(home,HOME).includes(CAREERS) && links(careers,CAREERS).includes(SEARCH), 'Current official recruitment handoff unavailable')
  const global = document(await get(SEARCH)), facet = one(global.nodes(n => n.tag === 'input' && n.attrs['data-facet-type'] === '2' && n.attrs['data-id'] === '1269750' && n.attrs['data-display'] === 'India'),'India country facet')
  const total = integer(facet.attrs['data-count']); requireNative(total <= 300, 'India inventory exceeds reviewed bound')
  const rows = [], opening = [], pageIds = new Set(); let pages = null
  for (let page = 1; page <= (pages ?? 1); page++) {
    const parsed = parsePage(await get(INDIA + page),page)
    requireNative(parsed.total === total && (pages == null || parsed.pages === pages), 'Native India totals changed'); pages = parsed.pages
    opening.push(parsed)
    for (const row of parsed.rows) { requireNative(!pageIds.has(row.publicId),'Repeated native vacancy identity'); pageIds.add(row.publicId); rows.push(row) }
  }
  requireNative(rows.length === total, 'Native inventory incomplete')
  const records = [], excluded = [], detailFailures = []
  const requisitions = new Set()
  for (const row of rows) {
    let job, html
    try {
      html = await get(row.sourceUrl)
      job = parseRole(html, row, now)
    } catch (error) {
      signal?.throwIfAborted()
      const hold = detailFailure(row, error)
      if (!hold) throw error
      detailFailures.push(hold)
      continue
    }
    let comparisonFailure = null
    if (!job && row.publicId === REVIEWED_BENGALURU_POSTING.publicId) {
      try {
        const mirrorHTML = await get(REVIEWED_BENGALURU_POSTING.mirrorURL, true, true)
        const referenceHTML = await get(REVIEWED_BENGALURU_POSTING.referenceURL, true, true)
        job = parseRole(html, row, now, { mirrorHTML, referenceHTML })
      } catch (error) {
        signal?.throwIfAborted()
        if (error?.requestUrl !== REVIEWED_BENGALURU_POSTING.mirrorURL
          && (terminalStatuses.has(error?.status ?? error?.httpStatus) || error?.accessChallenge)) throw error
        comparisonFailure = nativeFailureDiagnostics(error).message
      }
    }
    if (job) { requireNative(!requisitions.has(job.jobId),'Duplicate native requisition identity'); requisitions.add(job.jobId); records.push(job) }
    else excluded.push({ id: row.publicId, sourceUrl: row.sourceUrl, reason: 'Native India location and role placement do not reconcile',
      ...(comparisonFailure ? { comparisonFailure } : {}) })
  }
  for (const page of opening) {
    const closure = parsePage(await get(INDIA + page.page, true), page.page)
    requireNative(isDeepStrictEqual(closure, page), 'Native India inventory changed during capture on page ' + page.page)
  }
  signal?.throwIfAborted()
  if (!records.length && detailFailures.length) {
    throw Object.assign(Error('Halliburton could not verify any role details: ' + detailFailures[0].reason), { detailFailures })
  }
  // Reuse the shared API portal mapper with validated in-memory records. This
  // callback performs no network request and advertises no synthetic native API.
  const fields = ['title','location','jobId','requisitionId','sourceUrl','applyUrl','jobDescription','postingDate']
  const mapped = await runApiPortalScraper({provider:{source:'halliburton',companyName:'Halliburton',countryFilter:'India',companyCareerPage:SEARCH,
    config:{discovery:{listingApiUrl:SEARCH},pagination:{strategy:'single-page',resultsPath:'records',totalCountPath:'total'},mapping:Object.fromEntries(fields.map(f=>[f,f]))}},fetchJson:async()=>({records,total:records.length})})
  const byId = new Map(records.map(r=>[r.jobId,r]))
  const complete = excluded.length === 0 && detailFailures.length === 0 && mapped.length === total
  const jobs = mapped.map(job=>({...job,...byId.get(job.jobId),sourceListingComplete:complete,sourceScopeComplete:false,lifecycleCleanupAllowed:false}))
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source: 'halliburton', lifecycleCleanupAllowed: false, nativeIndiaFacetTotal: total, verifiedIndiaRoleCount: jobs.length,
    closingInventoryMatches: true, excludedLocationConflicts: excluded, detailFailures,
  } })
  const holds = []
  if (excluded.length) holds.push('Native India role placement conflicts: ' + excluded.map(role => role.id).join(','))
  if (detailFailures.length) holds.push('Native Halliburton role details incomplete: ' + detailFailures.length)
  return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):'coverage-gap',
    surface:INDIA+'1',firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:false,
    pagesFetched:opening.length*2,reportedTotal:total,indiaFacetCount:complete?jobs.length:null,verifiedAt:now,
    reason:complete?'All opening and closing Halliburton India pages and role details reconcile'
      :holds.join('. ') || 'Native Halliburton India role mapping was incomplete'})
}
