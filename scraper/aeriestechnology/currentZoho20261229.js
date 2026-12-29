import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { parse } from 'acorn'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { readOriginalNativeCriteria } from '../../scraper-support/native-sources/currentNativeCriteria20261106.js'
import { readLiteralModel } from '../../scraper-support/native-sources/literalModel.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { CORPORATE } from './nativeContract.js'

export const AERIES_ZOHO_BOARD = 'https://careers.aeriestechnology.com/jobs/Careers'
export const AERIES_ZOHO_CLIENT = 'https://static.zohocdn.com/recruit/javascript/career-website-common.bc1cf3578d906185d8d91593cb9457d7.js'
export const AERIES_NATIVE_EMPLOYER = 'ATG Business Solutions Private Limited'
const CLIENT_SHA256 = '12ca4d9c431013a541e0aaac189317f345198214b6cee216bbd83c5397c6aeff'
const ORG_ID = '865365000000570328'
const PAGE_ID = '865365000000570405'
const SOURCE = 'aeriestechnology'
const MAX_ROWS = 100
const hash = (text) => createHash('sha256').update(text).digest('hex')
const fail = (message, details = {}) => Object.assign(new Error(`Aeries current Zoho: ${message}`), {
  abortRetries: true,
  failureKind: 'parser_or_contract_error',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  ...details,
})
const need = (condition, message) => {
  if (!condition) throw fail(message)
}

