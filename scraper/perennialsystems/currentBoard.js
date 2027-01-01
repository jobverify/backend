import { createHash } from 'node:crypto'
import { isDeepStrictEqual as equal } from 'node:util'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { hasLiteralActiveKekaConfiguration } from '../../scraper-support/shared/kekaCurrentSourceScope.js'
import { normalizeVerifiedFirstPartyKekaJobs } from '../../scraper-support/shared/verifiedFirstPartyKeka.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const CAREERS = 'https://perennialsys.com/careers/'
const OPENINGS = 'https://perennialsys.com/job-openings/'
const CONTACT = 'https://perennialsys.com/contact-us/'
const ROOT = 'https://perennial.keka.com/careers/'
const ID = '45ee014a-1686-46de-a981-8c2d9a87e457'
const RENDERER = ROOT + 'api/embedjobs/js/' + ID
const RENDERER_SHA256 = '176878893ddcd1a0dabb3b84d1c8a98bde7c16c6ace1af2871db06c741fa022b'
const PORTAL = ROOT + 'api/organization/default/careerportalinfo'
const GROUP = ROOT + 'api/embedjobs/grouplinkstatus/' + ID
const INVENTORY = ROOT + 'api/embedjobs/default/active/' + ID
const HOSTED_INVENTORY = ROOT + 'api/jobs/default/active'
const OFFICE_ID = 'd810ccb8-8363-4254-b5c1-ab95db29334d'
const profile = {
  source: 'perennialsystems', companyName: 'Perennial Systems', officialUrl: OPENINGS,
  handoffType: 'embedded-script', handoffUrl: RENDERER, kekaRootUrl: ROOT, identifier: ID,
  portalName: 'default', targetContainer: '#khembedjobs',
  portalIdentity: { name: 'Perennial', shortName: 'Perennial', domain: 'perennial.keka.com' },
}

const gap = message => Object.assign(new Error('Perennial Systems public board: ' + message), {
  softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
})
const ensure = (ok, message) => { if (!ok) throw gap(message) }
const isId = id => Number.isSafeInteger(id) && id > 0
const sortLabels = values => [...new Set(values)].sort()

function publisherPage(html, title, canonical) {
  const doc = readNativeDocument(html)
  const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  ensure(equal(activeHead(html).titles, [title]) && equal(canonicals, [canonical]), 'publisher page identity changed')
  return doc
}

