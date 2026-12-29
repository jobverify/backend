import { setTimeout as delay } from 'node:timers/promises'
import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { PEOPLESTRONG_NATIVE_PARTS, projectPeopleStrongHTML } from '../../scraper-support/shared/peopleStrongNativePair20261027.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { ELASTIC_RUN_CATALOG as provider } from './catalog.js'

const { careersPageUrl, jobListingsUrl, portalOrigin } = provider
const api = portalOrigin + '/api/cp/rest/altone/cp/'
const pageSize = 45
const maxRosterPages = 10
const searchUrl = offset => api + 'jobs/v1?offset=' + offset + '&limit=' + pageSize
const tenantUrl = api + 'urlinfo'
const accepted = {
  html: ['text/html,application/xhtml+xml', /text\/html|application\/xhtml\+xml/i],
  js: ['application/javascript', /(?:application|text)\/(?:x-)?(?:java|ecma)script/i],
  json: ['application/json', /application\/json\b/i],
}
const accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const text = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const normalized = value => text(value).toLowerCase()
const parts = value => text(value).split('>').map(text)
const labels = values => Array.isArray(values)
  ? [...new Set(values.map(value => text(typeof value === 'string' ? value : value?.text)).filter(Boolean))] : []

const contractError = message => Object.assign(new Error('ElasticRun ' + message), {
  failureKind: 'surface_drift_or_fail_closed', softFailure: true, abortRetries: true,
  sourceScopeComplete: false, lifecycleCleanupAllowed: false,
})