export const hasAeriesZohoHandoff = (html) => {
  const document = readNativeDocument(html)
  const { titles } = activeHead(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return titles.length === 1 && titles[0] === 'Careers - Aeries Technology'
    && canonicals.length === 1 && canonicals[0].attrs.href === CORPORATE
    && document.nodes(node => node.tag === 'base').length === 0
    && document.nodes(node => node.tag === 'a' && node.attrs.href === AERIES_ZOHO_BOARD)
      .some(node => document.text(node).toUpperCase() === 'EXPLORE CAREER OPPORTUNITIES')
}

const readHidden = (document, id) => {
  const fields = document.nodes(node => node.tag === 'input' && node.attrs.type === 'hidden' && node.attrs.id === id)
  need(fields.length === 1, `missing or ambiguous ${id} data`)
  return readLiteralModel(fields[0].attrs.value).value
}

export const hasAeriesZohoDetailUrl = (requested, canonical) => {
  const normalized = new URL(requested)
  normalized.pathname = normalized.pathname.replace(/-{2,}/g, '-')
  return canonical === requested || canonical === normalized.href
}

const requireMeta = (meta, url) => {
  const organization = meta?.org_info
  need(organization?.id === ORG_ID && organization.company_name === AERIES_NATIVE_EMPLOYER
    && organization.website === 'https://www.aeriestechnology.com/' && organization.type === 'internal'
    && organization.hide_company_name === false && meta.page_id === PAGE_ID && meta.list_url === AERIES_ZOHO_BOARD
    && meta.page_name === 'Careers' && meta.source === 'CareerSite' && meta.date_format === 'MM/dd/yyyy'
    && meta.employee_portal === false && meta.portal_user?.is_loggedin === false && !meta.external_url
    && (url === AERIES_ZOHO_BOARD ? !meta.detail_url : hasAeriesZohoDetailUrl(url, meta.detail_url)),
  'employer or exact public page identity changed')
}

const verifyClientDeclaration = (document) => {
  need(!document.nodes(node => node.tag === 'base').length, 'native base URL changed')
  const scripts = document.nodes(node => node.tag === 'script' && node.attrs.src === AERIES_ZOHO_CLIENT
    && !Object.hasOwn(node.attrs, 'nomodule') && node.attrs.type === 'text/javascript')
  need(scripts.length === 1, 'current public route program is missing or ambiguous')
}

const validRow = (row) => typeof row?.id === 'string' && /^\d{8,30}$/.test(row.id)
  && typeof row.Posting_Title === 'string' && Boolean(row.Posting_Title.trim())
  && typeof row.Publish === 'boolean' && typeof row.Is_Locked === 'boolean'
  && typeof row.Keep_on_Career_Site === 'boolean'
  && ['Country', 'City', 'State'].every(field => row[field] == null || typeof row[field] === 'string')

export const readAeriesZohoRoster = (html) => {
  const document = readNativeDocument(html)
  verifyClientDeclaration(document)
  need(activeHead(html).titles.includes('Jobs at PeoplePlus'), 'public portal title changed')
  const meta = readHidden(document, 'meta')
  requireMeta(meta, AERIES_ZOHO_BOARD)
  const rows = readHidden(document, 'jobs')
  need(Array.isArray(rows) && rows.length <= MAX_ROWS && rows.every(validRow)
    && new Set(rows.map(row => row.id)).size === rows.length, 'public roster identities changed')
  return rows
}

// The complete reviewed public program binds these exact role URLs to its
// active listing templates. This is the original getJobViewUrl slug pattern.
// eslint-disable-next-line no-useless-escape
const slug = (title) => encodeURIComponent(title.replace(/["\~`!@#$%^&\*\(\)=+\[\]\{\}\|:;<>\\\/,\.\?'\s]+/g, '-'))
export const aeriesZohoRoleUrl = (row) => `${AERIES_ZOHO_BOARD}/${row.id}/${slug(row.Posting_Title)}?source=CareerSite`

const literalProperties = (node) => {
  need(node?.type === 'ObjectExpression', 'detail metadata must be a literal object')
  const fields = new Map()
  for (const property of node.properties) {
    const name = property.key?.name ?? property.key?.value
    need(property.type === 'Property' && !property.computed && property.kind === 'init'
      && typeof name === 'string' && !fields.has(name), 'detail metadata keys changed')
    fields.set(name, property.value)
  }
  return fields
}

const pickLiterals = (fields, names) => Object.fromEntries(names.map(name => {
  const value = fields.get(name)
  need(!value || value.type === 'Literal', 'detail metadata values changed')
  return [name, value?.value]
}))

const detailMeta = (initializer) => {
  const values = literalProperties(initializer)
  return {
    ...pickLiterals(values, ['page_id', 'page_name', 'list_url', 'detail_url', 'source', 'date_format', 'employee_portal', 'external_url']),
    org_info: pickLiterals(literalProperties(values.get('org_info')), ['id', 'company_name', 'website', 'type', 'hide_company_name']),
    portal_user: pickLiterals(literalProperties(values.get('portal_user')), ['is_loggedin']),
  }
}

const literalRoleRows = (initializer) => {
  const callee = initializer?.callee
  const args = initializer?.arguments
  need(initializer?.type === 'CallExpression' && callee.type === 'MemberExpression' && !callee.computed
    && callee.object.name === 'JSON' && callee.property.name === 'parse' && args.length === 1
    && args[0].type === 'Literal' && typeof args[0].value === 'string', 'detail role records are not original literal data')
  return readLiteralModel(args[0].value).value
}

const readDetail = (html, url) => {
  const document = readNativeDocument(html)
  verifyClientDeclaration(document)
  const data = new Map()
  const scripts = document.nodes(node => node.tag === 'script' && !node.attrs.src
    && !Object.hasOwn(node.attrs, 'nomodule') && ['', 'text/javascript', undefined].includes(node.attrs.type)
    && /\bvar (?:jobs|meta)\s*=/.test(node.raw ?? ''))
  for (const script of scripts) {
    for (const statement of parse(script.raw, { ecmaVersion: 'latest' }).body) {
      for (const declaration of statement.declarations ?? []) {
        const name = declaration.id.name
        if (!['jobs', 'meta'].includes(name)) continue
        need(!data.has(name), `ambiguous detail ${name} data`)
        data.set(name, name === 'jobs' ? literalRoleRows(declaration.init) : detailMeta(declaration.init))
      }
    }
  }
  const meta = data.get('meta')
  requireMeta(meta, url)
  const rows = data.get('jobs')
  need(Array.isArray(rows) && rows.length === 1 && validRow(rows[0]), 'exact public role detail is unavailable')
  const [row] = rows
  const expected = `${AERIES_NATIVE_EMPLOYER} - ${row.Posting_Title}${row.City ? ` in ${row.City}` : ''}`
  need(activeHead(html).titles.includes(expected), 'public role title or native employer changed')
  return { row, canonicalUrl: meta.detail_url }
}

const isOpen = row => row.Publish === true && row.Is_Locked === false
const dateDay = (value, now) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value && date <= new Date(now) ? value : null
}

const qualifiedJob = (listing, { row: role, canonicalUrl }, url, now) => {
  need(['id', 'Posting_Title', 'Publish', 'Is_Locked', 'Keep_on_Career_Site', 'Country', 'City', 'State', 'Date_Opened']
    .every(key => Object.is(listing[key], role[key])), 'listing and detail role identity, state or location changed')
  need(role.Country === 'India' && isOpen(role), 'role does not confirm an open India posting')
  const criteria = readOriginalNativeCriteria(role.Job_Description, fail)
  need(criteria.sourceDetailComplete, 'full original role criteria are unavailable')
  const postingDate = dateDay(role.Date_Opened, now)
  need(postingDate !== null, 'native public role date is unavailable')
  return {
    source: SOURCE, company: AERIES_NATIVE_EMPLOYER, officialBrandName: 'Aeries Technology',
    companyCareerPage: CORPORATE, companyDomain: 'aeriestechnology.com', atsPlatform: 'zohorecruit',
    jobId: role.id, requisitionId: role.id, title: role.Posting_Title, sourceUrl: url, applyUrl: url, link: url,
    nativeDetailUrl: canonicalUrl,
    country: 'India', city: /[,;|]/.test(role.City ?? '') ? null : role.City ?? null,
    location: [role.City, 'India'].filter(Boolean).join(', '), nativeState: role.State ?? null,
    postingDate, nativeDateOpened: role.Date_Opened, postingDatePrecision: 'day', closingDate: null,
    employmentType: role.Job_Type ?? null, department: role.Industry ?? null,
    ...criteria, sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    nativeDescriptionSHA256: hash(role.Job_Description), scrapedAt: now,
  }
}

export async function runAeriesCurrentZoho({ fetchImpl, signal, now, cap }) {
  let pagesFetched = 1
  const read = async (url) => {
    const javascript = url === AERIES_ZOHO_CLIENT
    const response = await boundedDeclaredPublicGet(url, {
      signal,
      overflowError: fail('public response exceeds the content bound', { requestedUrl: url }),
      fetchImpl: (request, options) => fetchImpl(request, {
        ...options, credentials: 'omit', headers: { ...options.headers, Accept: javascript ? 'text/javascript' : 'text/html' },
      }),
    })
    const body = Buffer.from(response.bodyBase64, 'base64').toString('utf8')
    const details = { requestedUrl: url, finalUrl: response.url, status: response.status }
    const challenged = response.headers['cf-mitigated'] === 'challenge' || response.headers['x-amzn-waf-action'] === 'challenge'
      || /<title[^>]*>\s*(?:Just a moment|Access Denied|Forbidden)\b|\bcf-chl-|\bchallenge-platform\b/i.test(body)
    if (challenged || [401, 403, 406, 407, 429, 451].includes(response.status)) {
      throw fail('public recruitment access blocked', { ...details, failureKind: 'blocked_or_access_denied' })
    }
    const mime = javascript ? /^(?:application|text)\/javascript(?:;|$)/i : /^text\/html(?:;|$)/i
    if (response.status !== 200 || response.url !== url || !mime.test(response.headers['content-type'] ?? '')) {
      throw fail('exact public page status, address or type changed', details)
    }
    pagesFetched += 1
    return body
  }

  const roster = readAeriesZohoRoster(await read(AERIES_ZOHO_BOARD))
  need(hash(await read(AERIES_ZOHO_CLIENT)) === CLIENT_SHA256, 'complete current public route program changed')
  const publishedRows = roster.filter(isOpen)
  const indiaRows = publishedRows.filter(row => row.Country === 'India')
  const jobs = []
  const holds = []
  const inspect = async (row) => {
    const url = aeriesZohoRoleUrl(row)
    try {
      const role = readDetail(await read(url), url)
      return { job: qualifiedJob(row, role, url, now) }
    } catch (error) {
      signal.throwIfAborted()
      if (error.failureKind === 'blocked_or_access_denied') throw error
      return { hold: { jobId: row.id, url, reason: error.message } }
    }
  }
  for (let start = 0; start < indiaRows.length; start += 2) {
    const outcomes = await Promise.all(indiaRows.slice(start, start + 2).map(inspect))
    for (const { job, hold } of outcomes) {
      if (job) jobs.push(job)
      else holds.push(hold)
    }
  }

  need(hasAeriesZohoHandoff(await read(CORPORATE)), 'closing corporate handoff changed')
  const closing = new Map(readAeriesZohoRoster(await read(AERIES_ZOHO_BOARD)).map(row => [row.id, row]))
  const initial = new Map(roster.map(row => [row.id, row]))
  const reconciled = jobs.filter(job => {
    if (isDeepStrictEqual(initial.get(job.jobId), closing.get(job.jobId))) return true
    holds.push({ jobId: job.jobId, url: job.sourceUrl, reason: 'current role changed during collection' })
    return false
  }).slice(0, cap)
  const audit = { source: SOURCE, officialPublisher: CORPORATE, surface: AERIES_ZOHO_BOARD,
    nativeEmployerName: AERIES_NATIVE_EMPLOYER, nativeOrganizationId: ORG_ID, nativePageId: PAGE_ID,
    openingRows: roster.length, publishedRows: publishedRows.length, explicitIndiaRows: indiaRows.length,
    closingRows: closing.size, publishedDetails: reconciled.length, holds,
    closingRosterMatches: isDeepStrictEqual(initial, closing), sourceScopeComplete: false,
    companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false }
  Object.defineProperty(reconciled, 'nativeCollectionEvidence', { value: audit })
  attachSourceObservationEvidence(reconciled, { source: SOURCE, recordKind: 'vacancy-rows',
    observedRecordCount: roster.length, observedVacancyCount: publishedRows.length,
    sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null })
  return attachInventoryEvidence(reconciled, { status: 'coverage-gap', surface: AERIES_ZOHO_BOARD, firstParty: true,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched, reportedTotal: null, indiaFacetCount: null,
    verifiedAt: now, reason: 'aeries-declared-zoho-role-records-company-inventory-unverified' })
}
