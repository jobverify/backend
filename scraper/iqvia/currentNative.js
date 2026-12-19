import { createHash } from 'node:crypto'
import { readNativeDocument, extractActiveDescription } from '../../scraper-support/utils/activeNativeHtml.js'
import { readLiteralFlightRecords } from '../../scraper-support/utils/kulaFlight.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const ORIGIN = 'https://jobs.iqvia.com'
const JOBS = `${ORIGIN}/en/jobs`
// Current active JobCard module 35576 renders /jobs/{instance_id} through its
// locale-aware link. Fail closed when that declared program changes.
const ROUTE_CLIENTS = [
  { url: `${ORIGIN}/_next/static/chunks/6245-24d5a5525a17fb26.js`, sha256: '730a8dce4a2c46eac25360d8683cf74788fdb2f55823a9bff06228f5e02b5857' },
  { url: `${ORIGIN}/_next/static/chunks/498-b5eb14b8e234e7a3.js`, sha256: '32b19156560ec01b8e6aa882edc93ca8cbed853df678f1998ed12dfcbe92dd1a' },
]
// Module 38206 supplies the complete server model to JobsProvider; module
// 95776 filters its typed countries. The page module sorts/slices that array
// and increases the visible slice by twelve without fetching another page.
const INVENTORY_CLIENTS = [
  { url: `${ORIGIN}/_next/static/chunks/5530-5d67379f575ed736.js`, sha256: '83de7e6fed453214b960fffb71110719b5dc4e590ba2d07382bc77595d1c925d' },
  { url: `${ORIGIN}/_next/static/chunks/app/%5Blocale%5D/jobs/page-adc8ac852eb43e34.js`, sha256: 'cd6f5bfc4a6d3c4b8bcf827a60ebebfc8343c22400e45857ffc458f37de0b47e' },
]
const hash = value => createHash('sha256').update(value).digest('hex')
const fail = message => { throw Object.assign(new Error(`IQVIA current native ${message}`), {
  abortRetries: true, softFailure: true, failureKind: 'coverage_gap', lifecycleCleanupAllowed: false,
}) }
const requireNative = (condition, message) => { if (!condition) fail(message) }
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right)
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const text = value => typeof value === 'string' && value.trim() === value && value.length > 0

function readPage(html) {
  const document = readNativeDocument(html)
  const scripts = document.nodes(node => node.tag === 'script' && !node.attrs.src
    && (!node.attrs.type || /^(?:text|application)\/javascript$/i.test(node.attrs.type)))
  const frames = scripts.filter(node => node.raw?.trim().startsWith('self.__next_f.push('))
  if (!frames.length) return { document, records: null }
  const records = readLiteralFlightRecords(frames.map(node => `<script>${node.raw}</script>`).join(''))
  return { document, records }
}
function models(records, predicate) {
  const found = []
  const visit = value => {
    if (!value || typeof value !== 'object') return
    if (predicate(value)) found.push(value)
    for (const child of Object.values(value)) visit(child)
  }
  for (const record of records?.values() || []) if (record.kind === 'model') visit(record.value)
  if (!found.length) return null
  requireNative(new Set(found.map(value => JSON.stringify(value))).size === 1, 'model is conflicting')
  return found[0]
}
function assertPage(document, url) {
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const titles = document.nodes(node => node.tag === 'title')
  requireNative(canonicals.length === 1 && canonicals[0].attrs.href === url, 'canonical identity is unavailable or changed')
  requireNative(titles.length === 1 && /\bIQVIA\b/.test(titles[0].raw || ''), 'publisher title identity is unavailable')
}