function accessError(response, url, challenge = isHttpAccessChallenge(response)) {
  const error = buildHttpError(response, url)
  if (accessStatuses.has(response.status) || challenge) Object.assign(error, {
    abortRetries: true, accessChallenge: challenge, softFailure: true, upstreamOutage: true,
    failureKind: 'blocked_or_access_denied', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
  return error
}

function publisherDelegates(html) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const titles = doc.nodes(node => node.tag === 'title')
  const openings = doc.nodes(node => node.tag === 'a' && /^(?:Explore Open Roles|View Open Positions)$/i.test(doc.text(node)))
  return canonical.length === 1 && canonical[0].attrs.href === careersPageUrl
    && titles.length === 1 && /\|\s*ElasticRun$/i.test(text(titles[0].raw))
    && openings.length > 0 && openings.every(node => node.attrs.href === jobListingsUrl)
}

function portalMain(html) {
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

function activeJobModule(program, mainUrl) {
  const route = /path:[`"']job[`"'],loadChildren:\(\)=>import\([`"'](\.\/chunk-[A-Za-z\d]+\.js)[`"']\)/.exec(program)
  if (!route || !program.includes('/api/cp/rest/altone/cp/')
    || !/this\.http\.get\(this\.orgUrl\+[`"']urlinfo[`"']\)/.test(program)
    || !/this\.makePostReq\([`"']jobs\/v1\?offset=/.test(program) || !program.includes('this.offset=0,this.limit=45')
    || !/this\.makeGetReq\([`"']job\/[`"']\+\w+\+[`"']\/v2\?part=/.test(program)
    || !/this\.makeGetReq\([`"']job\/organizationDetails\?jobCode=/.test(program)
    || !program.includes('getjobOrgDetails(this.requisition.requisitionCode)')) return null
  return new URL(route[1], mainUrl).href
}

function roleEndpoints(row) {
  const code = row?.jobCode
  if (typeof code !== 'string' || !/^[A-Za-z\d_-]+(?:\/[A-Za-z\d_-]+)*$/.test(code)) return null
  const token = code.replaceAll('/', '_')
  const sourceUrl = portalOrigin + '/job/detail/' + token
  if (row.jobDetailUrl !== sourceUrl) return null
  return {
    sourceUrl,
    detailUrl: api + 'job/' + token + '/v2?part=' + PEOPLESTRONG_NATIVE_PARTS + '&isReqId=false',
    organizationUrl: api + 'job/organizationDetails?jobCode=' + code,
  }
}

function typedName(rows, type) {
  const matches = rows.filter(row => row?.orgUnitType === type)
  return matches.length === 1 ? text(matches[0].orgUnitName) || null : null
}

function date(value) {
  const day = /^(\d{4}-\d{2}-\d{2})(?: 00:00:00\.0)?$/.exec(text(value))?.[1]
  if (!day) return null
  const parsed = new Date(day + 'T00:00:00Z')
  return Number.isFinite(+parsed) && parsed.toISOString().startsWith(day) ? day : null
}

function describeRole(listing, detail, organization, sourceUrl) {
  if (detail?.requisitionCode !== listing.jobCode || text(detail.jobTitle) !== text(listing.jobTitle)
    || !/^\d+$/.test(String(detail.requisitionId ?? '')) || !/^\d+$/.test(String(detail.worksiteID ?? ''))
    || text(detail.organizationUnitComplete) !== text(listing.organizationUnitComplete)
    || text(detail.locationHierarchyComplete) !== text(listing.locationHierarchyComplete)
    || !Array.isArray(organization?.orgUnitHierarchy) || !Array.isArray(organization.workSiteHierarchy)) return null

  const company = typedName(organization.orgUnitHierarchy, 'Company')
  const legalEmployer = typedName(organization.orgUnitHierarchy, 'Legal Entity')
  const [listedCompany, listedEntity] = parts(listing.organizationUnitComplete)
  if (normalized(company) !== 'elasticrun' || normalized(listedCompany) !== 'elasticrun'
    || !legalEmployer || text(listedEntity) !== legalEmployer) return null

  const sites = organization.workSiteHierarchy
  const district = typedName(sites, 'District')
  const state = typedName(sites, 'State')
  const base = typedName(sites, 'Base Location Name')
  const category = typedName(sites, 'Location Category')
  const matchesWorksite = Boolean(district && state && base && category
    && detail.joiningLocation === base && listing.locationHierarchy === base
    && parts(detail.locationHierarchyComplete).join('>') === [category, state, district, base].join('>'))
  const nativeCountry = typedName(sites, 'Country')
  const explicitCountry = [listing, detail].flatMap(row => Object.entries(row)
    .filter(([field, value]) => /^(?:country|countryName|countryCode)$/i.test(field) && text(value)).map(([, value]) => normalized(value)))
  const verifiedMumbai = matchesWorksite && normalized(district) === 'mumbai' && normalized(base) === 'mumbai'
    && normalized(state) === 'maharashtra' && !sites.some(row => row?.orgUnitType === 'Country')
  const india = matchesWorksite && (verifiedMumbai || normalized(nativeCountry) === 'india')
    && explicitCountry.every(value => ['india', 'in', 'ind'].includes(value))
  const country = india ? 'India' : null
  const countryEvidence = country ? {
    country, nativeCountry, method: verifiedMumbai ? 'native-role-district-and-state' : 'native-role-country',
    inference: verifiedMumbai, district, state, worksiteID: String(detail.worksiteID),
  } : null

  const postingDate = date(detail.CandidatePortalStartDate)
  const closingDate = date(detail.CandidatePortalEndDate)
  const description = projectPeopleStrongHTML(detail.jobDescription)
  const descriptionDocument = readNativeDocument(typeof detail.jobDescription === 'string' ? detail.jobDescription : '')
  const descriptionLines = descriptionDocument.nodes(node => node.tag === 'p').map(descriptionDocument.text)
  const titleClaims = descriptionLines.filter(line => /^Job Title\s*:/i.test(line)).map(line => line.replace(/^Job Title\s*:\s*/i, ''))
  const openingClaims = descriptionLines.map(line => /^No\.\s*Of\s+Vacancies\s*:\s*(\d+)\s*$/i.exec(line)?.[1]).filter(Boolean)
  const titleConflict = titleClaims.some(claim => normalized(claim) !== normalized(detail.jobTitle))
  const openingsConflict = Number.isSafeInteger(listing.openings) && openingClaims.some(claim => Number(claim) !== listing.openings)
  const descriptionStatus = titleConflict || openingsConflict ? 'conflicting-posting-description'
    : description.complete && description.text ? 'complete' : 'incomplete-description'
  const datesMatch = postingDate && closingDate && postingDate === date(listing.jobPostedDate)
    && closingDate === date(listing.jobClosureDate) && postingDate <= closingDate
  const observation = {
    jobId: listing.jobCode, requisitionId: String(detail.requisitionId), title: text(detail.jobTitle), sourceUrl,
    company, legalEmployer, nativeStatus: detail.requisitionStatus, openings: listing.openings ?? null,
    country, countryEvidence, city: matchesWorksite ? district : null, state: matchesWorksite ? state : null,
    postingDate, closingDate, descriptionStatus, descriptionTitleClaims: titleClaims, descriptionOpeningClaims: openingClaims,
  }
  if (!india || !datesMatch || detail.requisitionStatus !== 'OPEN' || descriptionStatus !== 'complete') return { observation }

  const qualifications = labels(detail.qualifications)
  const requiredSkills = labels(detail.skills)
  return {
    observation,
    job: {
      source: provider.source, company: provider.companyName, nativeRoleCompany: company, legalEmployer, title: observation.title,
      country, city: district, location: [district, state, country].join(', '), sourceCountryEvidence: countryEvidence,
      jobId: listing.jobCode, requisitionId: observation.requisitionId, sourceUrl, link: sourceUrl, applyUrl: sourceUrl,
      department: typedName(organization.orgUnitHierarchy, 'Department'), employmentType: text(detail.employmentType) || null,
      experienceRequired: text(listing.expRange) || null, qualifications, minimumQualification: qualifications.join('; ') || null,
      requiredSkills,
      postingDate, closingDate, sourceClosingDateIsExact: false, sourceNativeRequisitionStatus: detail.requisitionStatus,
      jobDescription: description.text, sourceDescription: description.text, sourceDetailComplete: true,
      sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      scrapedAt: new Date().toISOString(),
    },
  }
}

export async function readCurrentElasticRun({ fetchImpl = globalThis.fetch, signal: callerSignal } = {}) {
  const deadline = AbortSignal.timeout(120000)
  const signal = callerSignal ? AbortSignal.any([callerSignal, deadline]) : deadline
  let lastRead = -Infinity
  async function read(url, kind, request = { method: 'GET' }, permitPortal404 = false) {
    const [accept, mime] = accepted[kind]
    const wait = lastRead + 1000 - performance.now()
    if (wait > 0) await delay(Math.ceil(wait), undefined, { signal })
    signal.throwIfAborted()
    lastRead = performance.now()
    const result = await boundedDeclaredPublicRead(url, { signal, request,
      overflowError: contractError('public response exceeded the body limit'),
      fetchImpl: async (target, init) => {
        const response = await fetchImpl(target, { ...init, credentials: 'omit', headers: {
          Accept: accept, ...(request.method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
        } })
        if (accessStatuses.has(response.status) || isHttpAccessChallenge(response)
          || (response.status !== 200 && !(permitPortal404 && response.status === 404))) {
          const error = accessError(response, url)
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw error
        }
        return response
      },
    })
    const body = Buffer.from(result.bodyBase64, 'base64').toString('utf8')
    if (/^\s*</.test(body) && /<title[^>]*>\s*(?:Access Denied|Just a Moment|Request Unsuccessful|Attention Required)|\bcf-chl-opt\b/i.test(body)) {
      throw accessError({ ...result, headers: new Headers(result.headers) }, url, true)
    }
    if (result.url !== url || !mime.test(result.headers['content-type'] ?? '')) {
      throw contractError('public read returned an unexpected URL or content type')
    }
    if (kind !== 'json') return body
    let payload
    try { payload = JSON.parse(body) } catch { throw contractError('public native response was invalid JSON') }
    const serviceStatus = payload?.messageCode?.code
    if (accessStatuses.has(serviceStatus)) {
      throw accessError({ ...result, status: serviceStatus, headers: new Headers(result.headers) }, url)
    }
    return payload
  }

  let pagesFetched = 0
  async function readRoster() {
    const rows = new Map()
    let total = null
    for (let page = 0; page < maxRosterPages; page += 1) {
      const payload = await read(searchUrl(page * pageSize), 'json', { method: 'POST', body: '{}' })
      pagesFetched += 1
      const records = payload?.response, count = payload?.totalRecords
      if (payload?.messageCode?.code !== 200 || payload.messageCode.messages !== 'success'
        || !Number.isSafeInteger(count) || count < 0 || count > maxRosterPages * pageSize
        || (total !== null && count !== total) || (records !== null && !Array.isArray(records))
        || (records?.length ?? 0) !== Math.min(pageSize, count - rows.size)) {
        throw contractError('public roster no longer matches the declared pagination contract')
      }
      for (const row of records ?? []) {
        if (!text(row?.jobCode) || !text(row?.jobTitle) || rows.has(row.jobCode)) {
          throw contractError('public roster repeats or omits a posting identity')
        }
        rows.set(row.jobCode, row)
      }
      if (rows.size === count) return rows
      total = count
    }
    throw contractError('public roster exceeds the verified page bound')
  }

  if (!publisherDelegates(await read(careersPageUrl, 'html'))) throw contractError('official careers delegation changed')
  const mainUrl = portalMain(await read(jobListingsUrl, 'html', { method: 'GET' }, true))
  if (!mainUrl) throw contractError('linked PeopleStrong Candidate Portal shell changed')
  const moduleUrl = activeJobModule(await read(mainUrl, 'js'), mainUrl)
  if (!moduleUrl) throw contractError('active PeopleStrong public program changed')
  const tenant = await read(tenantUrl, 'json')
  if (tenant?.messageCode?.code !== 200 || tenant.response?.url !== new URL(portalOrigin).hostname) {
    throw contractError('linked PeopleStrong tenant identity changed')
  }
  const rows = await readRoster()
  const repeated = await readRoster()
  const stableFields = ['jobTitle', 'jobDetailUrl', 'organizationUnitComplete', 'locationHierarchyComplete',
    'locationHierarchy', 'jobPostedDate', 'jobClosureDate', 'openings']
  const stable = rows.size === repeated.size && [...rows].every(([code, row]) => repeated.has(code)
    && stableFields.every(key => row[key] === repeated.get(code)[key]))
  const jobs = [], roles = []
  let roleModuleVerified = false

  if (stable) {
    for (const listing of rows.values()) {
      const endpoints = roleEndpoints(listing)
      if (!endpoints) continue
      if (portalMain(await read(endpoints.sourceUrl, 'html')) !== mainUrl) continue
      if (!roleModuleVerified) {
        const moduleCode = await read(moduleUrl, 'js')
        if (!moduleCode.includes('detail/:reqCode') || !moduleCode.includes('getJobDetails(this.requisitionCode,`' + PEOPLESTRONG_NATIVE_PARTS + '`')) {
          throw contractError('active PeopleStrong role read declaration changed')
        }
        roleModuleVerified = true
      }
      const detail = await read(endpoints.detailUrl, 'json')
      if (detail?.messageCode?.code !== 200 || detail.response?.requisitionCode !== listing.jobCode) continue
      const organization = await read(endpoints.organizationUrl, 'json')
      const role = organization?.messageCode?.code === 200
        ? describeRole(listing, detail.response, organization.response, endpoints.sourceUrl) : null
      if (role) roles.push(role.observation)
      if (role?.job) jobs.push(role.job)
    }
  }

  const empty = stable && rows.size === 0
  const conflicts = roles.filter(role => role.descriptionStatus === 'conflicting-posting-description').length
  const verifiedOpenIndia = roles.filter(role => role.country === 'India' && role.nativeStatus === 'OPEN').length
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source: provider.source, scope: 'configured-public-peoplestrong-tenant', listingComplete: stable,
    configuredBoardRoleCount: stable ? rows.size : null, verifiedOpenIndia: stable ? verifiedOpenIndia : null,
    heldPostingCount: stable ? rows.size - jobs.length : null, companyWideTotal: null,
    roles, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, {
    status: empty ? 'verified-empty' : 'coverage-gap', surface: searchUrl(0), firstParty: true,
    listingComplete: empty, lifecycleCleanupAllowed: false, pagesFetched, verifiedAt: new Date().toISOString(),
    reportedTotal: empty ? 0 : null, indiaFacetCount: empty ? 0 : null,
    reason: !stable ? 'ElasticRun public PeopleStrong roster changed during verification.'
      : empty ? 'ElasticRun configured public PeopleStrong board is empty.'
        : [`ElasticRun configured board reports ${rows.size} postings with ${verifiedOpenIndia} verified open India postings.`,
          conflicts ? `${conflicts} postings have conflicting native descriptions.` : null,
          'Company-wide vacancy totals are unknown.'].filter(Boolean).join(' '),
  })
}
