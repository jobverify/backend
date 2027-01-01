import { isDeepStrictEqual as equal } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { normalizeCity } from '../../scraper-support/utils/cityNormalizer.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readLiteralFlightRecords } from '../../scraper-support/utils/kulaFlight.js'

const ROOT = 'https://www.qburst.com'
const CAREERS = ROOT + '/en-in/company/career/'
const OPENINGS = CAREERS + 'openings/'
const INDEX = ROOT + '/sitemap.xml'
const SITEMAPS = [ROOT + '/en-in-sitemap.xml', ROOT + '/en-sg-sitemap.xml']
const detailPath = /^\/(?:en-in|en-sg)\/company\/career\/openings\/job-details\/([a-z0-9]+(?:-[a-z0-9]+)*)\/$/
const rateLimited = new Set([401, 402, 403, 406, 407, 429, 451])
const fail = message => Object.assign(new Error('QBurst public inventory: ' + message), {
  softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
})
const require = (ok, message) => { if (!ok) throw fail(message) }
const htmlType = /^text\/html(?:;|$)/i
const xmlType = /^(?:text|application)\/xml(?:;|$)/i
const clean = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
const union = values => [...new Set(values)].sort()

function publisherIdentity(html, url, title) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const expectedTitle = clean(title)
  require(expectedTitle && equal(canonical, [url]) && equal(activeHead(html).titles, [expectedTitle]), 'publisher page identity changed')
}

function flight(html) {
  const records = readLiteralFlightRecords(html, { allowEmptyAsyncStreams: true })
  require(records, 'published page has no native render model')
  const nodes = new Set()
  // Read render nodes and their children without executing publisher code or
  // treating arbitrary CMS objects as rendered components.
  function visit(node) {
    if (!Array.isArray(node) || nodes.has(node)) return
    if (node[0] === '$') {
      nodes.add(node)
      visit(node[3]?.children)
      return
    }
    for (const child of node) visit(child)
  }
  for (const record of records.values()) visit(record.value)
  const value = ref => typeof ref === 'string' && /^\$[0-9a-f]+$/.test(ref) ? records.get(ref.slice(1))?.value : ref
  return { records, nodes: [...nodes], value }
}

function sitemapLinks(xml, kind) {
  require(new RegExp('<' + kind + String.raw`\b[^>]*\bxmlns=["']http://www\.sitemaps\.org/schemas/sitemap/0\.9["']`, 'i').test(xml)
    && new RegExp('</' + kind + '>\\s*$', 'i').test(xml) && !/<!DOCTYPE/i.test(xml), 'invalid publisher sitemap')
  return [...xml.matchAll(/<loc>\s*(https:\/\/www\.qburst\.com\/[^<\s]+)\s*<\/loc>/g)].map(match => match[1])
}

function roleSlugs(xml, locale) {
  const links = sitemapLinks(xml, 'urlset')
  require(links.includes(ROOT + '/' + locale + '/company/career/') &&
    links.includes(ROOT + '/' + locale + '/company/career/openings/'), 'sitemap lost the configured careers route')
  const slugs = links.flatMap(link => {
    const url = new URL(link)
    const matched = url.pathname.match(detailPath)
    if (!matched || !url.pathname.startsWith('/' + locale + '/')) return []
    require(url.href === link && !url.search && !url.hash, 'unexpected role URL in sitemap')
    return [matched[1]]
  })
  require(slugs.length > 0 && slugs.length <= 40 && slugs.length === new Set(slugs).size, 'invalid public role roster size')
  return slugs.sort()
}

function countryMatchesLabel(label, country) {
  const aliases = {
    'United States': ['USA', 'US', 'United States'],
    'United Kingdom': ['UK', 'United Kingdom'],
    'United Arab Emirates': ['UAE', 'United Arab Emirates'],
  }
  return (aliases[country] ?? [country]).some(name =>
    label === name || label.startsWith(name + ' - ') || label.endsWith(', ' + name))
}

function hasRoleOverviewCriteria(summary, title, experience) {
  const roleFocus = clean(title.split(/\s+-\s+/).at(-1)).toLowerCase()
  const advertisedRole = /^We (?:are seeking|are looking for) (?:an? )?([^.!?]+?) to\b/i.exec(summary)?.[1]
  return roleFocus.includes(' ') && Boolean(advertisedRole?.toLowerCase().includes(roleFocus))
    && /(?:^|[.!?]\s+)(?:the|this) (?:role|position) (?:covers|involves|focuses on|is responsible for) [^.!?]{40,}/i.test(summary)
    && /^\d+(?:\s*(?:\+|[-–]\s*\d+))?\s*(?:years?|yrs?)$/i.test(experience)
}

