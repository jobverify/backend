import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { TRINAMIX_CATALOG } from './catalog.js'

const { source, homepageUrl, companyCareerPage, companyDomain, companyName } = TRINAMIX_CATALOG
const api = 'https://public.zwayam.com/'
const boardDomain = 'careers.trinamix.com'
const tenant = 15787
const companyId = 'MTU3ODc='
const clientPath = 'main.db919a11284ea55d.js'
const clientHash = '9ce9ea850fa1646a54f2625c4aa11cf1e4e988207e51e742f5400b455b9885d3'
const pageSize = 10
const maxRows = 100
const maxReads = 8 + 2 * Math.ceil(maxRows / pageSize) + 2 * maxRows
const deniedStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const publishedLocations = new Map([
  ['Pune, Maharashtra', { city: 'Pune', state: 'Maharashtra', country: 'India' }],
  ['Hyderabad, Telangana', { city: 'Hyderabad', state: 'Telangana', country: 'India' }],
  ['San Jose, USA', { city: 'San Jose', state: 'California', country: 'United States' }],
])
const workModes = new Map([['Remote', 'Remote'], ['Hybrid', 'Hybrid'], ['In Office/On-site', 'On-site']])
const media = { html: /^text\/html(?:;|$)/i, script: /^(?:application|text)\/(?:javascript|x-javascript)(?:;|$)/i, json: /^application\/json(?:;|$)/i }
const accept = { html: 'text/html', script: 'application/javascript', json: 'application/json' }
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const object = value => value && typeof value === 'object' && !Array.isArray(value)

const coverageGap = message => Object.assign(new Error('Trinamix public careers: ' + message), {
  softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
})
const requireProof = (condition, message) => {
  if (!condition) throw coverageGap(message)
}
const deferredDetail = id => ({ id, reason: 'Detail collection stopped after a provider access denial.' })

function verifyCompanyPages(home, board) {
  const homepage = readNativeDocument(home)
  const titles = activeHead(home).titles
  requireProof(titles.length === 1 && /\bTrinamix\b/.test(titles[0]) &&
    homepage.nodes(node => node.tag === 'a' && node.attrs.href === companyCareerPage &&
      /^(?:Careers|Explore Careers)$/.test(homepage.text(node))).length > 0, 'The company site no longer declares this careers board.')
  const careers = readNativeDocument(board)
  requireProof(isDeepStrictEqual(activeHead(board).titles, ['Careers - Trinamix']) &&
    careers.nodes(node => node.tag === 'base' && node.attrs.href === '/trinamix/').length === 1 &&
    careers.nodes(node => node.tag === 'script' && node.attrs.src === clientPath &&
      node.attrs.type === 'module').length === 1, 'The career site or published recruiting client changed.')
}

export function readTrinamixWorksite(row) {
  const listed = publishedLocations.get(row.location)
  if (row.worksites == null) return listed ?? null
  if (!Array.isArray(row.worksites) || row.worksites.length !== 1) return null
  const site = row.worksites[0]
  if (!site || site.jobId !== row.id || site.companyId !== tenant || site.location !== row.location) return null
  const place = { city: clean(site.city), state: clean(site.state), country: clean(site.country) }
  if (!['India', 'United States'].includes(place.country) || !place.city || !place.state) return null
  if (site.formattedLocation !== [place.city, place.state, place.country].join(', ')) return null
  if (listed) return isDeepStrictEqual(listed, place) ? place : null
  return row.location === 'Remote' ? place : null
}

function readRosterPage(payload, offset) {
  const page = payload?.data
  requireProof(payload?.code === 200 && Array.isArray(page?.data) && Number.isSafeInteger(page.totalCount) &&
    page.totalCount >= 0 && page.totalCount <= maxRows && offset <= page.totalCount &&
    page.data.length === Math.min(pageSize, page.totalCount - offset) &&
    page.hasMoreData === (offset + page.data.length < page.totalCount), 'The published search count or continuation changed.')
  const rows = page.data.map(hit => {
    const record = hit?._source
    requireProof(record?.companyId === tenant && Number.isSafeInteger(record.id) && record.id > 0 &&
      String(record.id) === hit._id && record.status === 1 && record.displayStatus === 'Open' &&
      typeof record.jobUrl === 'string' && /^[a-z0-9]+(?:-+[a-z0-9]+)*$/.test(record.jobUrl) &&
      clean(record.jobTitle) && clean(record.location), 'The public roster contains an invalid posting identity or state.')
    return {
      id: record.id, slug: record.jobUrl, title: clean(record.jobTitle), location: clean(record.location),
      worksites: record.jobLocationRecord ?? null, workMode: clean(record.workMode) || null,
      department: clean(record.departmentName) || null, createdAt: record.createdDate, createdDate: record.createDate,
      updatedAt: record.modifiedDate ?? null,
    }
  })
  return { rows, total: page.totalCount }
}

