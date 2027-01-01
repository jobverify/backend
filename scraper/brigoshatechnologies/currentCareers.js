import { setTimeout as delay } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { extractTextFromPdfBuffer } from '../../scraper-support/shared/pdfText.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const source = 'brigoshatechnologies'
const company = 'Brigosha Technologies'
const origin = 'https://www.brigosha.com'
const api = 'https://loginv2.brigosha.com'
export const CAREERS = `${origin}/join-us/`
const application = `${CAREERS}application-form/`
const listingPath = '/hiring-poc/allJobs'
const detailPath = '/hiring-publicapi/v2/job-description'
const pageSize = 30
const pageLimit = 6
const listingURL = page => `${api}${listingPath}?page=${page}&limit=${pageSize}`
const detailURL = id => `${api}${detailPath}?jobId=${id}`
const publicRoleURL = id => `${CAREERS}job-description/${id}/`
const chunkPath = /^\/_next\/static\/chunks\/[a-z0-9-]{1,80}\.js$/i
const filePath = /^\/description\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.(?:pdf|undefined)$/i
const mime = { html: /^text\/html(?:;|$)/i, json: /^application\/json(?:;|$)/i,
  js: /^(?:text|application)\/(?:x-)?javascript(?:;|$)/i, pdf: /^application\/pdf(?:;|$)/i }
const tidy = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