function readInventoryCensus(document, records, model, clients, route) {
  // Older reviewed route fixtures have no reviewed inventory programme.
  if (route.url !== ROUTE_CLIENTS[1].url) return null
  requireNative(INVENTORY_CLIENTS.every(client => clients.filter(url => url === client.url).length === 1), 'census client declarations changed')
  const owners = []
  const visit = value => {
    if (!value || typeof value !== 'object') return
    if (Array.isArray(value) && value[0] === '$' && value[3] === model) owners.push(value)
    for (const child of Object.values(value)) visit(child)
  }
  for (const record of records.values()) if (record.value) visit(record.value)
  const reference = owners.length === 1 && /^\$L([a-f\d]+)$/i.exec(owners[0][1])
  let provider
  try {
    const raw = reference && records.get(reference[1])?.raw
    if (raw?.startsWith('I[')) provider = JSON.parse(raw.slice(1))
  } catch { /* A changed import cannot certify the supplied inventory. */ }
  requireNative(provider?.[0] === 38206 && provider[2] === 'JobsProvider'
    && Array.isArray(provider[1]) && provider[1].includes('static/chunks/5530-5d67379f575ed736.js'), 'census JobsProvider binding changed')
  const sections = document.nodes(node => node.tag === 'section' && node.attrs.id === 'job-listing')
  requireNative(sections.length === 1, 'census active listing section unavailable')
  const nodes = []
  const visitNode = node => {
    if (typeof node === 'string' || node.inert) return
    nodes.push(node); node.children.forEach(visitNode)
  }
  visitNode(sections[0])
  const counts = nodes.filter(node => node.tag === 'p')
    .map(node => /^Showing\s+1\s*-\s*([\d,]+)\s+of\s+([\d,]+)\s+jobs$/i.exec(document.text(node))).filter(Boolean)
  const total = model.jobs.length, shown = Math.min(12, total)
  const number = value => Number(value.replace(/,/g, ''))
  requireNative(counts.length >= 1 && counts.every(count => number(count[1]) === shown && number(count[2]) === total), 'census visible total differs from supplied model')
  const progress = nodes.filter(node => node.attrs.role === 'progressbar')
  requireNative(progress.length === 1 && progress[0].attrs['aria-valuemin'] === '0'
    && progress[0].attrs['aria-valuemax'] === String(total) && progress[0].attrs['aria-valuenow'] === String(shown), 'census progress total differs from supplied model')
  return { reportedTotal: total, indiaInstances: model.jobs.filter(row => row.job_location.address.country === 'India').length,
    providerModule: 38206, pagination: 'local-array-slice', clients: INVENTORY_CLIENTS.map(client => ({ ...client })) }
}

// Passive Cloudflare JavaScript detection occurs after a successful response.
// This qualifies only an active current native model at its own canonical URL;
// the caller still rejects visible challenges and subsequently validates data.
export function hasCurrentIqviaEnvelope(html, url) {
  const { document, records } = readPage(html)
  if (!records) return false
  const catalog = url === JOBS && models(records, value => Array.isArray(value.jobs) && Object.hasOwn(value, 'children'))
  const own = /^https:\/\/jobs\.iqvia\.com\/en\/jobs\/R\d+-\d+$/.test(url)
    && models(records, value => plain(value.job) && text(value.job.instance_id))
  if (!catalog && !own) return false
  assertPage(document, url)
  return true
}

export function readCurrentIqviaListing(html) {
  const { document, records } = readPage(html)
  if (!records) return null
  const model = models(records, value => Array.isArray(value.jobs) && Object.hasOwn(value, 'children'))
  if (!model) return null
  assertPage(document, JOBS)
  requireNative(model.jobs.length <= 10000, 'listing model exceeds the bounded instance count')
  const clients = document.nodes(node => node.tag === 'script' && node.attrs.src)
    .map(node => new URL(node.attrs.src, ORIGIN).href)
  const routeClients = clients.flatMap(url => ROUTE_CLIENTS.filter(client => client.url === url))
  requireNative(routeClients.length === 1, 'declared route client identity changed')
  const route = routeClients[0]
  const seen = new Set()
  for (const row of model.jobs) {
    const match = typeof row?.instance_id === 'string' && /^(R\d+)-\d+$/.exec(row.instance_id)
    requireNative(match && row.job_req_id === match[1] && !seen.has(row.instance_id) && text(row.job_title), 'listing instance identity is invalid or duplicated')
    seen.add(row.instance_id)
    requireNative(plain(row.job_location?.address) && text(row.job_location.address.country), 'listing has an unresolved worksite country')
  }
  return { rows: model.jobs, routeClient: route.url, routeClientSha256: route.sha256, modelSha256: hash(JSON.stringify(model.jobs)),
    inventoryProof: readInventoryCensus(document, records, model, clients, route) }
}

