import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { SRM_TECHNOLOGIES_PVT_LTD_CATALOG as catalog } from './catalog.js'

const scopeHold = { sourceScopeComplete: false, lifecycleCleanupAllowed: false }
const blockStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const rosterFields = ['id', 'Posting_Title', 'City', 'Country', 'Publish', 'Is_Locked', 'Job_Type', 'Industry']
const identityFields = ['id', 'Posting_Title', 'Publish', 'Is_Locked', 'Job_Type', 'Industry']
const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const gap = message => Object.assign(new Error('SRM Technologies ' + message), {
  ...scopeHold, failureKind: 'coverage_gap', softFailure: true, abortRetries: true,
})

function hidden(doc, id) {
  const fields = doc.nodes(node => node.tag === 'input' && node.attrs.type === 'hidden' && node.attrs.id === id)
  if (fields.length !== 1) throw gap('missing or ambiguous native ' + id)
  try { return JSON.parse(fields[0].attrs.value) } catch { throw gap('invalid native ' + id) }
}

export function hasCurrentSrmHomepageHandoff(html) {
  const doc = readVisibleNativeDocument(html, { strict: true })
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const titles = activeHead(html).titles
  const handoff = doc.nodes(node => node.tag === 'a' && node.attrs.href === catalog.careersPortalUrl
    && /^(?:View Open Roles|Open Positions)$/.test(doc.text(node)))
  return titles.length === 1 && /^SRM Tech\s*\|/.test(titles[0])
    && canonical.length === 1 && canonical[0].attrs.href === catalog.companyCareerPage && handoff.length === 1
}

function boardRecords(html) {
  const doc = readNativeDocument(html)
  const titles = activeHead(html).titles
  const meta = hidden(doc, 'meta'), organization = meta?.org_info, modules = hidden(doc, 'moduleMeta')
  if (titles.length !== 1 || titles[0] !== 'Careers | Job Opportunities | SRM Technologies'
    || meta?.list_url !== catalog.careersPortalUrl || meta.page_id !== '664168000000402151'
    || meta.page_name !== 'Careers' || meta.source !== 'CareerSite' || meta.employee_portal !== false
    || organization?.id !== '664168000000402005' || organization.company_name !== 'SRM Technologies'
    || organization.website !== 'www.srmtech.com' || organization.type !== 'internal' || organization.hide_company_name !== false
    || !Array.isArray(modules) || modules.filter(module => module?.api_name === 'Job_Openings').length !== 1) {
    throw gap('public Zoho employer or CareerSite identity changed')
  }
  return indexRows(hidden(doc, 'jobs'))
}

function indexRows(rows) {
  if (!Array.isArray(rows) || rows.length > 250) throw gap('native roster rows or bounds changed')
  const byId = new Map()
  for (const row of rows) {
    if (typeof row?.id !== 'string' || !/^\d{12,25}$/.test(row.id) || !clean(row.Posting_Title)
      || ['City', 'Country'].some(field => row[field] != null && typeof row[field] !== 'string')
      || typeof row.Publish !== 'boolean' || typeof row.Is_Locked !== 'boolean' || byId.has(row.id)) {
      throw gap('missing or repeated native roster identity')
    }
    byId.set(row.id, row)
  }
  return byId
}

function roleUrl(row) {
  const board = new URL(catalog.careersPortalUrl)
  let url
  try { url = new URL(row.$url) } catch { throw gap('declared public role URL is malformed') }
  const prefix = `${board.pathname}/${row.id}/`
  const slug = url.pathname.slice(prefix.length)
  if (url.origin !== board.origin || url.username || url.password || url.hash || !url.pathname.startsWith(prefix)
    || !slug || slug.includes('/') || url.search !== '?source=CareerSite') throw gap('declared public role URL is outside the exact employer roster')
  return url.href
}

function reconcileRows(board, payload) {
  if (payload?.code !== 'success' || payload.info?.page_name !== 'Careers' || payload.error || payload.errors?.length) {
    throw gap('public Zoho roster envelope changed')
  }
  const rows = indexRows(payload.data)
  if (board.size !== rows.size || [...rows].some(([id, item]) => {
    const native = board.get(id)
    return !native || identityFields.some(field => clean(native[field]) !== clean(item[field]))
  })) throw gap('embedded and public roster identities disagree')
  const heldWorksites = []
  for (const row of rows.values()) {
    if (!row.Publish || row.Is_Locked) continue
    roleUrl(row)
    const native = board.get(row.id)
    if (clean(row.City) !== clean(native.City) || clean(row.Country) !== clean(native.Country) || !clean(row.Country)) {
      heldWorksites.push({ id: row.id, title: row.Posting_Title, embeddedCity: native.City || null,
        embeddedCountry: native.Country || null, apiCity: row.City || null, apiCountry: row.Country || null })
    }
  }
  const signature = JSON.stringify([...rows].sort(([left], [right]) => left.localeCompare(right))
    .map(([id, row]) => [...rosterFields.map(field => row[field]), row.$url, board.get(id).City, board.get(id).Country]))
  return { payload, rows, signature, heldWorksites }
}

