import { createHash } from 'node:crypto'
import { isDeepStrictEqual as equal } from 'node:util'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { reconcileRecruitmentStreamedHtml } from '../../scraper-support/utils/recruitmentStreamedHtml.js'

const origin = 'https://www.maxgentechnologies.com'
const careers = origin + '/career'
const roster = 'https://maxgenapi.maxgentechnologies.com/jobs/'
const renderer = '/_next/static/chunks/app/career/page-3cbd21225dfc375c.js'
const endpoints = '/_next/static/chunks/174-a8d71249a2d4c53f.js'
const bundles = new Map([
  [renderer, '91f9a31ad3bde7427d264ef40ab341475b0157681eed6b0f768edb42b4ca459a'],
  [endpoints, '2e0efc6377896bffce653b40c989fb9d1039c0ffa14d2e38dd817d3288710291'],
])
const publisherTitle = 'Careers at Maxgen Technologies | IT Jobs & Internship in Pune Ahmedabad | Maxgen Technologies'
const locations = new Map([
  ['Pune', { city: 'Pune', state: 'Maharashtra' }],
  ['Ahemdabad', { city: 'Ahmedabad', state: 'Gujarat' }],
  ['Ahmedabad', { city: 'Ahmedabad', state: 'Gujarat' }],
])
const employmentTypes = new Map([
  ['full-time', 'Full-time'], ['part-time', 'Part-time'], ['contract', 'Contract'], ['internship', 'Internship'],
])
const blocked = new Set([401, 402, 403, 406, 407, 429, 451])
const media = { html: /^text\/html(?:;|$)/i, script: /^(?:text|application)\/(?:javascript|x-javascript)(?:;|$)/i, json: /^application\/json(?:;|$)/i }
const accept = { html: 'text/html', script: 'application/javascript,text/javascript', json: 'application/json' }
const fault = message => Object.assign(new Error('Maxgen Technologies public careers: ' + message), {
  softFailure: true, abortRetries: true, failureKind: 'coverage_gap', lifecycleCleanupAllowed: false,
})
const need = (ok, message) => { if (!ok) throw fault(message) }
const clean = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
const canonical = (doc, url) =>
  equal(doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href), [url])

function verifiedPublisher(html) {
  const doc = readNativeDocument(html)
  need(equal(activeHead(html).titles, [publisherTitle]) && canonical(doc, careers) &&
    doc.nodes(node => node.tag === 'h2' && doc.text(node) === 'Open Job Positions at Maxgen').length === 1,
  'The company careers page identity changed.')
  for (const source of bundles.keys()) {
    need(doc.nodes(node => node.tag === 'script' && node.attrs.src === source &&
      (!node.attrs.type || /^(?:module|(?:text|application)\/javascript)$/i.test(node.attrs.type))).length === 1,
    'The public jobs renderer or its endpoint module changed.')
  }
}

function readRoster(payload) {
  need(payload?.success === true && Array.isArray(payload.data) && payload.data.length <= 60 &&
    Object.keys(payload).every(key => ['success', 'message', 'data'].includes(key)),
  'The full public jobs envelope changed.')
  const rows = payload.data
  need(rows.every(row => Number.isSafeInteger(row?.id) && row.id > 0 && typeof row.status === 'string' && row.status.trim() &&
    typeof row.slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug)) &&
    new Set(rows.map(row => row.id)).size === rows.length && new Set(rows.map(row => row.slug)).size === rows.length,
  'The public jobs feed contains a malformed or duplicate identity.')
  return rows.filter(row => row.status === 'active').sort((left, right) => left.id - right.id)
}

