import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readKekaRecruitment } from '../../scraper-support/utils/recruitmentKeka.js'

const SOURCE = 'constelli'
export const COMPANY = 'Constelli Signals Private Limited'
export const CAREERS_URL = 'https://www.constelli.com/careers/'
export const KEKA_URL = 'https://constelli.keka.com/careers/'
const NATIVE_ORIGIN = new URL(KEKA_URL).origin
const ACCOUNT_ID = '5a26b171-4df9-48c2-9895-f7d7c695c964'
const PUBLIC_HTML = /^(?:text\/html|application\/xhtml\+xml)$/
const PUBLIC_RENDERER = /^(?:(?:application|text)\/(?:javascript|ecmascript)|text\/js)$/
const PUBLIC_JSON = /^application\/(?:json|[a-z0-9.+-]+\+json)$/
const ACCESS_PAGE = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i

const gap = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE, code: 'CONSTELLI_PUBLIC_KEKA_GAP', sourceScopeComplete: false,
  failureKind: 'surface_drift_or_fail_closed', ...fields,
})
const official = target => target.protocol === 'https:' && ['www.constelli.com', 'constelli.com'].includes(target.hostname)
  && !target.port && !target.username && !target.password
const matchingEmployer = value => {
  const name = String(value ?? '').toLowerCase().replace(/\bpvt\b/g, 'private').replace(/\bltd\b/g, 'limited').replace(/[^a-z]/g, '')
  return ['constelli', 'constellisignalsprivatelimited'].includes(name)
}

function documentPath(pathname) {
  return new RegExp(`^/ats/documents/${ACCOUNT_ID}/careerportal/[a-f\\d]{16,64}\\.html$`, 'i').test(pathname)
}

function permitNative(value) {
  if (!URL.canParse(value)) return false
  const target = new URL(value)
  if (target.origin !== NATIVE_ORIGIN || target.port || target.username || target.password || target.search || target.hash) return false
  const path = target.pathname
  return target.href === KEKA_URL || documentPath(path)
    || path === `/careers/api/embedjobs/js/${ACCOUNT_ID}`
    || /^\/careers\/api\/organization\/[a-z\d_-]+\/careerportalinfo$/i.test(path)
    || new RegExp(`^/careers/api/embedjobs/[a-z\\d_-]+/active/${ACCOUNT_ID}$`, 'i').test(path)
    || /^\/careers\/(?:[a-z\d_-]+\/)?jobdetails\/[1-9]\d{0,15}$/i.test(path)
}

function requireOfficialCareers(body) {
  const { titles } = activeHead(body)
  const doc = readNativeDocument(body)
  const canonical = doc.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))
  const delegation = doc.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, CAREERS_URL)
    && new URL(node.attrs.href, CAREERS_URL).href === KEKA_URL && /open constelli careers/i.test(doc.text(node)))
  const legalEmployer = doc.nodes(node => node.tag === 'body').some(node => doc.text(node).includes(COMPANY))
  if (titles.length !== 1 || titles[0] !== 'Careers - Constelli' || canonical.length !== 1
    || canonical[0].attrs.href !== CAREERS_URL || !legalEmployer || delegation.length !== 1) {
    throw gap('Constelli official employer or exact public board declaration changed')
  }
}

