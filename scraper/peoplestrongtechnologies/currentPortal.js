import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { normalizeCity } from '../../scraper-support/utils/cityNormalizer.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import {
  PEOPLESTRONG_NATIVE_PARTS,
  projectPeopleStrongHTML,
} from '../../scraper-support/shared/peopleStrongNativePair20261027.js'
import { PEOPLESTRONG_TECHNOLOGIES_CATALOG as provider } from './catalog.js'

const origin = new URL(provider.companyCareerPage).origin
const api = origin + '/api/cp/rest/altone/cp/'
const tenantUrl = api + 'urlinfo'
const searchPageSize = 45
const employerNames = new Set(['PeopleStrong', 'PeopleStrong SaaS', 'PeopleStrong Technologies'])
const nativeSearchUrl = offset => api + 'jobs/v1?offset=' + offset + '&limit=' + searchPageSize

const normalize = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const hierarchy = value => normalize(value).split('>').map(normalize).filter(Boolean)
const date = value => /^(\d{4}-\d{2}-\d{2})(?:$|[ T])/.exec(normalize(value))?.[1] ?? null
const labelList = values => Array.isArray(values)
  ? [...new Set(values.map(value => normalize(typeof value === 'string' ? value : value?.text)).filter(Boolean))]
  : []

export function hasCurrentPeopleStrongPortal(html) {
  const document = readNativeDocument(html ?? '')
  const titles = document.nodes(node => node.tag === 'title' && typeof node.raw === 'string')
  if (titles.some(title => /^(?:Access Denied|Just a Moment|Attention Required|Request Unsuccessful)\b/i.test(normalize(title.raw)))) {
    throw Object.assign(new Error('PeopleStrong public portal returned an access challenge'), {
      accessChallenge: true,
      abortRetries: true,
      softFailure: true,
      upstreamOutage: true,
      failureKind: 'blocked_or_access_denied',
    })
  }
  const apps = document.nodes(node => node.tag === 'app-root' && node.attrs['data-testid'] === 'src-index-app-root-page-1')
  const scripts = document.nodes(node => node.tag === 'script' && node.attrs.type === 'module'
    && /^\/?main-[A-Z0-9]+\.js$/.test(node.attrs.src ?? ''))
  return titles.length === 1 && normalize(titles[0].raw) === 'Candidate Portal'
    && apps.length === 1 && scripts.length === 1
}

function roleDetailUrl(listing) {
  const code = normalize(listing.jobCode)
  if (!/^[a-z0-9/_&-]+$/i.test(code)) return null
  const token = code.replaceAll('/', '_').replaceAll('&', '@')
  const sourceUrl = origin + '/job/detail/' + token
  if (listing.jobDetailUrl !== sourceUrl) return null
  return { code, sourceUrl, nativeUrl: api + 'job/' + token + '/v2?part=' + PEOPLESTRONG_NATIVE_PARTS + '&isReqId=false' }
}

function currentJob(listing, detail, identity) {
  const employer = hierarchy(detail.organizationUnitComplete)[0]
  if (!employerNames.has(employer) || normalize(listing.organizationUnitComplete) !== normalize(detail.organizationUnitComplete)) {
    return null
  }
  if (detail.requisitionCode !== identity.code || normalize(detail.jobTitle) !== normalize(listing.jobTitle)
    || !/^\d+$/.test(String(detail.requisitionId ?? '')) || detail.requisitionStatus !== 'OPEN'
    || normalize(detail.locationHierarchyComplete) !== normalize(listing.locationHierarchyComplete)) return null

  const [country, state, city, worksite] = hierarchy(detail.locationHierarchyComplete)
    .filter(part => !/\bRegion$/i.test(part))
  if (country !== 'India' || !state || !city) return null

  const postingDate = date(detail.CandidatePortalStartDate)
  const closingDate = date(detail.CandidatePortalEndDate)
  if (!postingDate || !closingDate || postingDate !== date(listing.jobPostedDate)
    || closingDate !== date(listing.jobClosureDate)) return null
  const description = projectPeopleStrongHTML(detail.jobDescription)
  if (!description.complete || !description.text) return null

  const qualifications = labelList(detail.qualifications)
  const requiredSkills = labelList(detail.skills)
  const minimum = normalize(detail.minimumExp)
  const maximum = normalize(detail.maximumExp)
  const experienceRequired = minimum && maximum ? minimum + ' - ' + maximum + ' years' : normalize(listing.expRange) || null
  return {
    source: provider.source,
    company: provider.companyName,
    nativeRoleCompany: employer,
    title: normalize(detail.jobTitle),
    department: normalize(detail.departmentHierarchy || listing.organizationUnit) || null,
    location: [worksite, city, state, country].filter(Boolean).join(', '),
    city: normalizeCity(city),
    country,
    jobId: identity.code,
    requisitionId: String(detail.requisitionId),
    sourceUrl: identity.sourceUrl,
    link: identity.sourceUrl,
    applyUrl: identity.sourceUrl,
    employmentType: normalize(detail.employmentType) || null,
    experienceRequired,
    minimumQualification: qualifications.join('; ') || null,
    qualifications,
    requiredSkills,
    postingDate,
    closingDate,
    sourceClosingDateIsExact: false,
    sourceDescription: description.text,
    jobDescription: description.text,
    sourceDetailComplete: true,
    sourceScopeComplete: false,
    lifecycleCleanupAllowed: false,
  }
}

