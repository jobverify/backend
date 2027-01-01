import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { setTimeout as waitForRequestSlot } from 'node:timers/promises'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'
import { readNativeWithSignal } from '../../scraper-support/utils/nativePagination.js'
import { readNativeDocument, extractActiveDescription } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'

const OFFICIAL_URL = 'https://www.persistent.com/careers/'
const CAREERS_URL = 'https://careers.persistent.com'
const API_URL = 'https://public.zwayam.com'
const SEARCH_URL = `${API_URL}/jobs/search`
const DETAIL_URL = `${API_URL}/jobs-service/v1/jobs/careersite`
const DOMAIN = 'careers.persistent.com'
const DEFAULT_COMPANY_ID = 'MTYzNDQ='
// The current native contract needs two paced reads per India role plus opening
// and closing pages of nine. The former fifteen-minute limit could not finish
// the observed 517 India roles. Keep a finite budget below the registered
// twenty-seven-minute wrapper, including response latency and closing reads.
const DEFAULT_COLLECTION_BUDGET_MS = 1500000
const sha = value => createHash('sha256').update(value).digest('hex')
const norm = value => String(value ?? '').replace(/\s+/g, ' ').trim() || null
const decode = value => String(value ?? '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&nbsp;/gi, ' ').replace(/&quot;/gi, '"').replace(/&apos;|&#39;|&rsquo;/gi, "'")
  .replace(/&ldquo;|&rdquo;/gi, '"').replace(/&ndash;|&mdash;/gi, '-').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&')
const plain = value => {
  if (value == null) return null
  const document = readVisibleNativeDocument(String(value))
  const root = document.nodes(node => node.tag === 'root')[0]
  return root ? norm(decode(document.text(root))) : null
}
const csv = value => (norm(value)?.split(',').map(norm).filter(Boolean) || [])
const experience = value => norm(value)?.replace(/\s+to\s+/i, '-') || null
const validDate = (value, { allowFuture = false } = {}) => {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  if (!norm(value)) return null
  let date, result
  if (typeof value === 'string') {
    const iso = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(value)
    const named = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(value)
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
    const year = iso ? Number(iso[1]) : named ? Number(named[3]) : NaN
    const month = iso ? Number(iso[2]) - 1 : named ? months.indexOf(named[2].toLowerCase()) : NaN
    const day = iso ? Number(iso[3]) : named ? Number(named[1]) : NaN
    if (month < 0 || month > 11) return null
    date = new Date(Date.UTC(year, month, day))
    if (!Number.isFinite(+date) || date.getUTCFullYear() !== year || date.getUTCMonth() !== month || date.getUTCDate() !== day) return null
    if (iso && !Number.isFinite(+new Date(value))) return null
    result = date.toISOString().slice(0, 10)
  } else {
    date = new Date(value)
    if (!Number.isFinite(+date)) return null
    result = date.toISOString().slice(0, 10)
  }
  return +date > 0 && (allowFuture || result <= new Date().toISOString().slice(0, 10)) ? result : null
}
const abort = signal => signal?.throwIfAborted()
const contractError = message => new Error(`Persistent native contract: ${message}`)
const publicFailureStatus = error => {
  const status = Number(error?.status || /HTTP (\d{3})/.exec(String(error?.message))?.[1])
  return error?.publicAccessDenied || [401, 403, 429, 451].includes(status) || status >= 500 ? status || 403 : null
}

// Native country labels are accepted only through recognized region mappings.
const countryNames = new Map(), regionNames = new Intl.DisplayNames(['en'], { type: 'region' })
for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
  const code = String.fromCharCode(a, b), name = regionNames.of(code)
  if (name && name !== code && !['ZZ', 'EU', 'UN', 'XA', 'XB', 'QO'].includes(code)) {
    countryNames.set(code.toLowerCase(), code)
    countryNames.set(name.toLowerCase(), code)
  }
}
for (const [name, code] of Object.entries({ IND: 'IN', USA: 'US', 'United States of America': 'US', UK: 'GB', GBR: 'GB', 'United Kingdom': 'GB', UAE: 'AE' })) countryNames.set(name.toLowerCase(), code)
const countryCode = value => typeof value === 'string' ? countryNames.get(value.trim().toLowerCase()) || null : null
const worksiteCountryCodes = value => typeof value === 'string'
  ? value.split(/[;|/]/).map(csv).filter(parts => parts.length > 1).map(parts => countryCode(parts.at(-1))).filter(Boolean)
  : []

// text1 is explicitly configured as the public Location/country facet. Detailed
// native countries are retained too, and conflicts cannot silently become India.
export const classifyPersistentCountry = (record = {}) => {
  const facet = norm(record.text1)
  const locations = Array.isArray(record.jobLocationRecord) ? record.jobLocationRecord : []
  const countries = [...new Set(locations.map(v => norm(v?.country)).filter(Boolean))]
  const unknownLocation = locations.some(v => !norm(v?.country))
  const explicit = countries.length ? countries : facet ? [facet] : []
  const facetCode = countryCode(facet), locationCodes = countries.map(countryCode)
  const explicitCodes = explicit.map(countryCode)
  const suppliedCountry = norm(record.country), suppliedCountryCode = countryCode(suppliedCountry)
  // A country explicitly written in a native workplace must not disappear when
  // excluding foreign rows. City-only labels supply no additional country.
  const displayedCountryCodes = worksiteCountryCodes(record.location)
  const unknownCountry = explicitCodes.some(code => !code) || Boolean(facet && !facetCode)
    || Boolean(suppliedCountry && !suppliedCountryCode)
  const conflict = Boolean(facetCode && countries.length && !locationCodes.includes(facetCode))
    || Boolean(suppliedCountryCode && !explicitCodes.includes(suppliedCountryCode))
    || displayedCountryCodes.some(code => !explicitCodes.includes(code))
    || (!explicitCodes.includes('IN') && locations.some(office => office?.jobId != null && String(office.jobId) !== String(record.id)
      || office?.companyId != null && String(office.companyId) !== String(record.companyId)))
  return { india: !conflict && !unknownCountry && explicitCodes.includes('IN'),
    known: explicit.length > 0 && !unknownCountry && !unknownLocation && !conflict, countries: explicit,
    countryCodes: explicitCodes, facetCountry: facet, facetCountryCode: facetCode, locationCountries: countries,
    suppliedCountry, suppliedCountryCode, displayedCountryCodes: [...new Set(displayedCountryCodes)], conflict,
    administrativeLocation: norm(record.locationDisplayForManageJobs), administrativeLocationUsedForCountry: false }
}

