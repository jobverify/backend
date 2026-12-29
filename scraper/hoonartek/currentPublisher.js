import { nativeCountryName, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { HOONARTEK_CATALOG as provider } from './catalog.js'

const { companyCareerPage: careersUrl, officialJobsApiUrl: embeddedUrl, publicJobBoardUrl: boardUrl,
  publicJobDetailBaseUrl: roleBase } = provider
const origin = new URL(embeddedUrl).origin
const organizationId = 262
const pageSize = 10
const maxPages = 6
const text = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const validId = id => Number.isSafeInteger(id) && id > 0
const roleUrl = id => roleBase + id
const officeCountry = row => nativeCountryName(row?.office?.country)
const officeSignature = office => [text(office?.country).toLowerCase(), text(office?.city), text(office?.state),
  text(office?.name), text(office?.location)]

const proof = (condition, message) => {
  if (!condition) throw Object.assign(new Error('Hoonartek ' + message), {
    failureKind: 'coverage_gap', softFailure: true, abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}

function currentPublisher(html) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const titles = doc.nodes(node => node.tag === 'title')
  const section = doc.nodes(node => node.attrs.id === 'current_openings')
  const scripts = doc.nodes(node => node.tag === 'script' && !node.attrs.src
    && (!node.attrs.type || /^(?:text|application)\/javascript$/i.test(node.attrs.type)))
  const reader = scripts.some(node => {
    const source = node.raw ?? ''
    return /^\s*jQuery\.getJSON\(/m.test(source) && source.includes('jQuery.getJSON("' + embeddedUrl + '"')
      && source.includes('jQuery.each(data.content') && source.includes('v.link') && source.includes('.job_listings')
  })
  return canonical.length === 1 && canonical[0].attrs.href === careersUrl
    && titles.length === 1 && /^Join Hoonartek\b/i.test(text(titles[0].raw))
    && section.length === 1 && doc.nodes(node => /^h[1-4]$/.test(node.tag)
      && doc.text(node) === 'Open Roles at Hoonartek', section[0]).length === 1 && reader
}

function nextData(doc) {
  const scripts = doc.nodes(node => node.tag === 'script' && node.attrs.id === '__NEXT_DATA__' && node.attrs.type === 'application/json')
  if (scripts.length !== 1) return null
  try { return JSON.parse(scripts[0].raw) } catch { return null }
}

function sameEmployer(value) {
  return value?.id === organizationId && value.name === 'Hoonartek' && value.subdomain === 'hoonartek'
    && value.career_page_subdomain === 'hoonartek' && value.domain === 'sensehq.com'
}

function publicNext(page, name) {
  const props = page?.props?.pageProps
  return page?.assetPrefix === '/careers' && page.page === name && props
    && props.preview !== true && props.isIframe !== true && sameEmployer(props.organization) ? props : null
}

function validRoster(rows, count, page) {
  return Number.isSafeInteger(count) && count >= 0 && count <= pageSize * maxPages
    && Array.isArray(rows) && rows.length === Math.min(pageSize, Math.max(0, count - page * pageSize))
    && rows.every(row => validId(row?.id) && row.organization_id === organizationId && text(row.title)
      && text(row.code) && text(row.job_status)) && new Set(rows.map(row => row.id)).size === rows.length
}

const signature = row => JSON.stringify([row.id, row.organization_id, text(row.title), text(row.code), row.job_status,
  text(row.location), row.office?.id ?? null, ...officeSignature(row.office), row.updated_on])
const sameRoster = (left, right) => left.length === right.length
  && left.every((row, index) => signature(row) === signature(right[index]))

function boardPage(html, page = 0) {
  const doc = readNativeDocument(html), next = nextData(doc)
  const props = publicNext(next, page ? '/jobs' : '/')
  const { rows, count } = props?.jobsData ?? {}
  proof(props && (page ? String(next.query?.page) === String(page) && String(next.query?.pageSize) === '10'
    : next.query && Object.keys(next.query).length === 0) && validRoster(rows, count, page), 'public SenseHQ board identity or page scope changed')
  return { doc, rows, count }
}

function paginationAsset(doc) {
  const scripts = doc.nodes(node => node.tag === 'script'
    && /^\/careers\/_next\/static\/chunks\/6893-[a-f\d]+\.js$/i.test(node.attrs.src ?? ''))
  return scripts.length === 1 ? new URL(scripts[0].attrs.src, origin).href : null
}

function declaresPagination(program) {
  return /department:[\w$]+="",location:[\w$]+="",page:[\w$]+=0,pageSize:[\w$]+=10,sortBy:[\w$]+="",orderBy:[\w$]+="ASC",minExp:[\w$]+=0,maxExp:[\w$]+=100,jobType:[\w$]+="",workplaceType:[\w$]+=""/.test(program)
    && /pathname:"\/jobs",query:[\w$]+/.test(program) && /changePage:[\w$]+=>\{[\w$]+\(\{page:[\w$]+\}\)\}/.test(program)
    && program.includes('"/jobs/").concat(')
}

function pageUrl(page) {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize), department: '', location: '', title: '',
    sortBy: '', orderBy: 'ASC', minExp: '0', maxExp: '100', jobType: '', workplaceType: '' })
  return boardUrl + '/jobs?' + query.toString()
}