export function readMaxgenRole(html, row, profile) {
  const url = careers + '/' + row.slug
  const location = locations.get(row.location)
  need(location && clean(row.title) && typeof row.description === 'string', 'The active role lacks explicit worksite or description evidence.')
  const doc = readNativeDocument(reconcileRecruitmentStreamedHtml(html))
  const main = doc.nodes(node => node.tag === 'main')
  const ownHeading = main.length === 1 && doc.nodes(node => ['h1', 'h3'].includes(node.tag) &&
    doc.text(node) === clean(row.title), main[0]).length === 1
  need(canonical(doc, url) && ownHeading &&
    equal(activeHead(html).titles, [clean(row.title) + ' Job opening in ' + row.location + ' | Maxgen Technologies']),
  'The public role title, worksite or URL disagrees with the published listing.')
  const schemas = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .flatMap(node => {
      const model = JSON.parse(node.raw)
      return Array.isArray(model['@graph']) ? model['@graph'] : [model]
    })
  need(schemas.some(model => model?.['@type'] === 'Organization' && model.name === 'Maxgen Technologies Pvt Ltd' &&
    model.url === origin + '/'), 'The role page organization does not match the careers publisher.')
  const bodies = doc.nodes(node => doc.hasClass(node, 'prose'))
  const description = extractActiveDescription(row.description)
  need(bodies.length === 1 && typeof description === 'string' && description.length >= 100 && doc.text(bodies[0]) === description,
    'The public role description is incomplete or disagrees with the feed.')
  need(doc.nodes(node => node.tag === 'button' && /^Apply Now$/i.test(doc.text(node))).length === 1,
    'The active role application entry is not published.')
  const label = [location.city, location.state, 'India'].join(', ')
  const employmentType = employmentTypes.get(row.job_type) ?? null
  return {
    source: profile.source, company: profile.companyName, companyCareerPage: careers, companyDomain: profile.companyDomain,
    jobId: String(row.id), title: clean(row.title), location: label, locations: [label], ...location, country: 'India',
    sourceUrl: url, applyUrl: url, link: url,
    jobDescription: description, department: clean(row.department) || null, employmentType,
    sourceEmploymentType: employmentType ? row.job_type : null, experienceRequired: clean(row.experience_required) || null,
    sourceExperienceRequired: clean(row.experience_required) || null,
    postingDate: null, nativePublicationDate: null, nativeDateUnknown: true,
    sourceNativeClocks: { created: row.created_at ?? null, updated: row.updated_at ?? null },
    sourceNativeLocation: row.location, sourceNativeSalaryText: clean(row.salary_range) || null,
    sourceDetailComplete: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  }
}

export async function runCurrentMaxgen(profile, { fetchImpl = globalThis.fetch, signal, maxJobs = Infinity, onAudit } = {}) {
  need(maxJobs === Infinity || Number.isSafeInteger(maxJobs) && maxJobs >= 0, 'The requested job limit is invalid.')
  const deadline = AbortSignal.any([AbortSignal.timeout(90000), ...(signal ? [signal] : [])])
  let reads = 0
  async function read(url, type) {
    const packet = await boundedDeclaredPublicGet(url, {
      signal: deadline, overflowError: fault('The publisher response exceeds the public read limit.'),
      fetchImpl: async (address, init) => {
        const response = await fetchImpl(address, {
          ...init, credentials: 'omit', cache: 'no-store', headers: { ...init.headers, Accept: accept[type] },
        })
        await requireNativeHttpResponse(response, address, {
          context: 'Maxgen Technologies public careers', signal: init.signal, callerSignal: signal ?? null,
        })
        return response
      },
    })
    reads++
    need(media[type].test(packet.headers['content-type'] ?? ''), 'A public response returned an unexpected content type.')
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(packet.bodyBase64, 'base64'))
  }
  async function snapshot() {
    verifiedPublisher(await read(careers, 'html'))
    for (const [path, digest] of bundles) {
      const bytes = await read(origin + path, 'script')
      need(createHash('sha256').update(bytes).digest('hex') === digest, 'The declared public jobs client changed.')
    }
    return readRoster(JSON.parse(await read(roster, 'json')))
  }

  const opening = await snapshot()
  const qualified = []
  const held = []
  for (const role of opening) {
    const url = careers + '/' + role.slug
    try {
      qualified.push(readMaxgenRole(await read(url, 'html'), role, profile))
    } catch (error) {
      deadline.throwIfAborted()
      if (blocked.has(error.httpStatus)) throw error
      held.push({ id: role.id, slug: role.slug, reason: error.message })
    }
  }
  need(equal(opening, await snapshot()), 'The active public roster changed during role collection.')
  const jobs = qualified.slice(0, maxJobs)
  const complete = held.length === 0 && jobs.length === qualified.length
  for (const job of jobs) job.sourceListingComplete = complete
  const audit = { configuredPublicCount: opening.length, verifiedIndiaCount: qualified.length, held, lifecycleCleanupAllowed: false }
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit })
  if (onAudit) await onAudit(structuredClone(audit))
  deadline.throwIfAborted()
  return attachInventoryEvidence(jobs, {
    status: complete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
    surface: careers, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false, pagesFetched: reads,
    reportedTotal: complete ? jobs.length : null, indiaFacetCount: complete ? jobs.length : null,
    verifiedAt: new Date().toISOString(),
    reason: complete ? 'The employer careers client, active inventory and public role pages reconcile.'
      : 'The active public roster has unqualified role details or a limited return count.',
  })
}