const worksiteOutsideFacet = (record, country) => {
  if (!country.conflict || !country.facetCountryCode || country.facetCountryCode === 'IN') return null
  // The browse facet can disagree with the office tied to a role. A foreign
  // office must still agree with the public location on that role's own page.
  const worksite = classifyPersistentCountry({ ...record, text1: null })
  if (!worksite.known || worksite.countryCodes.length !== 1 || !norm(record.location)) return null
  if (worksite.india && !worksite.displayedCountryCodes.includes('IN')) return null
  return { ...worksite, facetCountry: country.facetCountry, facetCountryCode: country.facetCountryCode }
}

export const buildSearchPayload = ({ page = 1, offset = null, keywords = '', companyId = DEFAULT_COMPANY_ID } = {}) => ({
  filterCri: JSON.stringify({ paginationStartNo: Number.isInteger(offset) ? Math.max(0, offset) : (Math.max(1, Number(page) || 1) - 1) * 9,
    selectedCall: 'sort', sortCriteria: { name: 'modifiedDate', isAscending: false }, anyOfTheseWords: norm(keywords) || '' }),
  domain: DOMAIN, companyId,
})
export const buildJobDetailUrl = (jobUrl, id) => `${CAREERS_URL}/jobview/${encodeURIComponent(norm(jobUrl) || '')}${id == null ? '' : `?id=${encodeURIComponent(id)}`}`
const sourceRows = payload => {
  if (!Array.isArray(payload?.data?.data)) throw contractError('missing native listing array')
  return payload.data.data.map(item => item?._source || item)
}
const officeLocation = record => [...new Set((record.jobLocationRecord || []).map(office => norm(office.formattedLocation)
  || [office.city, office.state, office.country].map(norm).filter(Boolean).join(', ')).filter(Boolean))].join('; ') || null
const listingJob = (record, sourceCountryEvidence = classifyPersistentCountry(record)) => ({
  title: norm(record.jobTitle), company: 'Persistent Systems', department: norm(record.departmentName || record.DepartmentName),
  location: norm(record.location) || officeLocation(record),
  sourceLocationField: norm(record.location) ? 'listing.location' : 'listing.jobLocationRecord',
  sourceLocationOfficeIds: (record.jobLocationRecord || []).map(office => norm(office.id)).filter(Boolean),
  sourceNativeManagementLocation: { listing: record.locationDisplayForManageJobs ?? null },
  city: norm(record.jobLocationRecord?.[0]?.city), country: 'India',
  jobId: norm(record.jobCode), nativePostingId: norm(record.id), nativeReferenceNumber: norm(record.referenceNumber || record.refNumber),
  requisitionId: null, sourceUrl: buildJobDetailUrl(record.jobUrl, record.id), applyUrl: buildJobDetailUrl(record.jobUrl, record.id),
  nativeJobUrl: norm(record.jobUrl), employmentType: null, experienceRequired: experience(record.experienceUIField),
  minimumQualification: null, preferredQualification: null, requiredSkills: record.mandatorySkills || [],
  postingDate: null, closingDate: null, sourceNativeListingEndDate: record.endtDate ?? null, jobDescription: null, sourceCountryEvidence,
})
export const extractSearchResults = payload => sourceRows(payload).filter(r => { const country = classifyPersistentCountry(r); return country.india && country.known }).map(listingJob)
export const extractPaginationSummary = (payload, { currentOffset = 0 } = {}) => {
  const data = payload?.data
  if (!Number.isInteger(data?.totalCount) || data.totalCount < 0) throw contractError('missing valid native total count')
  if (typeof data.hasMoreData !== 'boolean') throw contractError('missing boolean pagination terminal marker')
  const pageSize = Number(data.facetedSearchConfig?.paginationHowMuch)
  if (!Number.isInteger(pageSize) || pageSize < 1) throw contractError('missing positive native page size')
  return { hasNext: data.hasMoreData, pageSize, nextOffset: currentOffset + pageSize, totalCount: data.totalCount }
}

const nativeExpiry = (payload, listing, reqFields) => {
  const fields = payload?.jobConfigurationData || {}
  const values = [
    ['jobConfigurationData.Closing Date', fields['Closing Date']],
    ['jobConfigurationData.ClosingDate', fields.ClosingDate],
    ['visibleRequisition.Closing Date', reqFields['Closing Date']],
    ['detail.endtDate', payload?.endtDate],
    ['listing.endtDate', listing.sourceNativeListingEndDate],
  ].filter(([, value]) => value != null && value !== '')
  const evidence = values.map(([field, raw]) => {
    const value = typeof raw === 'number' ? raw : plain(raw)
    const date = validDate(value, { allowFuture: true })
    const exact = typeof value === 'number' || /T/.test(value || '')
    const expiresAt = date ? (exact ? +new Date(value) : +new Date(`${date}T23:59:59.999Z`)) : null
    return { field, raw, date, expiresAt }
  })
  const dates = [...new Set(evidence.map(item => item.date).filter(Boolean))].sort()
  return { closingDate: dates[0] || null, evidence,
    expired: evidence.some(item => Number.isFinite(item.expiresAt) && item.expiresAt <= Date.now()),
    unresolved: evidence.some(item => !item.date || !Number.isFinite(item.expiresAt)) || dates.length > 1 }
}