export function readQBurstPosting(html, url, observedAt) {
  const { records, nodes, value } = flight(html)
  const attached = nodes.filter(node => node[3]?.job?.job_code && node[3]?.locale === 'en-in' &&
    typeof node[1] === 'string' && node[1].startsWith('$L') &&
    /^I\[89831,\[/.test(records.get(node[1].slice(2))?.raw ?? ''))
  require(attached.length === 1, 'missing or ambiguous native role render')
  const { job, form, dynamicSlug } = attached[0][3]
  const slug = new URL(url).pathname.match(detailPath)?.[1]
  require(slug && dynamicSlug === slug && job.slug === slug &&
    job.job_code?.toLowerCase().replaceAll('/', '-') === slug &&
    Number.isSafeInteger(job.id) && job.id > 0 && /^[a-z0-9]+$/.test(job.documentId ?? ''), 'native role identity changed')
  publisherIdentity(html, url, job.job_title)
  require(job.job_status === 'Approved' && job.is_visible === true, 'native posting is unpublished')
  const descriptions = nodes.filter(node => node[1] === 'script' && node[3]?.type === 'application/ld+json')
  const post = descriptions.flatMap(node => {
    const data = JSON.parse(value(node[3].dangerouslySetInnerHTML?.__html))
    return (data['@graph'] ?? []).filter(entry => entry?.['@type'] === 'JobPosting')
  })
  require(post.length === 1, 'missing or ambiguous role publication metadata')
  const schema = post[0]
  const descriptionHtml = value(job.job_description)
  require(schema.url === url && schema['@id'] === url + '#jobposting' &&
    schema.hiringOrganization?.name === 'QBurst' && schema.hiringOrganization?.['@id'] === ROOT + '/#organization' &&
    clean(schema.title) === clean(job.job_title) && schema.datePosted === job.publishedAt && schema.description === descriptionHtml &&
    typeof job.publishedAt === 'string' && Number.isFinite(Date.parse(job.publishedAt)) &&
    Date.parse(job.publishedAt) <= Date.parse(observedAt) + 60000, 'role metadata contradicts native publisher data')
  if (schema.validThrough != null) {
    require(Number.isFinite(Date.parse(schema.validThrough)) &&
      Date.parse(schema.validThrough) >= Date.parse(observedAt), 'native posting is expired or has an invalid deadline')
  }

  const places = [schema.jobLocation].flat().map(entry => ({
    description: clean(entry?.name), country: clean(entry?.address?.addressCountry?.name ?? entry?.address?.addressCountry),
  }))
  const providerPlaces = job.office_locations?.map(place => clean(place.value))
  require(places.length > 0 && Array.isArray(providerPlaces) &&
    equal(union(providerPlaces), union(places.map(place => place.description))) &&
    places.every(place => place.country && countryMatchesLabel(place.description, place.country)), 'role worksite scope is unverified')

  const indiaWorksites = places.filter(place => place.country === 'India')
  const description = extractActiveDescription(descriptionHtml)
  const summary = extractActiveDescription(job.hero_banner?.description)
  const criteria = clean(description?.replace(/\b(?:responsibilities|requirements|qualifications|job description)\s*:?\s*/gi, ''))
  const title = clean(job.job_title)
  const experienceRequired = clean(job.hero_banner?.experience) || null
  const hasRoleForm = Number.isSafeInteger(form?.id) && form.id > 0 && Array.isArray(form.field) && form.field.length > 0
  const sourceDetailComplete = hasRoleForm && (criteria.length >= 120 || hasRoleOverviewCriteria(summary, title, experienceRequired))
  const location = indiaWorksites.length > 1 ? 'Multiple Cities, India' : indiaWorksites[0]?.description ?? null
  const city = indiaWorksites.length === 1 && /^India - /.test(location) ? location.slice(8) : null
  return {
    source: 'qburstindia', company: 'Qburst India', companyCareerPage: CAREERS, companyDomain: 'qburst.com',
    jobId: job.job_code, requisitionId: job.job_code, platformJobId: job.id, title,
    location, city: city ? normalizeCity(city) || city : null, country: indiaWorksites.length ? 'India' : null,
    locations: indiaWorksites.map(place => place.description), sourceNativeWorksites: places,
    postingDate: job.publishedAt, nativePublicationDate: job.publishedAt, nativeCreatedAt: job.createdAt ?? null,
    nativeUpdatedAt: job.updatedAt ?? null, closingDate: schema.validThrough ?? null, publicationDateQualified: true,
    sourceUrl: url, applyUrl: hasRoleForm ? url : null, link: url, sourceRoleFormId: hasRoleForm ? form.id : null,
    experienceRequired, department: clean(job.department?.name) || null,
    requiredSkills: union((job.skills ?? []).map(skill => clean(skill.name)).filter(skill => skill && !/^none$/i.test(skill))),
    jobDescription: [...new Set([summary, criteria ? description : null].filter(Boolean))].join('\n\n'),
    sourceDetailComplete, sourceScopeComplete: false, lifecycleCleanupAllowed: false, scrapedAt: observedAt,
  }
}

export async function runCurrentQBurst({ fetchImpl = globalThis.fetch, signal, maxJobs = Infinity, now, onAudit, onRecords } = {}) {
  const deadline = AbortSignal.any([AbortSignal.timeout(90000), ...(signal ? [signal] : [])])
  const observedAt = new Date(typeof now === 'function' ? now() : now ?? Date.now()).toISOString()
  let requests = 0
  let bytes = 0
  let nextRequest = 0
  async function read(url, type) {
    require(requests < 55, 'public request limit reached')
    if (Date.now() < nextRequest) await delay(nextRequest - Date.now(), undefined, { signal: deadline })
    nextRequest = Date.now() + 500
    requests++
    const packet = await boundedDeclaredPublicGet(url, {
      signal: deadline, overflowError: fail('publisher response exceeded read limit'),
      fetchImpl: async (address, init) => {
        const response = await fetchImpl(address, {
          ...init, cache: 'no-store', credentials: 'omit',
          headers: { ...init.headers, Accept: type === htmlType ? 'text/html' : 'application/xml,text/xml' },
        })
        await requireNativeHttpResponse(response, address, {
          context: 'QBurst public career document', signal: init.signal, callerSignal: signal ?? null,
        })
        return response
      },
    })
    require(type.test(packet.headers['content-type'] ?? ''), 'unexpected publisher content type')
    const entity = Buffer.from(packet.bodyBase64, 'base64')
    bytes += entity.length
    require(bytes <= 64 * 1024 * 1024, 'publisher source exceeded aggregate read limit')
    return new TextDecoder('utf-8', { fatal: true }).decode(entity)
  }

  async function roster() {
    publisherIdentity(await read(CAREERS, htmlType), CAREERS, 'Careers | QBurst')
    const board = await read(OPENINGS, htmlType)
    publisherIdentity(board, OPENINGS, 'Job Openings | QBurst')
    require(flight(board).nodes.some(node => node[3]?.__component === 'careers.job-listing' &&
      node[3]?.locale === 'en-in'), 'publisher vacancy component changed')
    const index = sitemapLinks(await read(INDEX, xmlType), 'sitemapindex')
    require(SITEMAPS.every(url => index.includes(url)), 'publisher sitemap handoff changed')
    const india = roleSlugs(await read(SITEMAPS[0], xmlType), 'en-in')
    const singapore = roleSlugs(await read(SITEMAPS[1], xmlType), 'en-sg')
    require(equal(india, singapore), 'publisher locale rosters disagree')
    return india
  }

  const opening = await roster()
  const observed = []
  const holds = []
  for (const slug of opening) {
    const url = OPENINGS + 'job-details/' + slug + '/'
    try {
      const job = readQBurstPosting(await read(url, htmlType), url, observedAt)
      observed.push(job)
      if (job.country === 'India' && !job.sourceDetailComplete) {
        const reason = job.applyUrl ? 'public role description has insufficient duties or requirements' : 'public role application form is unavailable'
        holds.push({ slug, reason })
      }
    } catch (error) {
      deadline.throwIfAborted()
      if (rateLimited.has(error.httpStatus)) throw error
      holds.push({ slug, reason: error.message })
    }
  }
  require(new Set(observed.map(row => row.jobId)).size === observed.length, 'duplicate native role identity')
  require(equal(opening, await roster()), 'publisher sitemap changed during role collection')
  const eligible = observed.filter(job => job.country === 'India' && job.sourceDetailComplete)
  const jobs = eligible.slice(0, maxJobs)
  const complete = holds.length === 0 && jobs.length === eligible.length
  for (const job of jobs) job.sourceListingComplete = complete
  const audit = {
    publishedRosterSize: opening.length, qualifiedIndiaCount: eligible.length, nativeObservations: observed,
    roleHolds: holds, requests, lifecycleCleanupAllowed: false,
  }
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit })
  if (onAudit) await onAudit(structuredClone(audit))
  if (onRecords) await onRecords(structuredClone(observed))
  deadline.throwIfAborted()
  return attachInventoryEvidence(jobs, {
    status: complete ? 'complete-inventory' : 'coverage-gap',
    surface: OPENINGS, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false,
    reportedTotal: complete ? opening.length : null,
    indiaFacetCount: complete ? jobs.length : null, pagesFetched: requests, verifiedAt: observedAt,
    reason: complete ? 'Both locale sitemaps and each public role agree on the configured inventory.' :
      'The published QBurst roster has unresolved role details or a limited return count.',
  })
}