export function readTrinamixRole(detail, custom, row, site) {
  requireProof(detail?.companyId === tenant && detail.id === row.id && detail.jobUrl === row.slug &&
    detail.status === 1 && clean(detail.jobTitle) === row.title && clean(detail.location) === row.location &&
    detail.createdDate === row.createdAt && detail.createDate === row.createdDate,
  'The published role disagrees with its listing identity, worksite or creation date.')
  const fields = detail.jobConfigurationData
  requireProof(object(fields) && clean(fields.Location) === row.location,
    'The role display fields lack a matching published worksite.')
  const additional = custom?.reponseObject?.customDetails
  requireProof(custom?.responseCode === 200 && object(additional), 'The published additional role criteria are unavailable.')
  const description = extractActiveDescription(fields['Job Description'])
  const responsibilities = extractActiveDescription(fields['Roles & Responsibilities'])
  requireProof((description?.length ?? 0) >= 100 || (responsibilities?.length ?? 0) >= 100,
    'The published role lacks a complete description or responsibilities.')
  const published = [...Object.entries(fields), ...Object.entries(additional)]
    .map(([label, value]) => [label, extractActiveDescription(value)])
    .filter(([, value]) => value)
  const url = companyCareerPage + 'jobview/' + row.slug
  const location = [site.city, site.state, site.country].join(', ')
  return {
    source, company: companyName, companyDomain, companyCareerPage, atsPlatform: 'zwayam',
    jobId: String(row.id), title: row.title, ...site, location, locations: [location],
    sourceNativeLocation: row.location, sourceNativeWorkMode: row.workMode,
    remoteStatus: workModes.get(row.workMode) ?? null, department: row.department,
    experienceRequired: clean(fields.Experience) || null, sourceExperienceRequired: clean(fields.Experience) || null,
    sourceUrl: url, applyUrl: url, link: url,
    jobDescription: published.map(([label, value]) => label + '\n' + value).join('\n\n'),
    postingDate: null, nativePublicationDate: null, nativeDateUnknown: true,
    sourceNativeCreatedDate: row.createdDate, sourceNativeCreatedAt: row.createdAt,
    sourceDetailComplete: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  }
}

export async function collectTrinamixRoles(rows, read, signal) {
  const eligible = []
  const held = []
  const candidates = []
  let outsideIndia = 0
  for (const row of rows) {
    const site = readTrinamixWorksite(row)
    if (!site) held.push({ id: row.id, reason: 'The public posting lacks a qualified worksite.' })
    else if (site.country === 'India') candidates.push({ row, site })
    else outsideIndia++
  }

  let blocked = null
  const batchSize = 3
  for (let start = 0; start < candidates.length; start += batchSize) {
    const batch = await Promise.all(candidates.slice(start, start + batchSize).map(async ({ row, site }) => {
      try {
        const detail = await read(api + 'jobs-service/v1/jobs/careersite', 'json', {
          jobUrl: row.slug, externalSource: 'CAREERSITE', campusUrl: 'empty', companyId: String(tenant), jobId: row.id,
        })
        if (blocked) return { hold: deferredDetail(row.id) }
        signal?.throwIfAborted()
        const custom = await read(api + 'requisition_service/getReqFieldsForCareersSite/' + row.id + '/' + tenant, 'json')
        return { job: readTrinamixRole(detail, custom, row, site) }
      } catch (error) {
        const denied = deniedStatuses.has(error.httpStatus) || error.accessChallenge
        // A denial can arrive while another job is finishing its first public read.
        // Let already-verified jobs finish without starting a new request after it.
        if (denied && !blocked) {
          blocked = { id: row.id, httpStatus: error.httpStatus ?? null, url: error.requestedUrl ?? null }
        }
        return { hold: { id: row.id, reason: error.message } }
      }
    }))
    signal?.throwIfAborted()
    for (const result of batch) {
      if (result.job) eligible.push(result.job)
      else held.push(result.hold)
    }
    if (blocked) {
      for (const { row } of candidates.slice(start + batchSize)) {
        held.push(deferredDetail(row.id))
      }
      break
    }
  }
  return { eligible, held, blocked, outsideIndia }
}