function readDescription(records, value, seen = new Set()) {
  requireNative(typeof value === 'string', 'full description is unavailable')
  const reference = /^\$([a-f\d]+)$/i.exec(value)
  if (!reference) return value
  requireNative(!seen.has(reference[1]), 'description reference is cyclic')
  seen.add(reference[1])
  const record = records.get(reference[1])
  requireNative(record && typeof record.value === 'string', 'description reference is unavailable')
  return record.kind === 'text' ? record.value : readDescription(records, record.value, seen)
}
function extractDetail(html, listing) {
  const sourceUrl = `${JOBS}/${listing.instance_id}`
  const { document, records } = readPage(html)
  requireNative(records, 'own detail model is unavailable')
  assertPage(document, sourceUrl)
  const own = models(records, value => plain(value.job) && text(value.job.instance_id))?.job
  requireNative(own && own.instance_id === listing.instance_id && own.job_req_id === listing.job_req_id
    && own.job_title === listing.job_title && same(own.job_location, listing.job_location)
    && own.date_posted === listing.date_posted, 'own instance, requisition, title, date or worksite identity differs from listing')
  const schemas = document.nodes(node => node.tag === 'script' && node.attrs.id === 'job-posting-schema'
    && node.attrs.type === 'application/ld+json' && !node.attrs.src)
  requireNative(schemas.length === 1, 'own JobPosting identity is unavailable or ambiguous')
  let schema
  try { schema = JSON.parse(schemas[0].raw) } catch { fail('own JobPosting JSON is malformed') }
  requireNative(schema['@context'] === 'https://schema.org' && schema['@type'] === 'JobPosting'
    && schema.url === sourceUrl && schema.title === own.job_title
    && schema.identifier?.name === 'IQVIA' && schema.identifier?.value === own.job_req_id
    && schema.datePosted === own.date_posted, 'own JobPosting identity differs from native instance')
  requireNative(schema.hiringOrganization?.['@type'] === 'Organization' && schema.hiringOrganization.name === 'IQVIA'
    && schema.hiringOrganization.sameAs === 'https://www.iqvia.com', 'own employer identity is unavailable or changed')
  const address = own.job_location.address, place = schema.jobLocation
  requireNative(place?.['@type'] === 'Place' && place.address?.['@type'] === 'PostalAddress'
    && address.country === 'India' && place.address.addressCountry === 'India'
    && (address.city || null) === (place.address.addressLocality || null)
    && (address.region || null) === (place.address.addressRegion || null), 'own independently typed country or worksite differs')
  const headings = document.nodes(node => node.tag === 'h1')
  requireNative(headings.length === 1 && document.text(headings[0]) === own.job_title.replace(/\s+/g, ' ').trim(), 'own visible title identity differs')
  const description = readDescription(records, own.job_description)
  const jobDescription = extractActiveDescription(description)
  requireNative(jobDescription, 'own full description and criteria are unavailable')
  requireNative(jobDescription === extractActiveDescription(schema.description), 'own full description disagrees with JobPosting')
  const apply = new URL(own.application_url)
  requireNative(apply.protocol === 'https:' && apply.hostname === 'iqvia.wd1.myworkdayjobs.com'
    && apply.pathname.startsWith('/IQVIA/job/') && new RegExp(`_${own.job_req_id}(?:-\\d+)?$`).test(apply.pathname)
    && !apply.search && !apply.hash, 'own declared application identity changed')
  return { title: own.job_title, location: [address.city, address.region, address.country].filter(Boolean).join(', '),
    city: address.city || null, country: address.country, jobId: own.instance_id, requisitionId: own.job_req_id,
    sourceUrl, applyUrl: apply.href, postingDate: own.date_posted, workplaceType: null, requiredSkills: [], jobDescription,
    nativeTitle: own.job_title, nativeLocation: structuredClone(address), nativeRequisitionId: own.job_req_id,
    nativeInstanceId: own.instance_id, nativeEmploymentType: own.employment_type,
    nativeFullDescription: description, nativeEmployer: structuredClone(schema.hiringOrganization),
    nativeJobPosting: structuredClone(schema) }
}