function qualifyDetail(html, row, extractEmbeddedJobs) {
  const records = extractEmbeddedJobs(html), item = records[0]
  const titles = activeHead(html).titles
  if (records.length !== 1 || rosterFields.some(field => clean(item[field]) !== clean(row[field]))
    || titles.length !== 1 || !titles[0].startsWith('SRM Technologies - ') || !clean(titles[0]).includes(clean(row.Posting_Title))) {
    throw gap('public role detail identity, state or location disagrees with the roster')
  }
  const description = extractActiveDescription(item.Job_Description)
  if (!description || !/^\d{4}-\d{2}-\d{2}$/.test(item.Date_Opened ?? '')
    || Number.isNaN(Date.parse(item.Date_Opened)) || new Date(item.Date_Opened).toISOString().slice(0, 10) !== item.Date_Opened) {
    throw gap('public role description or posting date is incomplete')
  }
  return { item, description }
}

export async function runCurrentSrmInventory({ fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString(), maxJobs }, helpers) {
  const lifecycle = AbortSignal.any([AbortSignal.timeout(120000), ...(signal ? [signal] : [])])
  let requests = 0
  const read = async (url, json = false) => {
    lifecycle.throwIfAborted()
    requests += 1
    const packet = await boundedDeclaredPublicGet(url, { signal: lifecycle, timeoutMs: 15000,
      overflowError: gap('public response exceeded the body limit'),
      fetchImpl: (target, options) => fetchImpl(target, { ...options, credentials: 'omit',
        headers: { Accept: json ? 'application/json' : 'text/html,application/xhtml+xml' } }),
    })
    const response = { ...packet, headers: new Headers(packet.headers) }
    const text = Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
    if (packet.url !== url) throw gap('public route returned an unexpected response URL')
    const challenge = isHttpAccessChallenge(response)
      || /<title[^>]*>\s*(?:Just a moment|Access denied|Request unsuccessful|Attention required)|\b_?cf_chl_opt\b/i.test(text)
    if (challenge || blockStatuses.has(packet.status)) throw Object.assign(buildHttpError(response, url), {
      ...scopeHold, failureKind: 'blocked_or_access_denied', accessChallenge: challenge, softFailure: true, upstreamOutage: true, abortRetries: true,
    })
    if (packet.status !== 200) throw Object.assign(buildHttpError(response, url), scopeHold)
    if (!(json ? /^application\/json\b/i : /^text\/html\b/i).test(packet.headers['content-type'] ?? '')) throw gap('public response changed content type')
    if (!json) return text
    try { return JSON.parse(text) } catch { throw gap('public roster returned invalid JSON') }
  }
  const snapshot = async () => reconcileRows(boardRecords(await read(catalog.careersPortalUrl)), await read(catalog.careersApiUrl, true))
  if (!hasCurrentSrmHomepageHandoff(await read(catalog.companyCareerPage))) throw gap('homepage no longer declares the verified public board')
  const opening = await snapshot()
  const heldIds = new Set(opening.heldWorksites.map(row => row.id))
  const indiaRows = opening.payload.data.filter(row => row.Country === 'India' && row.Publish === true && row.Is_Locked === false && !heldIds.has(row.id))
  const observed = [...opening.rows.values()].filter(row => row.Publish && !row.Is_Locked).length
  const normal = new Map(helpers.extractIndiaJobs({ data: indiaRows }).map(job => [job.jobId, job]))
  const selected = maxJobs ? indiaRows.slice(0, maxJobs) : indiaRows
  const jobs = [], heldDetails = []
  for (const row of selected) {
    const html = await read(roleUrl(row))
    let detail
    try { detail = qualifyDetail(html, row, helpers.extractEmbeddedJobs) }
    catch (error) { heldDetails.push({ id: row.id, reason: error.message }); continue }
    const { item, description } = detail
    const original = normal.get(row.id)
    if (!original) { heldDetails.push({ id: row.id, reason: 'Native role normalization unavailable' }); continue }
    jobs.push({ ...original, ...scopeHold, source: catalog.source, link: original.sourceUrl,
      city: item.City || null, state: item.State || null, country: item.Country,
      location: [item.City, item.State, item.Country].filter(Boolean).join(', '),
      postingDate: item.Date_Opened, jobDescription: description, sourceDescription: description,
      experienceRequired: clean(item.Work_Experience) || null, publicExperienceChecked: true,
      remoteStatus: item.Remote_Job === true ? 'Remote' : original.remoteStatus,
      sourceEmployerVerified: true, sourceDetailComplete: true, sourceDescriptionComplete: true,
      sourceListingComplete: false, scrapedAt: now(),
    })
  }
  const closing = await snapshot()
  if (opening.signature !== closing.signature) throw gap('closing public roster identities or locations changed')
  attachSourceObservationEvidence(jobs, { source: catalog.source, recordKind: 'vacancy-rows', observedRecordCount: observed,
    observedVacancyCount: observed, companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    ...scopeHold, source: catalog.source, observedBoardCount: observed, observedIndiaCount: indiaRows.length,
    detailsRead: selected.length, qualifiedIndiaDetails: jobs.length, heldDetails, heldWorksites: opening.heldWorksites, closingRosterMatched: true,
    companyIndiaTotal: null, companyGlobalTotal: null,
  } })
  return attachInventoryEvidence(jobs, { status: jobs.length ? 'discovery-only' : 'coverage-gap', surface: catalog.careersPortalUrl,
    firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: requests,
    reportedTotal: null, indiaFacetCount: null, verifiedAt: now(), reason: 'srmtech-current-employer-board-and-role-details;company-scope-unverified',
  })
}