export async function readCurrentPeopleStrongInventory({ fetchImpl, signal }) {
  const routes = new Map([[tenantUrl, 'GET']])
  const transport = createBoundedPublicCareerTransport({ source: provider.source, fetchImpl, signal,
    allowedURL: (url, method, body) => routes.get(url) === method
      && (method === 'POST' ? body === '{}' : body === undefined) })

  async function readRoster() {
    const rows = new Map()
    let total = null
    let pages = 0
    do {
      const url = nativeSearchUrl(rows.size)
      routes.set(url, 'POST')
      const payload = await transport.fetchJson(url, {
        method: 'POST',
        body: '{}',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      })
      const records = payload?.response
      const count = payload?.totalRecords
      if (payload?.messageCode?.code !== 200 || payload.messageCode.messages !== 'success'
        || !Number.isSafeInteger(count) || count < 0 || (total !== null && total !== count)
        || (records !== null && !Array.isArray(records))
        || (records?.length ?? 0) !== Math.min(searchPageSize, count - rows.size)) {
        throw new Error('PeopleStrong native public requisition inventory no longer matches the verified response')
      }
      total = count
      pages += 1
      for (const record of records ?? []) {
        if (!normalize(record?.jobCode) || !normalize(record?.jobTitle) || rows.has(record.jobCode)) {
          throw new Error('PeopleStrong native public requisition inventory repeated or omitted a posting identity')
        }
        rows.set(record.jobCode, record)
      }
    } while (rows.size < total)
    return { total, pages, rows }
  }

  try {
    const tenant = await transport.fetchJson(tenantUrl)
    if (tenant?.messageCode?.code !== 200 || tenant.response?.url !== new URL(origin).hostname
      || tenant.response?.title !== 'PeopleStrong-Careers') {
      throw new Error('PeopleStrong native public tenant no longer matches the verified employer')
    }

    const opening = await readRoster()
    const jobs = []
    for (const listing of opening.rows.values()) {
      if (!employerNames.has(hierarchy(listing.organizationUnitComplete)[0])
        || hierarchy(listing.locationHierarchyComplete)[0] !== 'India') continue
      const identity = roleDetailUrl(listing)
      if (!identity) continue
      routes.set(identity.nativeUrl, 'GET')
      const detail = await transport.fetchJson(identity.nativeUrl)
      const job = detail?.messageCode?.code === 200 && detail.response
        ? currentJob(listing, detail.response, identity) : null
      if (job) jobs.push(job)
    }
    const closing = await readRoster()
    const stable = opening.total === closing.total && [...opening.rows].every(([id, row]) => {
      const matching = closing.rows.get(id)
      return matching && ['jobTitle', 'organizationUnitComplete', 'locationHierarchyComplete', 'jobPostedDate',
        'jobClosureDate', 'jobDetailUrl'].every(field => row[field] === matching[field])
    })
    const empty = stable && closing.total === 0
    const currentJobs = stable ? jobs : []
    return attachInventoryEvidence(currentJobs, {
      status: empty ? 'verified-empty' : 'coverage-gap',
      surface: nativeSearchUrl(0),
      firstParty: true,
      listingComplete: empty,
      lifecycleCleanupAllowed: false,
      pagesFetched: opening.pages + closing.pages,
      reportedTotal: empty ? 0 : null,
      indiaFacetCount: empty ? 0 : null,
      verifiedAt: new Date().toISOString(),
      reason: !stable ? 'peoplestrong-native-requisition-roster-changed'
        : empty ? 'peoplestrong-configured-tenant-empty' : 'peoplestrong-configured-tenant-only',
    })
  } finally {
    transport.close()
  }
}