export async function runCurrentIqvia({ opening, read, normalize, signal, callerSignal = signal }) {
  const validateRoute = async model => {
    const route = ROUTE_CLIENTS.find(client => client.url === model.routeClient && client.sha256 === model.routeClientSha256)
    requireNative(route && hash(await read(route.url)) === route.sha256, 'route client program changed')
    for (const client of model.inventoryProof?.clients || []) {
      requireNative(INVENTORY_CLIENTS.some(reviewed => same(reviewed, client))
        && hash(await read(client.url)) === client.sha256, 'census client program changed')
    }
  }
  await validateRoute(opening)
  const india = opening.rows.filter(row => row.job_location.address.country === 'India')
  const retained = new Array(india.length)
  let next = 0
  const hydrate = async (closing, indices) => {
    next = 0
    let failure
    const failures = []
    await Promise.allSettled(Array.from({ length: Math.min(4, indices.length) }, async () => {
      let activeIndex
      try {
        while (!failure && !read.publicAccessStop && next < indices.length) {
          signal.throwIfAborted()
          const index = indices[next++], listing = india[index]
          activeIndex = index
          const detail = extractDetail(await read(`${JOBS}/${listing.instance_id}`), listing)
          if (closing) requireNative(same(retained[index], detail), 'closing own detail identity, country, date or full description changed')
          else retained[index] = detail
        }
      } catch (error) {
        failure ||= error
        failures.push({ instanceId: india[activeIndex]?.instance_id || null,
          sourceUrl: activeIndex === undefined ? null : `${JOBS}/${india[activeIndex].instance_id}`,
          status: error.status || null, message: error.message })
      }
    }))
    return { failure, failures }
  }
  const openingDetails = await hydrate(false, india.map((_row, index) => index))
  const retainedIndices = india.flatMap((_row, index) => retained[index] ? [index] : [])
  // Stop this origin after denial, including closing reads of successful URLs.
  // Already-started readers drain; observations remain unreconciled evidence.
  if (openingDetails.failure) {
    // Caller cancellation always wins. The combined source timer must not
    // erase denial headers observed within budget while disposal was pending.
    callerSignal?.throwIfAborted()
    const observedDenial = read.publicAccessStopBeforeSourceExpiry ? read.publicAccessStop : null
    if (!observedDenial) signal.throwIfAborted()
    const failure = observedDenial || openingDetails.failure
    try { Object.defineProperty(failure, 'recruitmentObservations', { value: {
      source: 'iqvia', nativeOpeningRows: structuredClone(opening.rows),
      observedOpeningDetails: retainedIndices.map(index => structuredClone(retained[index])),
      nativeDetailFailures: structuredClone(openingDetails.failures),
      heldNativeIndiaInstances: india.flatMap((row,index) => retained[index] ? [] : [{
        row: structuredClone(row), detailStatus: openingDetails.failures.some(item => item.instanceId === row.instance_id) ? 'failed' : 'not-read',
      }]),
      closingReconciled: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    }, configurable: true }) } catch { /* Preserve the exact original error. */ }
    throw failure
  }
  const closingDetails = await hydrate(true, retainedIndices)
  if (closingDetails.failure) throw closingDetails.failure
  const closing = readCurrentIqviaListing(await read(JOBS))
  requireNative(closing && same(opening.rows, closing.rows), 'closing listing instances, typed worksites or dates changed')
  requireNative(closing.routeClient === opening.routeClient && closing.routeClientSha256 === opening.routeClientSha256, 'closing route client identity changed')
  requireNative(same(closing.inventoryProof, opening.inventoryProof), 'closing inventory census changed')
  await validateRoute(closing)
  signal.throwIfAborted()
  const jobs = retainedIndices.map(index => normalize(retained[index]))
  const heldNativeIndiaInstances = india.flatMap((row, index) => retained[index] ? [] : [{
    row: structuredClone(row), detailStatus: openingDetails.failures.some(item => item.instanceId === row.instance_id) ? 'denied-403' : 'not-read',
  }])
  const complete = Boolean(opening.inventoryProof) && heldNativeIndiaInstances.length === 0
  if (complete) for (const job of jobs) Object.assign(job, {
    sourceScopeComplete: true, sourceListingComplete: true, lifecycleCleanupAllowed: true,
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    kind: 'iqvia-current-native-flight-instances', nativeListingInstances: opening.rows.length,
    retainedIndiaInstances: jobs.length, listingModelSha256: opening.modelSha256,
    routeClient: opening.routeClient, routeClientSha256: opening.routeClientSha256,
    closingListingReconciled: true, closingOwnDetailsReconciled: true,
    nativeDetailDenials: openingDetails.failures, heldNativeIndiaInstances,
    inventoryProof: opening.inventoryProof,
    completeCompanyInventory: complete, completeWorksiteCountryInventory: complete,
    sourceScopeComplete: complete, lifecycleCleanupAllowed: complete,
  } })
  return attachInventoryEvidence(jobs, { status: complete ? 'complete-inventory' : 'coverage-gap', surface: JOBS, firstParty: true,
    listingComplete: complete, lifecycleCleanupAllowed: complete, pagesFetched: 2,
    reportedTotal: complete ? opening.inventoryProof.reportedTotal : null,
    indiaFacetCount: complete ? india.length : null,
    verifiedAt: new Date().toISOString(), reason: complete
      ? 'current-authoritative-published-census;local-pagination-and-typed-countries-verified;all-India-details-and-closing-census-reconciled'
      : heldNativeIndiaInstances.length ? 'current-native-census-has-denied-or-unread-India-details'
        : 'current-native-listing-census-client-not-reviewed' })
}