function qualifiedRole(doc, row) {
  const props = publicNext(nextData(doc), '/job')
  const role = props?.job
  if (!role || role.id !== row.id || role.organization_id !== organizationId || text(role.title) !== text(row.title)
    || text(role.code) !== text(row.code) || text(role.location) !== text(row.location) || !validId(role.office?.id)
    || (row.office?.id != null && role.office.id !== row.office.id)
    || !officeSignature(role.office).every((value, index) => value === officeSignature(row.office)[index])) {
    return { hold: 'native-role-identity-conflict' }
  }
  if (role.job_status !== 'OPEN' || role.is_active !== true || role.is_published !== true || role.is_deleted !== false) {
    return { hold: 'native-role-inactive-or-unpublished' }
  }
  const declaredWorksiteCountry = nativeLocationCountryName(text(role.location))
  if (officeCountry(role) !== 'India' || (declaredWorksiteCountry && declaredWorksiteCountry !== 'India')) {
    return { hold: 'native-worksite-country-conflict', country: declaredWorksiteCountry }
  }
  const description = extractActiveDescription(role.description_external)
  return description ? { role, verifiedIndia: true, description } : { hold: 'missing-native-description', verifiedIndia: true }
}

export async function readCurrentHoonartek({ fetchImpl, signal, maxJobs, now, projectJob }) {
  const allowed = new Set([careersUrl, embeddedUrl])
  const transport = createBoundedPublicCareerTransport({ source: provider.source, fetchImpl, signal, timeoutMs: 120000,
    allowedURL: (url, method, body) => allowed.has(url) && method === 'GET' && body === undefined })
  const read = async url => {
    allowed.add(url)
    const html = await transport.fetchText(url)
    if (/<title[^>]*>\s*(?:Just a moment|Access denied|Attention required|Request unsuccessful)|\bcf-chl-opt\b/i.test(html)) {
      throw Object.assign(new Error('Hoonartek public access challenge at ' + url), {
        accessChallenge: true, abortRetries: true, softFailure: true, upstreamOutage: true,
        failureKind: 'blocked_or_access_denied', lifecycleCleanupAllowed: false,
      })
    }
    return html
  }

  try {
    proof(currentPublisher(await read(careersUrl)), 'current first-party careers delegation changed')
    const { content, total } = await transport.fetchJson(embeddedUrl)
    proof(validRoster(content, total, 0) && content.length > 0 && content.every(row => row.link === roleUrl(row.id)),
      'official embedded roster no longer proves the public role routes')

    const seed = content[0]
    const seedDoc = readNativeDocument(await read(seed.link))
    const seedProps = publicNext(nextData(seedDoc), '/job')
    const boardLinks = seedDoc.nodes(node => node.tag === 'a' && seedDoc.text(node) === 'View All Jobs')
    proof(seedProps?.job?.id === seed.id && seedProps.job.organization_id === organizationId
      && boardLinks.length === 1 && new URL(boardLinks[0].attrs.href, seed.link).href === boardUrl,
    'role page no longer delegates the exact public jobs board')

    const first = boardPage(await read(boardUrl))
    proof(first.count === total && sameRoster(content, first.rows), 'official roster and delegated jobs board disagree')
    const asset = paginationAsset(first.doc)
    proof(asset, 'the public board does not declare the reviewed pagination component')
    allowed.add(asset)
    proof(declaresPagination(await transport.fetchScript(asset)), 'the public board pagination or role path changed')

    async function collect(beginning) {
      const rows = [...beginning.rows]
      const count = beginning.count
      for (let page = 1; page < Math.ceil(count / pageSize); page += 1) {
        const next = boardPage(await read(pageUrl(page)), page)
        proof(next.count === count, 'public board changed its reported count while paging')
        rows.push(...next.rows)
      }
      proof(rows.length === count && new Set(rows.map(row => row.id)).size === count, 'public board reports repeated or missing roles')
      return rows
    }

    const opening = await collect(first)
    const jobs = [], holds = []
    const scrapedAt = now()
    let verifiedIndia = 0, indiaOfficeLabels = 0
    for (const row of opening) {
      if (officeCountry(row) !== 'India') {
        holds.push({ id: row.id, kind: officeCountry(row) ? 'non-india-office-country' : 'unverified-office-country',
          nativeOfficeCountry: row.office?.country ?? null, worksite: row.location ?? null })
        continue
      }
      indiaOfficeLabels += 1
      const doc = row.id === seed.id ? seedDoc : readNativeDocument(await read(roleUrl(row.id)))
      const detail = qualifiedRole(doc, row)
      if (detail.verifiedIndia) verifiedIndia += 1
      if (detail.hold) {
        holds.push({ id: row.id, kind: detail.hold, nativeOfficeCountry: row.office.country,
          worksite: row.location ?? null, ...(detail.country ? { worksiteCountry: detail.country } : {}) })
        continue
      }
      const role = detail.role
      const worksite = text(role.location) || text(role.office.city)
      const location = nativeLocationCountryName(worksite) === 'India' ? worksite : [worksite, 'India'].filter(Boolean).join(', ')
      jobs.push({ ...projectJob({ jobId: String(row.id), title: row.title, sourceUrl: roleUrl(row.id) }, role, scrapedAt),
        location, jobDescription: detail.description,
        sourceDescription: detail.description, sourceCountryEvidence: { method: 'native-sensehq-role-office', country: 'India',
          nativeOfficeCountry: role.office.country, officeId: role.office.id, worksite: role.location ?? null, inference: false },
        sourceDetailComplete: true, sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false })
    }

    const closing = await collect(boardPage(await read(boardUrl)))
    proof(sameRoster(opening, closing), 'public board changed while verifying role details')
    jobs.sort((left, right) => (Date.parse(right.postingDate) || 0) - (Date.parse(left.postingDate) || 0))
    const selected = Number.isSafeInteger(maxJobs) && maxJobs > 0 ? jobs.slice(0, maxJobs) : jobs
    Object.defineProperty(selected, 'nativeCollectionEvidence', { value: {
      source: provider.source, scope: 'configured-sensehq-board', listingComplete: true, configuredBoardTotal: opening.length,
      indiaOfficeLabels, verifiedIndiaWorksites: verifiedIndia, completeIndiaRoleCount: jobs.length, holds,
      companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(selected, {
      status: 'coverage-gap', surface: boardUrl, firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
      pagesFetched: Math.ceil(opening.length / pageSize) + Math.ceil(closing.length / pageSize), reportedTotal: null,
      indiaFacetCount: null, verifiedAt: scrapedAt, reason: `Hoonartek configured board verified ${opening.length} postings. ${holds.length} role records had incomplete or out-of-scope criteria. Company-wide totals are unknown.`,
    })
  } finally {
    transport.close()
  }
}