export const extractJobDetail = (payload, listing = {}, reqFields = {}) => {
  const fields = payload?.jobConfigurationData || {}
  const description = extractActiveDescription(fields.Description) ? plain(fields.Description) : null
  const extra = Object.entries(reqFields).map(([key, value]) => `${key}: ${plain(value) || ''}`).join('\n')
  const modifiedDateConfigured = payload?.isModifiedDateConfiguredForCareerSiteView === true || payload?.modifiedDateConfiguredForCareerSiteView === true
  const postingDate = modifiedDateConfigured ? null : validDate(fields['Posted On'])
  const sourceUrl = listing.sourceUrl || buildJobDetailUrl(payload?.jobUrl, payload?.id)
  const allFields = { ...fields, ...reqFields }
  const expiry = nativeExpiry(payload, listing, reqFields)
  const employmentType = norm(/Job Type:\s*([^\n<]+)/i.exec(String(fields.Description || ''))?.[1])
  return { ...listing, title: norm(payload?.jobTitle), department: norm(payload?.department?.departmentName || payload?.departmentName),
    jobId: norm(payload?.jobCode), nativePostingId: norm(payload?.id), nativeReferenceNumber: norm(payload?.referenceNumber),
    requisitionId: plain(reqFields['Requisition ID']) || null,
    location: plain(fields.Location) || norm(payload?.location) || listing.location || null, city: listing.city || null,
    sourceLocationField: plain(fields.Location) ? 'jobConfigurationData.Location' : norm(payload?.location) ? 'detail.location' : listing.sourceLocationField || null,
    sourceNativeManagementLocation: { ...listing.sourceNativeManagementLocation, detail: payload?.locationDisplayForManageJobs ?? null },
    sourceUrl, applyUrl: sourceUrl, employmentType,
    experienceRequired: experience(fields['Years Of Exp']), requiredSkills: csv(plain(fields['Skills Required'])),
    minimumQualification: plain(allFields['Minimum Qualification']) || null,
    preferredQualification: plain(allFields['Preferred Qualification']) || null,
    postingDate, closingDate: expiry.closingDate,
    sourceNativeExpiryEvidence: expiry.evidence, sourceNativeExpired: expiry.expired, sourceNativeExpiryUnresolved: expiry.unresolved,
    jobDescription: description ? [description, extra].filter(Boolean).join('\n') : null,
    jobDescriptionHtml: fields.Description || null,
    sourceNativeDetailAttributes: Object.fromEntries(Object.entries(fields).filter(([key]) => key !== 'Description')),
    sourceNativeRequisitionAttributes: reqFields,
    sourceDetailComplete: Boolean(description && description.length >= 100 && description === plain(payload?.longDescription)),
    sourcePublicationDateComplete: Boolean(postingDate), sourcePublicationDateUnavailable: !postingDate,
    sourcePublicationDateField: postingDate ? 'jobConfigurationData.Posted On' : null,
    sourcePublicationDateReason: modifiedDateConfigured ? 'native-view-configured-to-modification-date' : postingDate ? null : 'native-original-publication-date-not-exposed',
    sourceNativeDocumentCreatedDate: payload?.createdDate ?? null,
    sourceNativeDocumentCreateDateLabel: payload?.createDate ?? null,
    sourceNativeStatus: payload?.status ?? null,
    sourceNativeDisplayedLocation: plain(fields.Location),
    sourceNativeDescriptionSha256: sha(String(fields.Description || '')),
    publicExperienceChecked: true,
  }
}

const request = async (url, options = {}) => {
  const signal = options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(45000)]) : AbortSignal.timeout(45000)
  const response = await fetch(url, { ...options, signal })
  const challenge = response.headers.get('cf-mitigated') === 'challenge'
    || (/text\/html/i.test(response.headers.get('content-type') || '')
      && /<title>\s*(?:Just a moment|Access Denied|Attention Required)|id=["']challenge-form["']/i.test(await response.clone().text()))
  if (challenge) throw Object.assign(new Error(`HTTP ${response.status} public access challenge for ${url}`), {
    status: response.status, publicAccessDenied: true, abortRetries: true,
  })
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status} for ${url}`)
    error.status = response.status
    if (response.status >= 500) { error.softFailure = true; error.upstreamOutage = true }
    throw error
  }
  return response
}
const fetchText = async (url, options) => { const r = await request(url, options); return { text: await r.text(), finalUrl: r.url } }
const fetchJson = async (url, options) => (await request(url, options)).json()
const document = (response, url) => typeof response === 'string' ? { text: response, finalUrl: url } : response
const headers = { Accept: 'application/json,text/plain,*/*', 'User-Agent': 'Mozilla/5.0' }

const recruitingHost = /(?:^|\.)(?:myworkdayjobs\.com|myworkdaysite\.com|greenhouse\.io|lever\.co|ashbyhq\.com|smartrecruiters\.com|icims\.com|taleo\.net|oraclecloud\.com|workable\.com|zohorecruit\.(?:com|in)|successfactors\.(?:com|eu)|bamboohr\.com|applytojob\.com|jobvite\.com|recruitee\.com|teamtailor\.com|freshteam\.com|careers-page\.com|darwinbox\.(?:com|in)|avature\.net|dayforcehcm\.com)$/i
const recruitingLabel = /\b(?:careers?|jobs?|openings?|opportunities|hiring|recruit(?:ment|ing)?|workday|greenhouse|ashby|lever)\b/i
const literalUrls = value => [...String(value || '').replaceAll('\\/', '/').matchAll(/https?:\/\/[^\s"'<>`\\)]+/g)].map(match => match[0])
const additionalNativeScopes = (html, baseUrl, clientText = '') => {
  // The active tree excludes templates, inert ancestors, hidden attributes and
  // raw iframe fallback. CSS-only ambiguity remains conservative scope evidence.
  const document = readNativeDocument(html), scopes = []
  const add = (kind, value, label = '') => {
    let url
    try { url = new URL(value, baseUrl) } catch { return }
    if (!['https:', 'http:'].includes(url.protocol)) return
    const boundOrigin = url.origin === CAREERS_URL || url.origin === API_URL
    const knownOfficial = url.origin === 'https://www.persistent.com' && /^\/careers\/?$/.test(url.pathname)
    const boundRoute = boundOrigin && (/^\/(?:explore-opportunities\/?|jobview\/[^/]+)?$/.test(url.pathname) || kind === 'script')
    if (kind === 'iframe' || recruitingHost.test(url.hostname)
      || (!knownOfficial && !boundRoute && recruitingLabel.test(`${url.pathname} ${label}`))) scopes.push({ kind, url: url.href })
  }
  for (const node of document.nodes(node => node.tag === 'a' && Boolean(node.attrs.href))) add('anchor', node.attrs.href, document.text(node))
  for (const node of document.nodes(node => node.tag === 'script')) {
    if (node.attrs.src) add('script', node.attrs.src)
    else for (const url of literalUrls(node.raw)) if (recruitingHost.test(new URL(url).hostname)) add('inline-script', url)
  }
  const frames = node => {
    if (node.activeFrame) {
      if (Object.hasOwn(node.attrs, 'srcdoc') || !norm(node.attrs.src)) scopes.push({ kind: 'iframe', url: null, reason: 'opaque-active-frame-scope' })
      else add('iframe', node.attrs.src)
      return
    }
    if (node.inert) return
    for (const child of node.children || []) if (typeof child !== 'string') frames(child)
  }
  const root = document.nodes(node => node.tag === 'root')[0]
  if (root) frames(root)
  for (const url of literalUrls(clientText)) if (recruitingHost.test(new URL(url).hostname)) add('client-script', url)
  return [...new Map(scopes.map(scope => [JSON.stringify(scope), scope])).values()]
}