export async function collectConstelliPublication(options = {}, finish = collection => collection) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const timeoutMs = options.requestTimeoutMs ?? 15000
  const sourceTimeoutMs = options.sourceTimeoutMs ?? 90000
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 15000
    || !Number.isSafeInteger(sourceTimeoutMs) || sourceTimeoutMs < 1 || sourceTimeoutMs > 180000) {
    throw RangeError('Invalid Constelli public read deadline')
  }
  options.signal?.throwIfAborted()
  const controller = new AbortController()
  const signal = options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal
  const sourceTimer = setTimeout(() => controller.abort(new DOMException('Constelli public source deadline elapsed', 'TimeoutError')), sourceTimeoutMs)
  const allowed = new Set([CAREERS_URL, KEKA_URL])
  const receipts = []
  const unresolved = []
  const nativeRows = []
  const indiaCandidates = []
  const inventories = []
  let account = null
  let inventoryUrl = null
  let firstParty = false
  let nextStart = 0
  let decodedBytes = 0

  function permit(url) {
    if (!permitNative(url)) throw gap('Unbound Constelli native publisher route')
    allowed.add(url)
  }

  async function read(url, type) {
    if (!allowed.has(url) || receipts.length >= 44) throw gap('Unbound Constelli public read or exhausted request budget')
    if (nextStart > performance.now()) await delay(nextStart - performance.now(), undefined, { signal })
    signal.throwIfAborted()
    nextStart = performance.now() + 500
    const receipt = { requestedUrl: url, method: 'GET', requestedAt: new Date().toISOString(), status: null, bodyComplete: false }
    receipts.push(receipt)
    const expectedMime = type === 'json' ? PUBLIC_JSON : type === 'renderer' ? PUBLIC_RENDERER : PUBLIC_HTML
    try {
      const packet = await boundedDeclaredPublicGet(url, {
        signal, timeoutMs, overflowError: gap('Constelli response exceeded the stream bound'),
        async fetchImpl(input, init) {
          const accept = type === 'json' ? 'application/json' : type === 'renderer' ? 'application/javascript,text/javascript' : 'text/html'
          const response = await fetchImpl(input, { ...init, credentials: 'omit', cache: 'no-store', headers: { ...init.headers, Accept: accept } })
          Object.assign(receipt, { status: response.status, finalUrl: response.url,
            contentType: response.headers.get('content-type'), retryAfter: response.headers.get('retry-after') })
          await requireNativeHttpResponse(response, input, {
            context: 'Constelli official and delegated public recruiting', signal: init.signal, callerSignal: options.signal ?? null,
          })
          if (!expectedMime.test(receipt.contentType?.split(';', 1)[0].toLowerCase() ?? '')) {
            await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
            throw gap('Constelli public publisher returned an unexpected MIME', { requestedUrl: url, httpStatus: response.status })
          }
          return response
        },
      })
      const bytes = Buffer.from(packet.bodyBase64, 'base64')
      decodedBytes += bytes.length
      Object.assign(receipt, { bodyComplete: true, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
      if (decodedBytes > 32 * 1024 * 1024) throw gap('Constelli aggregate response limit exceeded')
      const body = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      if (type === 'html' && ACCESS_PAGE.test(body)) {
        throw gap('Constelli publisher returned an HTTP 200 access challenge', { httpStatus: 200,
          requestedUrl: url, responseUrl: url, accessChallenge: true, failureKind: 'blocked_or_access_denied' })
      }
      if (type !== 'json') return { url, html: body }
      let value
      try { value = JSON.parse(body) } catch { throw gap('Constelli publisher returned invalid public JSON', { requestedUrl: url }) }
      if (/\/careerportalinfo$/.test(new URL(url).pathname)) account = value
      if (/\/active\//.test(new URL(url).pathname)) inventoryUrl = url
      return value
    } finally {
      receipt.completedAt = new Date().toISOString()
    }
  }

  const audit = () => ({
    source: SOURCE, companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    currentOfficialPublisher: firstParty, requests: receipts.length, decodedBytes, receipts: structuredClone(receipts),
    portalIdentity: account && {
      name: account.name ?? null, shortName: account.shortName ?? null, careersPortalDomain: account.careersPortalDomain ?? null,
      reciprocalOfficialWebsite: URL.canParse(account.companyWebsite) && official(new URL(account.companyWebsite)),
    },
    nativeInventories: structuredClone(inventories), unresolved: [...unresolved],
  })
  const inventory = (reason) => normalizeInventoryEvidence({
    status: 'coverage-gap', surface: KEKA_URL, firstParty, listingComplete: false, lifecycleCleanupAllowed: false,
    pagesFetched: receipts.length, reportedTotal: null, indiaFacetCount: null, reason,
  })
  try {
    const page = await read(CAREERS_URL, 'html')
    requireOfficialCareers(page.html)
    firstParty = true
    await readKekaRecruitment({ kind: 'keka', url: KEKA_URL, mode: 'portal', identifier: ACCOUNT_ID }, {
      permit, official, matchingEmployer,
      readPage: url => read(url, 'html'), readRenderer: url => read(url, 'renderer'), readJson: url => read(url, 'json'),
      inventoryRead: value => inventories.push(value), unresolved: value => unresolved.push(value),
      recordRead: (row, scope) => nativeRows.push({ row, scope }), addJob: item => indiaCandidates.push(item),
    })
    return await finish({ account, nativeRows, indiaCandidates, readRole: url => read(url, 'html'),
      recheckInventory: () => read(inventoryUrl, 'json'), audit, inventory })
  } catch (cause) {
    options.signal?.throwIfAborted()
    const error = cause instanceof Error ? cause : gap('Constelli public publisher could not be read')
    const transportCode = error.cause?.code ?? (error.code === 'CONSTELLI_PUBLIC_KEKA_GAP' ? null : error.code)
    Object.assign(error, {
      softFailure: true, abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      ...(error.httpStatus == null && (transportCode || error.name === 'TimeoutError') ? {
        failureKind: 'network_or_timeout', ...(transportCode ? { transportCode } : {}),
      } : {}),
      inventoryEvidence: inventory(error.message), nativeCollectionEvidence: audit(),
    })
    throw error
  } finally {
    clearTimeout(sourceTimer)
    controller.abort()
  }
}

const normalized = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value.slice(0, 10) ? value : null

function qualifyRole(candidate, body, fields, scrapedAt) {
  const row = candidate.record
  const id = String(row.id)
  const title = normalized(row.title)
  const doc = readNativeDocument(body)
  const descriptions = doc.nodes(node => doc.hasClass(node, 'job-description-container'))
  const descriptionHeadings = new Set(descriptions.flatMap(description => doc.nodes(node => node.tag === 'h1', description)))
  const roleTitles = doc.nodes(node => node.tag === 'h1' && !descriptionHeadings.has(node)).map(node => doc.text(node))
  const nativeIds = doc.nodes(node => Object.hasOwn(node.attrs, 'selectedjobid')).map(node => node.attrs.selectedjobid)
  const nativeTitles = doc.nodes(node => Object.hasOwn(node.attrs, 'selectedjobtitle')).map(node => normalized(node.attrs.selectedjobtitle))
  const headerMatches = roleTitles.length === 1 && roleTitles[0] === title
  const idMatches = nativeIds.length > 0 && nativeIds.every(value => value === id)
  const selectedTitleMatches = nativeTitles.length > 0 && nativeTitles.every(value => value === title)
  if (!headerMatches || !idMatches || !selectedTitleMatches) return { hold: 'role-identity-unresolved',
    identityEvidence: { roleHeaderCount: roleTitles.length, headerMatches, idMatches, selectedTitleMatches } }

  const nativeDescription = typeof row.description === 'string' && readNativeDocument(row.description)
  const nativeRoot = nativeDescription && nativeDescription.nodes(node => node.tag === 'root')[0]
  const visible = descriptions.length === 1 && doc.text(descriptions[0])
  if (!visible || !nativeRoot || visible !== nativeDescription.text(nativeRoot)
    || /^(?:please )?enter (?:a |the )?job description[\s.!]*$/i.test(visible)) return { hold: 'public-description-unresolved' }

  const application = doc.nodes(node => node.tag === 'button' && node.attrs.id === 'apply-job' && doc.text(node) === 'Apply for this job'
    && !Object.hasOwn(node.attrs, 'disabled') && node.attrs['aria-disabled'] !== 'true')
  const pageText = doc.nodes(node => node.tag === 'body').map(node => doc.text(node)).join(' ')
  if (application.length !== 1 || /\b(?:no longer accepting applications|position (?:is )?(?:closed|filled)|job (?:is )?(?:closed|expired))\b/i.test(pageText)) {
    return { hold: 'public-application-state-unresolved' }
  }

  const locations = row.jobLocations
  if (!fields.has('location') || !locations?.length || locations.some(item => item.countryCode !== 'IN' || item.countryName !== 'India'
    || !normalized(item.city || item.name))) return { hold: 'native-work-country-unresolved' }
  const posted = fields.has('dateOfPosting') ? date(row.publishedOn) : null
  const rawClosing = [row.closingDate, row.expiryDate, row.validThrough].filter(value => value != null && value !== '')
  const closing = rawClosing.map(date)
  if (!posted || Date.parse(posted) > Date.parse(scrapedAt) || closing.some(value => !value || Date.parse(value) <= Date.parse(scrapedAt))
    || new Set(closing).size > 1) return { hold: 'native-lifecycle-unresolved' }

  const offices = locations.map(item => [normalized(item.city || item.name), normalized(item.state), 'India'].filter(Boolean).join(', '))
  const sourceUrl = candidate.url
  return { job: {
    source: SOURCE, company: COMPANY, legalEmployer: COMPANY, title, jobId: id, sourceJobId: id,
    companyCareerPage: CAREERS_URL, companyDomain: 'constelli.com', atsPlatform: 'keka-native-public-board',
    department: normalized(row.departmentName) || null, location: offices.join('; '), locations: offices,
    city: normalized(locations[0].city || locations[0].name), state: normalized(locations[0].state) || null, country: 'India',
    sourceUrl, applyUrl: sourceUrl, link: sourceUrl, jobDescription: visible, sourceDescription: visible,
    postingDate: posted, closingDate: closing[0] ?? null, publicExperienceChecked: fields.has('experience'),
    experienceRequired: fields.has('experience') ? normalized(row.experience) || null : null,
    employmentType: fields.has('jobType') ? ({ 1: 'Part Time', 2: 'Full Time' }[row.jobType] ?? null) : null,
    requiredSkills: Array.isArray(row.skillNames) ? row.skillNames.filter(value => typeof value === 'string') : [],
    sourceDetailComplete: true, publicRolePageFetched: true, sourceAvailabilityVerified: true, sourceActive: true,
    sourceScopeComplete: false, sourceListingComplete: false, lifecycleCleanupAllowed: false,
    nativeCountryEvidence: locations, applicationActionPerformed: false, scrapedAt,
  } }
}

function nativeRosterSignature(rows) {
  return JSON.stringify([...rows].sort((left, right) => Number(left.id) - Number(right.id)).map(row => [
    row.id, row.title, row.description, row.jobLocations, row.publishedOn, row.closingDate, row.expiryDate, row.validThrough,
    row.jobType, row.departmentName, row.experience, row.skillNames,
  ]))
}

export async function runCurrentConstelli(options = {}) {
  const inputTime = options.now ? options.now() : new Date()
  const scrapedAt = new Date(inputTime).toISOString()
  return collectConstelliPublication(options, async ({ account, nativeRows, indiaCandidates, readRole, recheckInventory, audit, inventory }) => {
    const publicFields = account?.jobListingSetting?.jobFields
    if (!Array.isArray(publicFields) || publicFields.some(field => typeof field !== 'string') || new Set(publicFields).size !== publicFields.length) {
      throw gap('Constelli native published job fields changed')
    }
    const fields = new Set(publicFields)
    const jobs = []
    const held = []
    const candidatesById = new Map(indiaCandidates.map(candidate => [String(candidate.id), candidate]))
    for (const { row } of nativeRows) {
      const id = String(row.id)
      const candidate = candidatesById.get(id)
      if (!candidate) {
        if (!row.jobLocations?.length || row.jobLocations.some(location => !normalized(location.countryCode) || !normalized(location.countryName))) {
          held.push({ id, reason: 'native-work-country-unresolved' })
        }
        continue
      }
      const detail = await readRole(candidate.url)
      const qualified = qualifyRole(candidate, detail.html, fields, scrapedAt)
      if (qualified.job) jobs.push(qualified.job)
      else held.push({ id, reason: qualified.hold, ...(qualified.identityEvidence ? { identityEvidence: qualified.identityEvidence } : {}) })
    }
    const closing = await recheckInventory()
    if (!Array.isArray(closing) || nativeRosterSignature(closing) !== nativeRosterSignature(nativeRows.map(({ row }) => row))) {
      throw gap('Constelli current active roster changed before reconciliation')
    }
    const output = Number.isSafeInteger(options.maxJobs) && options.maxJobs > 0 ? jobs.slice(0, options.maxJobs) : jobs
    attachInventoryEvidence(output, inventory('The currently delegated Keka board establishes a scoped roster. Wider company vacancy coverage is unverified.'))
    Object.defineProperty(output, 'nativeCollectionEvidence', { configurable: true, value: { ...audit(),
      nativeActiveRoleIds: nativeRows.map(({ row }) => String(row.id)), qualifiedIndiaRoleIds: jobs.map(job => job.jobId),
      locationQualifiedCandidateCount: indiaCandidates.length, heldRoles: held, closingRosterReconciled: true,
    } })
    return output
  })
}