function verifyContact(html) {
  const doc = readNativeDocument(html)
  ensure(equal(activeHead(html).titles, ['Contact Us - Perennial Systems']), 'office publisher changed')
  const india = doc.nodes(node => doc.hasClass(node, 'tcb-col') &&
    doc.nodes(child => child.tag === 'h4' && doc.text(child) === 'India HQ & Dev. Centre', node).length === 1)
  const addresses = india.flatMap(column => doc.nodes(node => node.tag === 'h4' &&
    /^Office #\d+, .+\bPune\s+\d{6}, India\.?$/.test(doc.text(node)), column))
  ensure(india.length === 1 && addresses.length === 1, 'the first-party Pune office country is unverified')
  return doc.text(addresses[0])
}

function worksite(location) {
  if (location?.countryCode && location?.countryName) return location
  // This exact native office ID is corroborated by the employer's contact
  // page and by the location in each selected public role header.
  if (location?.id === 2478 && location.locationIdentifier === OFFICE_ID &&
    location.name === 'Pune' && location.city === 'Pune' &&
    location.countryCode == null && location.countryName == null) {
    return { ...location, countryCode: 'IN', countryName: 'India' }
  }
  return null
}

function hasPublicDetail(html, row) {
  const doc = readNativeDocument(html)
  const ids = doc.nodes(node => Object.hasOwn(node.attrs, 'selectedjobid')).map(node => node.attrs.selectedjobid)
  const details = doc.nodes(node => doc.hasClass(node, 'job-description-container'))
  const headers = doc.nodes(node => doc.hasClass(node, 'banner'))
  if (!ids.length || ids.some(id => id !== String(row.id)) || details.length !== 1 || headers.length !== 1) return false
  const header = headers[0]
  const titles = doc.nodes(node => node.tag === 'h1', header).map(node => doc.text(node))
  const locations = doc.nodes(node => node.tag === 'div' && node.children.some(child =>
    typeof child !== 'string' && !child.inert && doc.hasClass(child, 'ki-location')), header)
    .flatMap(section => doc.nodes(node => node.tag === 'span' && doc.hasClass(node, 'text-white') && doc.text(node), section))
    .map(node => doc.text(node))
  const criteria = extractActiveDescription(row.description)
  return equal(titles, [row.title]) && typeof criteria === 'string' && criteria.length >= 100 &&
    criteria === doc.text(details[0]) && equal(sortLabels(locations), sortLabels(row.jobLocations.map(place => place.name)))
}

export async function runCurrentBoard({ fetchImpl = globalThis.fetch, signal } = {}) {
  const deadline = AbortSignal.any([AbortSignal.timeout(90000), ...(signal ? [signal] : [])])
  let reads = 0
  async function read(url, type, fresh) {
    const packet = await boundedDeclaredPublicGet(url, {
      signal: deadline, overflowError: gap('public response exceeds the bounded read size'),
      fetchImpl: async (address, request) => {
        const response = await fetchImpl(address, {
          ...request, credentials: 'omit', ...(fresh ? { cache: 'no-store' } : {}),
        })
        if (response.status === 200 && response.url === url && !isHttpAccessChallenge(response)) return response
        void Promise.resolve(response.body?.cancel?.()).catch(() => {})
        if (response.status !== 200 || isHttpAccessChallenge(response)) {
          throw Object.assign(buildHttpError(response, url), { abortRetries: true })
        }
        throw gap('unexpected public response URL')
      },
    })
    ensure(type.test(packet.headers['content-type'] ?? ''), 'public response type changed')
    reads++
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(packet.bodyBase64, 'base64'))
  }

  const htmlType = /^text\/html(?:;|$)/i
  async function snapshot(fresh) {
    const html = url => read(url, htmlType, fresh)
    const json = async url => JSON.parse(await read(url, /^application\/json(?:;|$)/i, fresh))
    const careerPage = publisherPage(await html(CAREERS), 'Careers - Perennial Systems', 'https://www.perennialsys.com/careers/')
    for (const url of [OPENINGS, CONTACT]) {
      ensure(careerPage.nodes(node => node.tag === 'a' && node.attrs.href === url && careerPage.text(node)).length > 0,
        'employer careers handoff changed')
    }
    const openingHtml = await html(OPENINGS)
    const openingPage = publisherPage(openingHtml, 'Openings - Perennial Systems', 'https://www.perennialsys.com/job-openings/')
    ensure(hasLiteralActiveKekaConfiguration(openingHtml, profile) &&
      openingPage.nodes(node => node.tag === 'script' && node.attrs.src === RENDERER && Object.hasOwn(node.attrs, 'defer') &&
        (!node.attrs.type || /^(?:text|application)\/javascript$/i.test(node.attrs.type))).length === 1 &&
      openingPage.nodes(node => node.attrs.id === 'khembedjobs').length === 1, 'active employer Keka declaration changed')
    const office = verifyContact(await html(CONTACT))
    const renderer = await read(RENDERER, /^(?:text|application)\/(?:javascript|js)(?:;|$)/i, fresh)
    ensure(createHash('sha256').update(renderer).digest('hex') === RENDERER_SHA256, 'declared Keka renderer changed')
    const portal = await json(PORTAL)
    ensure(portal?.name === profile.portalIdentity.name && portal.shortName === profile.portalIdentity.shortName &&
      portal.careersPortalDomain === profile.portalIdentity.domain, 'Keka employer identity changed')
    ensure((await json(GROUP))?.isGroupLinked === false, 'Keka employer group scope changed')
    const rows = await json(INVENTORY)
    const hosted = await json(HOSTED_INVENTORY)
    ensure(Array.isArray(rows) && rows.length <= 100 &&
      rows.every(row => isId(row?.id) && typeof row.title === 'string' && row.title.trim() && Array.isArray(row.jobLocations)) &&
      new Set(rows.map(row => row.id)).size === rows.length && equal(rows, hosted), 'embedded and hosted Keka inventories disagree')
    return { rows, office }
  }

  const opening = await snapshot(false)
  const jobs = []
  let held = 0
  for (const row of opening.rows) {
    const jobLocations = row.jobLocations.map(worksite)
    if (!jobLocations.length || jobLocations.some(location => !location)) {
      held++
      continue
    }
    const [candidate] = normalizeVerifiedFirstPartyKekaJobs([{ ...row, jobLocations }], profile)
    if (!candidate) continue
    if (!hasPublicDetail(await read(candidate.sourceUrl, htmlType, false), row)) {
      held++
      continue
    }
    Object.assign(candidate, {
      companyCareerPage: CAREERS,
      sourceDetailComplete: true,
      sourceScopeComplete: false,
      lifecycleCleanupAllowed: false,
      nativePublicationDate: row.publishedOn ?? null,
      sourceNativeLocations: row.jobLocations,
      sourceCountryEvidence: row.jobLocations.some(place => place.countryCode == null) ? CONTACT : null,
    })
    jobs.push(candidate)
  }
  ensure(equal(opening, await snapshot(true)), 'public roster changed during detail collection')
  const complete = held === 0
  for (const job of jobs) job.sourceListingComplete = complete
  Object.defineProperty(jobs, 'nativeCollectionEvidence', {
    value: { configuredPublicCount: opening.rows.length, unresolvedCount: held, lifecycleCleanupAllowed: false },
  })
  return attachInventoryEvidence(jobs, {
    status: complete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
    surface: INVENTORY, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false, pagesFetched: reads,
    reportedTotal: complete ? jobs.length ? opening.rows.length : 0 : null,
    indiaFacetCount: complete ? jobs.length : null, verifiedAt: new Date().toISOString(),
    reason: complete ? 'The employer widget and hosted roster agree with the published India role details.'
      : 'One or more public role worksites or details remain unverified.',
  })
}