export const verifyPersistentBinding = async ({ fetchTextImpl, fetchJsonImpl, signal }) => {
  abort(signal)
  const official = document(await fetchTextImpl(OFFICIAL_URL, { signal }), OFFICIAL_URL)
  const officialFinal = new URL(official.finalUrl)
  if (officialFinal.hostname !== DOMAIN && !(officialFinal.hostname === 'www.persistent.com' && /href=["']https:\/\/careers\.persistent\.com(?:\/|["'])/i.test(official.text))) throw contractError('official employer handoff missing')
  const shell = officialFinal.hostname === DOMAIN ? official : document(await fetchTextImpl(`${CAREERS_URL}/explore-opportunities`, { signal }), CAREERS_URL)
  if (!/Careers at Persistent\s*\|\s*Persistent Systems/i.test(shell.text)) throw contractError('native shell employer identity missing')
  const mainScripts = readNativeDocument(shell.text).nodes(node => node.tag === 'script' && !node.inert
    && /(?:^|\/)main(?:\.[a-f0-9]+|-[A-Z0-9]{8})\.js$/.test(node.attrs.src || '')
    && [undefined, 'module', 'text/javascript'].includes(node.attrs.type))
  if (mainScripts.length !== 1) throw contractError('native main client missing or ambiguous')
  const mainSrc = mainScripts[0].attrs.src
  const mainUrl = new URL(mainSrc, shell.finalUrl).href
  if (new URL(mainUrl).origin !== CAREERS_URL) throw contractError('untrusted native client origin')
  const client = document(await fetchTextImpl(mainUrl, { signal }), mainUrl)
  if (new URL(client.finalUrl).origin !== CAREERS_URL) throw contractError('native client redirected outside employer')
  const matches = [...client.text.matchAll(/\{COMPANYID:"([A-Za-z0-9+/=]+)",COMPANYURL:"([A-Za-z0-9+/=]+)",DOMAIN:"([^"]+)",APIENDPOINT:"([^"]+)",APIENDPOINTNEW:"([^"]+)",JOBSHAREURL:"([^"]+)"\}/g)]
  if (matches.length !== 1) throw contractError('ambiguous or missing native account binding')
  const [, encodedCompanyId, companyUrl, domain, api, apiNew] = matches[0]
  const companyId = Buffer.from(encodedCompanyId, 'base64').toString('utf8')
  if (!/^\d+$/.test(companyId) || domain !== DOMAIN || api !== `${API_URL}/` || apiNew !== `${API_URL}/`
    || !Buffer.from(companyUrl, 'base64').toString('utf8').startsWith(`${DOMAIN}/`)
    || !client.text.includes('v1:"jobs/search"') || !client.text.includes('getJobData:"jobs-service/v1/jobs/careersite"')
    || !client.text.includes('getReqFieldsForCareersSite:"requisition_service/getReqFieldsForCareersSite"')
    || !client.text.includes('jobData.jobConfigurationData["Posted On"]')) throw contractError('untrusted endpoint or unsupported native contract binding')
  // The declared renderer displays the listing's canonical location and the
  // configured own-detail attributes. The management field is absent from this
  // client. Keep it as audit metadata, and require review if that contract changes.
  if (!/\w+\.job\._source\.location\b/.test(client.text)
    || !/"innerHTML",\w+\.jobData\.jobConfigurationData\[\w+\]/.test(client.text)
    || !/Object\.keys\(this\.jobDetails\.jobConfigurationData\)/.test(client.text)
    || client.text.includes('locationDisplayForManageJobs')) throw contractError('unsupported public location renderer contract')
  const config = await fetchJsonImpl(`${API_URL}/data-service/v2/company/${companyId}/careersite-configurations`, { signal, headers })
  const company = config?.reponseObject?.company
  if (config.responseStatus !== 'SUCCESS' || String(company?.id) !== companyId || company?.companyName !== 'Persistent Systems'
    || company.domainName !== DOMAIN || company.careerSiteUrl !== DOMAIN || new URL(company.website).hostname !== 'www.persistent.com') throw contractError('current company configuration employer identity mismatch')
  return { companyId, encodedCompanyId, domain, companyName: company.companyName, officialUrl: OFFICIAL_URL,
    publicLocationRenderer: { listingField: '_source.location', configuredDetailFields: 'jobConfigurationData',
      administrativeField: 'locationDisplayForManageJobs', administrativeFieldRendered: false },
    officialFinalUrl: official.finalUrl, mainUrl, additionalScopes: [...new Map([...additionalNativeScopes(official.text, official.finalUrl), ...additionalNativeScopes(shell.text, shell.finalUrl, client.text)].map(scope => [JSON.stringify(scope), scope])).values()], clientSha256: sha(client.text), configurationSha256: sha(JSON.stringify(config)), nativeShellSha256: sha(shell.text) }
}

const nativeSnapshot = row => ({ id: row.id, jobCode: row.jobCode, companyId: row.companyId, jobUrl: row.jobUrl,
  jobTitle: row.jobTitle, referenceNumber: row.referenceNumber, text1: row.text1, jobLocationRecord: row.jobLocationRecord,
  country: row.country,
  status: row.status, displayStatus: row.displayStatus, location: row.location, locationDisplayForManageJobs: row.locationDisplayForManageJobs,
  modifiedDate: row.modifiedDate, startDate: row.startDate, endtDate: row.endtDate })
const publicSnapshot = row => {
  const snapshot = nativeSnapshot(row)
  delete snapshot.locationDisplayForManageJobs
  return snapshot
}
const listingVersion = row => JSON.stringify(publicSnapshot(row))
const manifest = rows => rows.map(publicSnapshot).sort((a, b) => String(a.id).localeCompare(String(b.id)))
const sameRoster = (before, after) => before.enumerationComplete && after.enumerationComplete
  && before.hash === after.hash && before.reportedTotal === after.reportedTotal
  && before.indiaFacetCount === after.indiaFacetCount
const formData = payload => { const f = new FormData(); for (const [key, value] of Object.entries(payload)) f.append(key, value); return f }
const readInventory = async ({ binding, fetchJsonImpl, signal, collectionExpired = () => false }) => {
  const rows = [], seen = new Set(), reasons = []
  let offset = 0, pages = 0, reportedTotal = null, indiaFacetCount = null, pageSize = null, publicFailure = null, enumerationComplete = true
  while (true) {
    let payload
    try {
      abort(signal)
      payload = await fetchJsonImpl(SEARCH_URL, { method: 'POST', headers, body: formData(buildSearchPayload({ offset, companyId: binding.encodedCompanyId })), signal })
    } catch (error) {
      enumerationComplete = false
      if (collectionExpired()) reasons.push('native-collection-budget-exhausted')
      else {
        abort(signal)
        publicFailure = publicFailureStatus(error)
        reasons.push(`native-listing-request-unavailable:${String(error.message).slice(0, 160)}`)
      }
      break
    }
    let pageRows, summary
    try {
      pageRows = sourceRows(payload)
      summary = extractPaginationSummary(payload, { currentOffset: offset })
      const config = payload.data.facetedSearchConfig
      if (String(config.companyId) !== binding.companyId || config.domain !== DOMAIN || config.facetsMapping?.Location !== 'text1') {
        throw contractError('listing response account/country configuration mismatch')
      }
    } catch (error) {
      enumerationComplete = false
      reasons.push(`native-listing-response-unqualified:${String(error.message).slice(0, 160)}`)
      break
    }
    pages++
    if (reportedTotal !== null && reportedTotal !== summary.totalCount) { enumerationComplete = false; reasons.push('native-total-changed-during-pagination') }
    reportedTotal ??= summary.totalCount
    pageSize ??= summary.pageSize
    const countryFacet = payload.data.facets?.Location
    const completeCountryFacet = Array.isArray(countryFacet) && countryFacet.every(f => Number.isInteger(f.doc_count) && f.doc_count >= 0)
      && countryFacet.reduce((total, f) => total + f.doc_count, 0) === summary.totalCount
    const count = countryFacet?.find(f => f.key === 'India')?.doc_count ?? (completeCountryFacet ? 0 : null)
    if (!Number.isInteger(count) || count < 0) { if (summary.totalCount > 0) reasons.push('native-india-country-facet-count-missing') }
    else if (indiaFacetCount !== null && indiaFacetCount !== count) reasons.push('native-india-facet-changed-during-pagination')
    else indiaFacetCount = count
    let additions = 0
    for (const record of pageRows) {
      if (!record || String(record.companyId) !== binding.companyId || !Number.isInteger(record.id) || !norm(record.jobCode) || !/^[a-zA-Z0-9._~-]+$/.test(record.jobUrl || '')) { enumerationComplete = false; reasons.push('native-listing-identity-fields-missing-or-invalid'); continue }
      if (seen.has(record.id)) { enumerationComplete = false; reasons.push('native-listing-id-repeated'); continue }
      seen.add(record.id); additions++; rows.push(record)
    }
    if (!summary.hasNext) break
    if (!additions || pageRows.length !== summary.pageSize || rows.length >= summary.totalCount) { enumerationComplete = false; reasons.push('native-pagination-did-not-reconcile'); break }
    offset = summary.nextOffset
  }
  if (rows.length !== reportedTotal) { enumerationComplete = false; reasons.push('native-total-distinct-id-count-mismatch') }
  const indiaBrowseRows = rows.filter(row => countryCode(row.text1) === 'IN').length
  if (indiaFacetCount !== null && indiaFacetCount !== indiaBrowseRows) reasons.push('native-india-facet-distinct-count-mismatch')
  // Country-facet reconciliation is separate from whether every native ID was
  // read. A scope gap must not hide a role absent from complete closing pages.
  return { rows, reasons, reportedTotal, indiaFacetCount, pages, pageSize, publicFailure, enumerationComplete: enumerationComplete && pages > 0 }
}
const matchesDetail = (detail, listing, binding) => String(detail?.id) === String(listing.id)
  && String(detail?.jobCode) === String(listing.jobCode) && String(detail?.companyId) === binding.companyId
  && detail?.jobUrl === listing.jobUrl && norm(detail?.jobTitle) === norm(listing.jobTitle)
  && norm(detail?.referenceNumber) === norm(listing.referenceNumber)
  && norm(detail?.location) === norm(listing.location)

const matchesNativeGeography = (detail, record) => {
  const fields = detail?.jobConfigurationData || {}
  const canonical = norm(detail?.location)
  if (canonical !== norm(record.location)) return false
  const displayed = Object.hasOwn(fields, 'Location') ? plain(fields.Location) : null
  if (Object.hasOwn(fields, 'Location') && !displayed) return false
  const label = value => norm(value)?.normalize('NFC').toLowerCase()
  const offices = record.jobLocationRecord
  if (!Array.isArray(offices) || !offices.length || offices.some(office => {
    if (!office || typeof office !== 'object' || Array.isArray(office)
      || String(office.jobId) !== String(record.id) || String(office.companyId) !== String(record.companyId)
      || !countryCode(office.country)
      || ['city', 'state', 'location', 'formattedLocation'].some(key => office[key] != null && typeof office[key] !== 'string')) return true
    const country = countryCode(office.country)
    for (const location of [office.location, office.formattedLocation].filter(value => norm(value))) {
      const suppliedCountry = countryCode(location.split(',').at(-1))
      if (suppliedCountry && suppliedCountry !== country) return true
    }
    const formatted = csv(office.formattedLocation)
    if (formatted.length && countryCode(formatted.at(-1))) {
      const prefix = formatted.slice(0, -1), city = label(office.city), state = label(office.state)
      if (city && label(prefix[0]) !== city || state && prefix.length > (city ? 1 : 0)
        && label(prefix[city ? 1 : 0]) !== state) return true
    }
    return false
  })) return false
  const boundDisplay = value => typeof value === 'string' && value.split(/[;|/]/).every(component => {
    const candidate = label(component)
    return candidate && offices.some(office => {
      const city = label(office.city)
      // The publisher may supply a second city spelling inside this same
      // role-bound office, then display that spelling without its suffix.
      // Accept it only when its explicit state and country match the office.
      const nativeParts = csv(office.location)
      const nativeCityAlias = city && norm(office.state) && nativeParts.length === 3
        && label(nativeParts[1]) === label(office.state)
        && countryCode(nativeParts[2]) === countryCode(office.country) ? label(nativeParts[0]) : null
      return city && candidate === city || !city && candidate === label(office.state)
        || nativeCityAlias && candidate === nativeCityAlias
        || [office.location, office.formattedLocation].some(location => candidate === label(location))
    })
  })
  // Check every location actually bound by the current public renderer. Blank
  // displays may use the explicit same-role, same-employer offices above; that
  // typed source is retained as provenance, never described as displayed text.
  // Management-only metadata is preserved in audit and does not supply a city.
  return [canonical, displayed]
    .filter(value => value != null && value !== '').every(boundDisplay)
}

export const createPersistentScraper = ({ fetchJsonImpl = fetchJson, fetchTextImpl = fetchText, maxJobs = null, maxPages = null, requestIntervalMs = 1000, collectionBudgetMs = DEFAULT_COLLECTION_BUDGET_MS } = {}) => ({
  async run(options = {}) {
    const callerSignal = options.signal
    abort(callerSignal)
    const budgetMs = options.collectionBudgetMs ?? collectionBudgetMs
    if (!Number.isSafeInteger(budgetMs) || budgetMs <= 0 || budgetMs > DEFAULT_COLLECTION_BUDGET_MS) throw new TypeError('Invalid Persistent collection budget')
    const startedAt = Date.now(), controller = new AbortController()
    const timeout = Object.assign(new Error('Persistent native collection budget exhausted'), {
      code: 'PERSISTENT_COLLECTION_TIMEOUT', softFailure: true, failureKind: 'coverage_gap', abortRetries: true,
    })
    const timer = setTimeout(() => controller.abort(timeout), budgetMs)
    const signal = callerSignal ? AbortSignal.any([callerSignal, controller.signal]) : controller.signal
    const collectionExpired = () => { abort(callerSignal); return controller.signal.aborted }
    try {
      // A single worker and shared request spacing avoid burst traffic. No public
      // numerical rate limit is claimed, and denials never trigger retries.
      const interval = options.requestIntervalMs ?? requestIntervalMs
      let nextRequestAt = 0
      const pacedFetchJson = async (url, requestOptions = {}) => {
        const delay = Math.max(0, nextRequestAt - Date.now())
        if (delay) await waitForRequestSlot(delay, undefined, { signal })
        abort(signal)
        nextRequestAt = Date.now() + (Number.isFinite(interval) && interval >= 0 ? interval : 1000)
        return readNativeWithSignal(() => fetchJsonImpl(url, { ...requestOptions, signal }), signal)
      }
      const boundedFetchText = (url, requestOptions = {}) => readNativeWithSignal(() => fetchTextImpl(url, { ...requestOptions, signal }), signal)
      let binding
      try {
        binding = await verifyPersistentBinding({ fetchTextImpl: boundedFetchText, fetchJsonImpl: pacedFetchJson, signal })
      } catch (error) {
        if (!collectionExpired()) throw error
        // A deadline before binding validates any listing/detail cannot certify
        // the employer inventory as empty.
        return attachInventoryEvidence([], { status: 'coverage-gap', surface: `${CAREERS_URL}/explore-opportunities`,
          firstParty: false, listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 0, reportedTotal: null, indiaFacetCount: null,
          verifiedAt: new Date().toISOString(), reason: 'native-collection-budget-exhausted;native-employer-binding-incomplete' })
      }
      let publicFailure = null
      const captureInventory = async phase => {
        const atDeadline = collectionExpired()
        const inventory = publicFailure || atDeadline
          ? {
            rows: [], reasons: [`native-${phase}-not-read-${publicFailure ? 'public-access-unavailable' : 'collection-budget-exhausted'}`],
            pages: 0, reportedTotal: null, indiaFacetCount: null, enumerationComplete: false,
          }
          : await readInventory({ binding, fetchJsonImpl: pacedFetchJson, signal, collectionExpired })
        publicFailure ||= inventory.publicFailure ?? null
        return {
          ...inventory,
          versions: new Map(inventory.rows.map(row => [String(row.id), listingVersion(row)])),
          hash: sha(JSON.stringify(manifest(inventory.rows))),
        }
      }

      const retained = new Map(), foreignWorksites = new Map(), missingDescriptions = new Map()
      const detailGaps = new Map(), attemptedVersions = new Map()
      let detailsFetched = 0, detailBodiesFetched = 0, requisitionBodiesFetched = 0, completeDetails = 0, failedDetails = 0, detailsSkippedCountryUnresolved = 0, detailsSkippedForeign = 0
      let facetConflictDetailsFetched = 0, foreignFacetConflictDetailsFetched = 0
      const verifyDetails = async (rows, { rechecking = false } = {}) => {
        for (const record of rows) {
          if (publicFailure || collectionExpired()) break
          const id = String(record.id), country = classifyPersistentCountry(record)
          const mismatchedWorksite = worksiteOutsideFacet(record, country)
          const indiaWorksite = mismatchedWorksite?.india ? mismatchedWorksite : null
          const foreignWorksite = mismatchedWorksite && !mismatchedWorksite.india ? mismatchedWorksite : null
          if (!country.known && !mismatchedWorksite) { detailsSkippedCountryUnresolved++; continue }
          // Explicitly foreign roles remain in both complete listing manifests.
          // Their own criteria are not part of the configured India inventory.
          if (!country.india && !mismatchedWorksite) { detailsSkippedForeign++; continue }
          const recordVersion = listingVersion(record)
          if (rechecking && (record.status !== 1 || record.displayStatus !== 'Open')) {
            detailGaps.set(id, { version: recordVersion, reason: `native-listed-role-not-open:${id}` })
            continue
          }
          try {
            abort(signal)
            detailsFetched++
            attemptedVersions.set(id, recordVersion)
            if (indiaWorksite) facetConflictDetailsFetched++
            if (foreignWorksite) foreignFacetConflictDetailsFetched++
            const payload = await pacedFetchJson(DETAIL_URL, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, signal,
              body: JSON.stringify({ jobUrl: record.jobUrl, externalSource: 'CareerSite', campusUrl: 'empty', companyId: binding.companyId, jobId: record.id }) })
            detailBodiesFetched++
            if (!matchesDetail(payload, record, binding) || payload.status !== 1 || record.status !== 1 || record.displayStatus !== 'Open') throw contractError(`listing-detail-identity-or-status-mismatch:${record.id}`)
            if (rechecking && record.modifiedDate != null && norm(payload.modifiedDate) !== norm(record.modifiedDate)) {
              throw contractError(`listing-detail-revision-mismatch:${id}`)
            }
            if (!matchesNativeGeography(payload, record)) throw contractError(`displayed-native-geography-or-location-mismatch:${record.id}`)
            if (indiaWorksite && !worksiteCountryCodes(plain(payload.jobConfigurationData?.Location)).includes('IN')) {
              throw contractError(`own-visible-india-worksite-unconfirmed:${record.id}`)
            }
            if (norm(payload.careersiteRedirectionUrl)) throw contractError(`unresolved-native-detail-redirection:${record.id}`)
            if (foreignWorksite) {
              const displayed = plain(payload.jobConfigurationData?.Location)
              if (!displayed) throw contractError(`own-visible-foreign-worksite-unconfirmed:${record.id}`)
              foreignWorksites.set(id, {
                id, listing: nativeSnapshot(record), displayed,
                country: foreignWorksite.countries[0], facet: foreignWorksite.facetCountry,
              })
              continue
            }
            const req = await pacedFetchJson(`${API_URL}/requisition_service/getReqFieldsForCareersSite/${record.id}/${binding.companyId}`, { signal, headers })
            requisitionBodiesFetched++
            const extra = req?.reponseObject?.customDetails
            if (req.responseStatus !== 'SUCCESS' || !extra || typeof extra !== 'object' || Array.isArray(extra)
              || Object.values(extra).some(value => value != null && !['string', 'number', 'boolean'].includes(typeof value))) throw contractError(`native-requisition-fields-missing:${record.id}`)
            const sourceCountryEvidence = indiaWorksite ? { ...indiaWorksite, facetDisagreesWithVerifiedWorksite: true } : country
            const listing = listingJob(record, sourceCountryEvidence), detail = extractJobDetail(payload, listing, extra)
            if (detail.sourceNativeExpired || detail.sourceNativeExpiryUnresolved) throw contractError(`native-expiry-expired-or-unresolved:${record.id}`)
            if (!detail.sourceDetailComplete) {
              // Both description fields can be empty on an otherwise verified
              // active role. The publisher also uses the literal "placeholder".
              // Supplied descriptions that disagree leave the detail unqualified.
              if ([payload.jobConfigurationData?.Description, payload.longDescription].some(sourceDescription =>
                plain(sourceDescription)?.toLowerCase() !== 'placeholder'
                && hasSourceDescription({ sourceDescription: sourceDescription ?? '' }))) {
                throw contractError(`full-visible-description-missing:${record.id}`)
              }
              Object.assign(detail, { jobDescription: null, sourceDescription: null, jobDescriptionHtml: null,
                sourceDetailStatus: 'missing-description', sourceDetailFailureKind: 'missing-description', preserveExistingSourceContent: true })
            } else {
              completeDetails++
            }
            const job = { ...detail, source: 'persistent', link: detail.sourceUrl,
              sourceNativeListing: nativeSnapshot(record), sourceNativeBinding: binding, scrapedAt: new Date().toISOString() }
            retained.set(id, job)
            if (!job.sourceDetailComplete) missingDescriptions.set(id, job)
          } catch (error) {
            if (collectionExpired()) { failedDetails++; break }
            abort(signal)
            failedDetails++
            publicFailure ||= publicFailureStatus(error)
            detailGaps.set(id, {
              version: recordVersion, reason: `native-detail-unresolved:${id}:${String(error.message).slice(0, 160)}`,
            })
          }
        }
      }

      const initial = await captureInventory('opening')
      await verifyDetails(initial.rows)
      const verifiedPostingIds = new Set(retained.keys())
      const firstClosing = await captureInventory('closing')
      const recheckedIds = new Set()
      let reconciliation = null
      let closing = firstClosing
      if (initial.enumerationComplete && firstClosing.enumerationComplete && !sameRoster(initial, firstClosing)
        && !publicFailure && !collectionExpired()) {
        // Requalify changed versions once, then read the roster again before
        // using those details. The original deadline and request pace apply.
        const changed = firstClosing.rows.filter(row => firstClosing.versions.get(String(row.id)) !== initial.versions.get(String(row.id)))
        const removed = [...initial.versions.keys()].filter(id => !firstClosing.versions.has(id))
        const newIds = changed.filter(row => !initial.versions.has(String(row.id))).length
        for (const row of changed) recheckedIds.add(String(row.id))
        for (const id of [...removed, ...recheckedIds]) {
          retained.delete(id)
          missingDescriptions.delete(id)
          foreignWorksites.delete(id)
          detailGaps.delete(id)
        }
        const readsBefore = detailsFetched
        await verifyDetails(changed, { rechecking: true })
        closing = await captureInventory('reconciliation')
        reconciliation = {
          changedPostings: changed.length - newIds, newPostings: newIds, removedPostings: removed.length,
          detailRequests: detailsFetched - readsBefore, confirmationPages: closing.pages,
          firstClosingManifestSha256: firstClosing.hash,
        }
      }

      const collectionBudgetExhausted = collectionExpired()
      const roster = closing.enumerationComplete ? closing : firstClosing.enumerationComplete ? firstClosing : initial
      const reasons = [...(reconciliation ? firstClosing.reasons : initial.reasons), ...closing.reasons]
      if (binding.additionalScopes.length) reasons.push('additional-employer-recruiting-scope-unaccounted')
      if (publicFailure) reasons.push(`native-public-access-unavailable:HTTP ${publicFailure}`)
      if (collectionBudgetExhausted) reasons.push('native-collection-budget-exhausted')
      const stable = sameRoster(reconciliation ? firstClosing : initial, closing)
      if (!stable) reasons.push('native-closing-ids-count-countries-status-or-content-changed')
      const presentVersion = (id, version) => roster.versions.get(id) === version
        && (!closing.versions.has(id) || closing.versions.get(id) === version)
      for (const [id, gap] of detailGaps) {
        if (presentVersion(id, gap.version)) reasons.push(gap.reason)
      }
      const closingReadComplete = closing.enumerationComplete
      const currentNativeRole = job => presentVersion(job.nativePostingId, listingVersion(job.sourceNativeListing))
        && (closingReadComplete || (!job.sourceCountryEvidence.facetDisagreesWithVerifiedWorksite && !recheckedIds.has(job.nativePostingId)))
      const currentJobs = roster.rows.flatMap((row, index) => {
        const job = retained.get(String(row.id))
        // A role without a description needs a stable public closing roster.
        return job && (job.sourceDetailComplete || stable) && currentNativeRole(job) ? [{ index, job }] : []
      })
      const indiaRecordsRecoveredFromFacetConflict = currentJobs.filter(({ job }) => job.sourceCountryEvidence.facetDisagreesWithVerifiedWorksite).length
      const foreignWorksitesReconciled = [...foreignWorksites.values()].filter(({ id, listing }) =>
        closingReadComplete && presentVersion(id, listingVersion(listing)))
        .map(({ id, country, facet, displayed }) => ({ id, country, facet, displayed }))
      const listingCountries = roster.rows.map(classifyPersistentCountry)
      const unknownCountries = listingCountries.filter(country => !country.known).length
        - indiaRecordsRecoveredFromFacetConflict - foreignWorksitesReconciled.length
      const indiaRecords = listingCountries.filter(country => country.known && country.india).length + indiaRecordsRecoveredFromFacetConflict
      if (unknownCountries) reasons.push('native-country-authority-unknown-or-conflicting')
      if (currentJobs.length !== indiaRecords) reasons.push('native-india-vacancies-not-fully-verified')
      const jobCap = options.maxJobs ?? maxJobs, pageCap = options.maxPages ?? maxPages
      const selected = currentJobs.filter(({ index }) => !Number.isInteger(pageCap) || pageCap < 1 || index < pageCap * roster.pageSize)
        .slice(0, Number.isInteger(jobCap) && jobCap >= 0 ? jobCap : undefined)
      if (selected.length < currentJobs.length) reasons.push('caller-result-cap-after-full-enumeration-and-details')
      const complete = reasons.length === 0
      const nativeIndiaFacetCount = roster.indiaFacetCount ?? (stable && roster.reportedTotal === 0 ? 0 : null)
      const indiaFacetCount = complete ? indiaRecords : nativeIndiaFacetCount
      const unattempted = roster.rows.filter(row => attemptedVersions.get(String(row.id)) !== roster.versions.get(String(row.id)))
      for (const id of retained.keys()) verifiedPostingIds.add(id)
      const proof = { source: 'persistent', lifecycleCleanupAllowed: false,
        reportedTotal: roster.reportedTotal, indiaFacetCount, nativeIndiaFacetCount, distinctIds: roster.rows.length,
        configuredIndiaRosterComplete: complete,
        collectionBudgetMs: budgetMs, collectionBudgetExhausted, collectionElapsedMs: Math.max(0, Date.now() - startedAt), detailsSkippedCountryUnresolved, detailsSkippedForeign,
        indiaRecords, unknownCountries, nonIndia: roster.rows.length - indiaRecords,
        foreignRecords: listingCountries.filter(country => country.known && !country.india).length + foreignWorksitesReconciled.length,
        indiaRecordsRecoveredFromFacetConflict, facetConflictDetailsFetched, foreignFacetConflictDetailsFetched, foreignWorksitesReconciled,
        indiaDetailsUnattempted: unattempted.map(classifyPersistentCountry).filter(country => country.known && country.india).length,
        pagesFetched: initial.pages + firstClosing.pages + (reconciliation?.confirmationPages ?? 0),
        detailsFetched, detailBodiesFetched, requisitionBodiesFetched, detailsUnattempted: unattempted.length,
        completeDetails, failedDetails, publicFailureStatus: publicFailure,
        initialEnumerationComplete: initial.enumerationComplete, closingEnumerationComplete: closingReadComplete,
        closingStable: stable, droppedStaleClosingRows: verifiedPostingIds.size - currentJobs.length,
        returnedPartialIndiaRecords: selected.filter(({ job }) => !job.sourceDetailComplete).length,
        ...(reconciliation ? { rosterReconciliation: {
          ...reconciliation, verifiedIndiaPostings: currentJobs.filter(({ job }) => recheckedIds.has(job.nativePostingId)).length,
        } } : {}),
        verifiedIndiaPostingsMissingDescriptions: [...missingDescriptions.values()].filter(currentNativeRole)
          .map(({ nativePostingId, title, country, sourceUrl, sourceDetailStatus }) =>
            ({ nativePostingId, title, country, sourceUrl, sourceDetailStatus, closingReconciled: closingReadComplete })),
        initialManifestSha256: initial.hash, closingManifestSha256: closing.hash, reasons: [...new Set(reasons)], returned: selected.length }
      const now = new Date().toISOString()
      const jobs = selected.map(({ job }) => ({ ...job, sourceNativeInventory: proof,
        sourceEnumerationComplete: stable,
        sourceScopeComplete: complete, sourceListingComplete: complete, lifecycleCleanupAllowed: false }))
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: proof, configurable: true })
      return attachInventoryEvidence(jobs, {
        status: complete ? (roster.rows.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap', surface: `${CAREERS_URL}/explore-opportunities`,
        firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false, pagesFetched: proof.pagesFetched, reportedTotal: roster.reportedTotal,
        indiaFacetCount, verifiedAt: now,
        reason: complete ? 'The paired public rosters reconciled with all verified India worksites.'
          + (proof.returnedPartialIndiaRecords ? ` The publisher omitted role descriptions for ${proof.returnedPartialIndiaRecords} of those vacancies.` : '')
          : [...new Set(reasons)].join('; '),
      })
    } finally { clearTimeout(timer); controller.abort() }
  },
})
export const run = async (options = {}) => createPersistentScraper(options).run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, 'persistent')
}