function need(condition, message) {
  if (!condition) throw firstPartyFailure(source, message, {
    failureKind: 'coverage_gap', abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}

function parseJSON(text) {
  try { return JSON.parse(text) } catch { need(false, 'The recruiting API returned invalid JSON.') }
}

function declarations(html) {
  const doc = readNativeDocument(html)
  need(isDeepStrictEqual(activeHead(html).titles, ['Join Us | brigosha Technologies']) &&
    !doc.nodes(node => node.tag === 'base').length, 'The first-party recruiting page identity changed.')
  const programs = doc.nodes(node => node.tag === 'script' && chunkPath.test(node.attrs.src ?? ''))
    .map(node => new URL(node.attrs.src, origin).href)
  need(programs.length > 0 && programs.length <= 30, 'The public careers program declaration changed.')
  return [...new Set(programs)]
}

function readListPage(raw, page, expected) {
  const { items, meta } = parseJSON(raw)?.jobs ?? {}
  const total = meta?.totalItems, pages = meta?.totalPage
  need(Number.isSafeInteger(total) && total >= 0 && pages === Math.ceil(total / pageSize) && pages <= pageLimit &&
    (expected === undefined || total === expected) && Number(meta.currentPage) === page &&
    Number(meta.itemsPerPage) === pageSize && Array.isArray(items) && items.length === meta.itemCount &&
    items.length === Math.min(pageSize, total - (page - 1) * pageSize), 'The public roster count or paging contract changed.')
  const rows = items.map(row => {
    need(Number.isSafeInteger(row?.id) && row.id > 0 && tidy(row.title) && Array.isArray(row.location) &&
      row.location.every(location => typeof location === 'string' && tidy(location)), 'A public vacancy row is malformed.')
    return { id: row.id, title: tidy(row.title), locations: row.location.map(tidy), experience: tidy(row.experience),
      education: tidy(row.educationalQualification) }
  })
  return { total, pages, rows }
}

function readRole(raw, row) {
  const job = parseJSON(raw)
  need(job?.id === row.id && job.jobId === row.id && tidy(job.title) === row.title &&
    job.status === 'Active' && job.disable === false, 'The public role is inactive or disagrees with its listed identity.')
  need(Array.isArray(job.location) && job.location.length > 0 && job.location.every(site =>
    Number.isSafeInteger(site?.id) && tidy(site.name) && typeof site.india === 'boolean') &&
    isDeepStrictEqual(job.location.map(site => tidy(site.name)).sort(), [...row.locations].sort()),
  'The public role and listing worksite assignments disagree.')
  const india = job.location.filter(site => site.india).map(site => tidy(site.name))
  if (!india.length) return { india, file: null }
  const file = job.descriptionFile || job.file
  need(typeof file === 'string' && file.startsWith(origin) && filePath.test(file.slice(origin.length)),
    'The role does not declare a qualified public description PDF.')
  return { india, file, employmentType: tidy(job.jobType) || null }
}

function hasPDFCriteria(description, title) {
  const criteria = tidy(description).toLowerCase().replaceAll(title.toLowerCase(), '')
  // PDF text is plain text. Exclude bare titles and placeholders without imposing a minimum length.
  return Boolean(extractActiveDescription(criteria.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')))
}

function createReader(options) {
  const timeoutMs = options.sourceTimeoutMs ?? 240000
  const interval = options.requestIntervalMs ?? 300
  need(Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 300000 &&
    Number.isSafeInteger(interval) && interval >= (options.fetchImpl ? 0 : 300), 'The public transport limits are invalid.')
  const deadline = AbortSignal.timeout(timeoutMs)
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const allowed = new Map([[CAREERS, 'html'], [application, 'html']])
  let next = 0, bytes = 0, reads = 0
  const check = () => { options.signal?.throwIfAborted(); signal.throwIfAborted() }
  return { signal, check, count: () => reads, allow: (url, kind) => allowed.set(url, kind),
    async read(url, kind) {
      check()
      need(allowed.get(url) === kind && ++reads <= 600, 'The public read is outside the verified recruiting contract.')
      const remaining = next - performance.now()
      if (remaining > 0) await delay(remaining, undefined, { signal })
      check()
      next = performance.now() + interval
      const page = await boundedDeclaredPublicGet(url, { signal, overflowError: firstPartyFailure(source, 'Public recruiting body exceeds the byte limit.'),
        fetchImpl: async (request, init) => {
          const response = await fetchImpl(request, { ...init, cache: 'no-store', credentials: 'omit',
            headers: { ...init.headers, Accept: kind === 'pdf' ? 'application/pdf' : init.headers.Accept } })
          await requireNativeHttpResponse(response, request, { signal: init.signal, callerSignal: options.signal,
            context: 'Brigosha public recruiting read' })
          return response
        } })
      const body = Buffer.from(page.bodyBase64, 'base64')
      bytes += body.byteLength
      need(bytes <= 64 * 1024 * 1024 && mime[kind].test(page.headers['content-type'] ?? ''),
        'The public recruiting response exceeds the cohort limit or has an unexpected content type.')
      check()
      return kind === 'pdf' ? body : new TextDecoder('utf-8', { fatal: true }).decode(body)
    } }
}

export async function runCurrentCareers(options = {}) {
  const maxJobs = options.maxJobs ?? Infinity
  const now = new Date(typeof options.now === 'function' ? options.now() : options.now ?? Date.now()).toISOString()
  need(maxJobs === Infinity || Number.isSafeInteger(maxJobs) && maxJobs >= 0, 'The result limit is invalid.')
  const reader = createReader(options), scripts = new Map()
  const readPrograms = async urls => {
    for (const url of urls) {
      if (scripts.has(url)) continue
      reader.allow(url, 'js')
      scripts.set(url, await reader.read(url, 'js'))
    }
    return urls.map(url => scripts.get(url))
  }
  const readRoster = async () => {
    const readPage = async (page, total) => {
      const url = listingURL(page)
      reader.allow(url, 'json')
      return readListPage(await reader.read(url, 'json'), page, total)
    }
    const first = await readPage(1)
    const rows = [...first.rows]
    for (let page = 2; page <= first.pages; page++) rows.push(...(await readPage(page, first.total)).rows)
    need(rows.length === first.total && new Set(rows.map(row => row.id)).size === first.total,
      'The public vacancy roster count or IDs did not reconcile.')
    return rows
  }
  const openingPrograms = declarations(await reader.read(CAREERS, 'html'))
  const publicScripts = await readPrograms(openingPrograms)
  need(publicScripts.some(body => body.includes(`baseURL:"${api}/"`) &&
    body.includes(`GET_JOBS:"${listingPath.slice(1)}?page=1"`) && body.includes(`GET_JOB_BY_ID:"${detailPath.slice(1)}"`)) &&
    publicScripts.some(body => /\bapiGet\)\([\w$.]+\.GET_JOBS,\{limit:30\}\)/.test(body)) &&
    publicScripts.some(body => body.includes('push("/join-us/job-description/".concat(')),
  'The first-party client no longer declares the configured job list and detail routes.')

  const opening = await readRoster(), candidates = [], holds = []
  if (opening.length) {
    const sample = publicRoleURL(opening[0].id)
    reader.allow(sample, 'html')
    const detailPrograms = declarations(await reader.read(sample, 'html'))
    const formPrograms = declarations(await reader.read(application, 'html'))
    need((await readPrograms(detailPrograms)).some(body => body.includes('getJobDescription)({id:') &&
      body.includes('descriptionFile||') && body.includes('push("/join-us/application-form")') && body.includes('updateJobId')) &&
      (await readPrograms(formPrograms)).some(body => /submitJoinUsForm\)\(\{data:\{[^}]*jobId:/.test(body)),
    'The public role page and application program no longer bind a selected vacancy.')
  }

  async function roleRead(row) {
    const url = detailURL(row.id)
    reader.allow(url, 'json')
    return readRole(await reader.read(url, 'json'), row)
  }

  async function qualify(row, read) {
    try { return await read() }
    catch (error) {
      reader.check()
      if (error.failureKind !== 'coverage_gap' && ![404, 410].includes(error.httpStatus)) throw error
      holds.push({ id: row.id, title: row.title, reason: error.message })
      return null
    }
  }

  const extract = options.extractPdfText ?? extractTextFromPdfBuffer
  for (const row of opening) {
    const record = await qualify(row, async () => {
      const role = await roleRead(row)
      if (!role.india.length) return { role, description: null }
      reader.allow(role.file, 'pdf')
      const bytes = await reader.read(role.file, 'pdf')
      need(bytes.subarray(0, 5).toString('ascii') === '%PDF-', 'The native role description is not a PDF document.')
      let description
      try { description = await extract(bytes, { signal: reader.signal, timeoutMs: 6000 }) }
      catch { reader.check(); need(false, 'The public role PDF could not be read as text.') }
      need(hasPDFCriteria(description, row.title), 'The public role PDF lacks usable job criteria.')
      return { role, description: description.trim() }
    })
    if (record) candidates.push({ row, ...record })
  }
  const closing = await readRoster()
  need(isDeepStrictEqual(openingPrograms, declarations(await reader.read(CAREERS, 'html'))) && isDeepStrictEqual(opening, closing),
    'The public recruiting roster or publisher changed during collection.')

  const eligible = []
  for (const { row, role, description } of candidates) {
    const current = await qualify(row, async () => {
      const value = await roleRead(row)
      need(isDeepStrictEqual(role, value), 'The role worksite, active status or description link changed during collection.')
      return value
    })
    if (!current?.india.length) continue
    const url = publicRoleURL(row.id), locations = [...new Set(role.india.map(city => `${city}, India`))]
    eligible.push({ source, company, companyDomain: 'brigosha.com', companyCareerPage: CAREERS,
      title: row.title, jobId: String(row.id), requisitionId: null, country: 'India', city: locations.length === 1 ? role.india[0] : null,
      location: locations.join(' / '), locations, employmentType: role.employmentType, experienceRequired: row.experience || null,
      minimumQualification: row.education || null, sourceUrl: url, applyUrl: url, link: url, applicationLinkIsPublicRolePage: true,
      sourceDescription: description, jobDescription: description, nativeDescriptionUrl: role.file,
      postingDate: null, closingDate: null, scrapedAt: now, sourceDetailComplete: true,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false })
  }

  const jobs = eligible.slice(0, maxJobs), complete = !holds.length && jobs.length === eligible.length
  for (const job of jobs) job.sourceListingComplete = complete
  const scope = { source, recordKind: 'vacancy-rows', observedRecordCount: opening.length,
    observedVacancyCount: opening.length, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null }
  attachSourceObservationEvidence(jobs, scope)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...scope, holds, verifiedIndiaCount: eligible.length,
    reads: reader.count(), lifecycleCleanupAllowed: false } })
  reader.check()
  return attachInventoryEvidence(jobs, {
    status: complete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
    surface: CAREERS, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false,
    pagesFetched: reader.count(), reportedTotal: complete && (jobs.length || !opening.length) ? opening.length : null,
    indiaFacetCount: complete ? jobs.length : null, verifiedAt: now,
    reason: complete ? 'The public roster, native worksites and public applications reconciled.' : 'Some public postings are unresolved or capped.',
  })
}