export async function runCurrentTrinamix({
  fetchImpl = globalThis.fetch, signal, maxJobs = Infinity, now = () => new Date().toISOString(),
} = {}) {
  requireProof(maxJobs === Infinity || Number.isSafeInteger(maxJobs) && maxJobs >= 0, 'Invalid output limit.')
  const deadline = AbortSignal.any([AbortSignal.timeout(120000), ...(signal ? [signal] : [])])
  const responses = []
  let reads = 0

  async function read(url, type, body, form = false) {
    requireProof(++reads <= maxReads, 'The public read budget was reached.')
    const receipt = await boundedDeclaredPublicRead(url, {
      signal: deadline, overflowError: coverageGap('The publisher response exceeded the read limit.'),
      request: body ? { method: 'POST', body: JSON.stringify(body) } : { method: 'GET' },
      async fetchImpl(address, init) {
        const headers = new Headers(init.headers)
        headers.set('Accept', accept[type])
        headers.set('User-Agent', 'Mozilla/5.0 (compatible; Jobverify inventory check)')
        let data = init.body
        if (form) {
          headers.delete('Content-Type')
          data = new FormData()
          for (const [key, value] of Object.entries(body)) data.set(key, typeof value === 'string' ? value : JSON.stringify(value))
        } else if (body) {
          headers.set('Content-Type', 'application/json')
        }
        const response = await fetchImpl(address, { ...init, headers, body: data, credentials: 'omit' })
        await requireNativeHttpResponse(response, address, { context: 'Trinamix public careers', signal: init.signal, callerSignal: signal })
        return response
      },
    })
    requireProof(media[type].test(receipt.headers['content-type'] ?? ''), 'A public response representation changed.')
    const bytes = Buffer.from(receipt.bodyBase64, 'base64')
    responses.push({ url, status: receipt.status, sha256: createHash('sha256').update(bytes).digest('hex') })
    const raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return type === 'json' ? JSON.parse(raw) : raw
  }

  async function verifyAuthority() {
    verifyCompanyPages(await read(homepageUrl, 'html'), await read(companyCareerPage, 'html'))
    const client = await read(companyCareerPage + clientPath, 'script')
    requireProof(createHash('sha256').update(client).digest('hex') === clientHash, 'The public Angular recruiting client changed.')
    const configuration = await read(api + 'data-service/v2/company/' + tenant + '/careersite-configurations', 'json')
    const employer = configuration?.reponseObject?.company
    requireProof(configuration?.responseCode === 200 && employer?.id === tenant && employer.companyName === 'Trinamix' &&
      employer.domainName === boardDomain && employer.careerSiteUrl === boardDomain &&
      new URL(employer.website).href === homepageUrl, 'The public company configuration disagrees with the publisher.')
  }

  async function roster() {
    const get = async offset => readRosterPage(await read(api + 'jobs/search', 'json', {
      filterCri: { paginationStartNo: offset, selectedCall: 'sort', sortCriteria: { name: 'modifiedDate', isAscending: false }, anyOfTheseWords: '' },
      domain: boardDomain, companyId,
    }, true), offset)
    const first = await get(0)
    const rows = [...first.rows]
    for (let offset = pageSize; offset < first.total; offset += pageSize) {
      const page = await get(offset)
      requireProof(page.total === first.total, 'The public search count changed between pages.')
      rows.push(...page.rows)
    }
    requireProof(rows.length === first.total && new Set(rows.map(row => row.id)).size === rows.length &&
      new Set(rows.map(row => row.slug)).size === rows.length, 'The public roster contains duplicate or missing identities.')
    return rows.sort((left, right) => left.id - right.id)
  }

  await verifyAuthority()
  const opening = await roster()
  const { eligible, held, blocked, outsideIndia } = await collectTrinamixRoles(opening, read, deadline)
  if (!blocked) {
    requireProof(isDeepStrictEqual(opening, await roster()), 'The public roster changed during detail collection.')
    await verifyAuthority()
  }
  deadline.throwIfAborted()
  const jobs = eligible.slice(0, maxJobs)
  const complete = !blocked && opening.length > 0 && held.length === 0 && jobs.length === eligible.length
  for (const job of jobs) job.sourceListingComplete = complete
  attachSourceObservationEvidence(jobs, {
    source, recordKind: 'vacancy-rows', observedRecordCount: opening.length,
    observedVacancyCount: opening.length, sourceScopeComplete: false,
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', {
    value: {
      ...jobs.nativeCollectionEvidence, publicCount: opening.length, qualifiedIndiaCount: eligible.length,
      outsideIndiaCount: outsideIndia, held, blocked, responses, lifecycleCleanupAllowed: false,
    },
    configurable: true,
  })
  return attachInventoryEvidence(jobs, {
    status: complete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
    surface: companyCareerPage, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false, pagesFetched: reads,
    reportedTotal: complete ? (jobs.length ? opening.length : 0) : null,
    indiaFacetCount: complete ? jobs.length : null, verifiedAt: new Date(now()).toISOString(),
    reason: blocked ? 'The provider denied a public detail request after collection had started.'
      : complete ? 'Both public Zwayam rosters agreed with the India role details and qualified worksites.'
        : 'The public board is empty, has held postings or the caller limited the result.',
  })
}
