import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { criteria, geography, literalFields, officeIndex, postURI, primaryDeclaration } from '../../scraper-support/native-sources/declaredGreenhouse/nativeData.js'
import { nativeEnvelopeFailed } from '../../scraper-support/native-sources/declaredGreenhouse/nativeCareers.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { BOARD, COMPANY, HOME, SOURCE } from './parser.js'

const API = 'https://boards-api.greenhouse.io/v1/boards/okta'
const FEED = API + '/jobs?content=true'
const OFFICES = API + '/offices'
const INDIA_OFFICE = 89122
const profile = {
  boardToken: 'okta', primaryURL: BOARD, primaryTitleSignals: ['Job Listing'], postURIProfile: 'same-company-gh-jid',
  declaration: { kind: 'active-native-embed-script', scriptURL: 'https://boards.greenhouse.io/embed/job_board/js?for=okta' },
}
const postingIdentity = ['id', 'company_name', 'title', 'absolute_url', 'location', 'first_published', 'updated_at', 'internal_job_id', 'requisition_id', 'application_deadline']
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right)

function check(condition, detail) {
  if (!condition) throw new Error('Okta public Greenhouse board: ' + detail)
}

export function hasOktaGreenhouseBoard(html) {
  const doc = readNativeDocument(html)
  const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return same(activeHead(html).titles, ['Job Listing'])
    && same(canonicals.map(node => node.attrs.href), [BOARD])
    && same(doc.nodes(node => node.tag === 'h1').map(node => doc.text(node)), ['Careers at Okta'])
    && primaryDeclaration(html, profile)
}

function indiaOffices(index) {
  check(index.nodes.get(INDIA_OFFICE)?.name === 'India', 'the declared India office changed')
  const seen = new Set()
  const visit = id => {
    const office = index.nodes.get(id)
    check(office && !seen.has(id) && Array.isArray(office.child_ids), 'invalid published India office hierarchy')
    seen.add(id)
    for (const child of office.child_ids) {
      check(index.nodes.get(child)?.parent_id === id, 'the India child office is misattributed')
      visit(child)
    }
  }
  visit(INDIA_OFFICE)
  for (const office of index.nodes.values()) {
    check(!seen.has(office.parent_id) || seen.has(office.id), 'the India office child directory is incomplete')
  }
  return seen
}

function readRoster(board, payload, offices, observedAt) {
  check(board?.name === COMPANY, 'the publisher and board names disagree')
  check(Array.isArray(payload?.jobs) && payload.jobs.length <= 2000 && payload.meta?.total === payload.jobs.length
    && [payload, payload.meta].every(value => !value.hasMore && !value.next && !value.nextPage && !value.nextCursor), 'the board list does not reconcile')
  const index = officeIndex(offices)
  const india = indiaOffices(index)
  const seen = new Set(), jobs = new Map()
  let held = 0, vacancies = 0
  for (const record of payload.jobs) {
    check(Number.isSafeInteger(record?.id) && record.id > 0 && !seen.has(record.id)
      && record.company_name === COMPANY && typeof record.title === 'string' && record.title.trim()
      && postURI(record.absolute_url, record.id, profile) && Array.isArray(record.offices), 'invalid native posting identity')
    seen.add(record.id)
    const vacancy = Number.isSafeInteger(record.internal_job_id) && record.internal_job_id > 0
    if (vacancy) vacancies++
    const declarations = index.posts.get(record.id)
    check(declarations?.length, 'an indexed posting is missing from the office directory')
    const officeIds = new Set(record.offices.map(office => office.id))
    const officeMatches = declarations.every(declaration => {
      return (officeIds.has(declaration.officeId) || (!officeIds.size && declaration.officeId === 0))
        && postingIdentity.every(key => same(record[key], declaration.originalRecord[key]))
    }) && [...officeIds].every(id => declarations.some(declaration => declaration.officeId === id))
    check(officeMatches, 'the job and office directories disagree for posting ' + record.id)
    const selectedOffice = declarations.some(declaration => india.has(declaration.officeId))
    const location = geography(record, index)
    if (!selectedOffice && !location.sourceNativeCountries.includes('India')) continue
    const fields = literalFields(record)
    const description = criteria(record)
    if (!selectedOffice || location.country !== 'India' || location.sourceNativeCountryConflict || location.sourceCountryScopeUnresolved
      || !vacancy || !description.jobDescription
      || !fields.postingDate || Date.parse(fields.postingDate) > Date.parse(observedAt)
      || fields.sourceClosingDate !== null && (!fields.closingDate || Date.parse(fields.closingDate) < Date.parse(observedAt))) {
      held++
      continue
    }
    const city = location.sourceNativeCountryEvidence.primary.find(place => place.country === 'India' && place.cityLabel)?.cityLabel
      ?? location.sourceNativeCountryEvidence.assignedOffices.find(office => office.country === 'India' && office.originalLabel === record.location?.name)?.originalLabel
      ?? null
    const job = {
      ...description, ...fields, ...location, city, source: SOURCE, company: COMPANY, companyDomain: 'okta.com', companyCareerPage: HOME,
      atsPlatform: 'greenhouse', jobId: String(record.id), internalJobId: record.internal_job_id,
      requisitionId: record.requisition_id ?? null, title: record.title,
      sourceUrl: record.absolute_url, applyUrl: record.absolute_url, link: record.absolute_url,
      sourceDescription: description.jobDescription, postedAt: fields.postingDate, scrapedAt: observedAt,
      sourceDetailComplete: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    }
    jobs.set(record.id, job)
  }
  check(seen.size === index.posts.size && [...index.posts.keys()].every(id => seen.has(id)), 'the office directory contains unlisted postings')
  return { count: seen.size, vacancies, jobs, held }
}

export async function runPublishedGreenhouse({ readClosingPublisher, fetchImpl = globalThis.fetch, now, signal }) {
  const activeSignal = AbortSignal.any([AbortSignal.timeout(60000), signal].filter(Boolean))
  const observedAt = new Date(now()).toISOString()
  async function read(url) {
    const response = await boundedDeclaredPublicGet(url, {
      fetchImpl: (address, init) => fetchImpl(address, { ...init, cache: 'no-store', credentials: 'omit' }),
      signal: activeSignal, overflowError: new Error('Okta public Greenhouse body exceeds the native read limit'),
    })
    check(response.url === url && response.status === 200 && /^application\/json(?:\s*;|$)/i.test(response.headers['content-type'] || ''),
      'public JSON unavailable at ' + url + ' (HTTP ' + response.status + ')')
    const data = JSON.parse(Buffer.from(response.bodyBase64, 'base64').toString('utf8'))
    check(!nativeEnvelopeFailed(data), 'the published roster returned an error response')
    return data
  }
  const takeSnapshot = async () => readRoster(await read(API), await read(FEED), await read(OFFICES), observedAt)
  const opening = await takeSnapshot()
  const closing = await takeSnapshot()
  await readClosingPublisher(activeSignal)
  activeSignal.throwIfAborted()
  const jobs = [...closing.jobs].filter(([id, job]) => same(opening.jobs.get(id), job)).map(([, job]) => job)
  const complete = jobs.length > 0 && opening.count === closing.count && !opening.held && !closing.held
    && jobs.length === opening.jobs.size && jobs.length === closing.jobs.size
  for (const job of jobs) job.sourceListingComplete = complete
  attachSourceObservationEvidence(jobs, {
    source: SOURCE, recordKind: closing.vacancies === closing.count ? 'vacancy-rows' : 'mixed', observedRecordCount: closing.count,
    observedVacancyCount: closing.vacancies, sourceScopeComplete: false,
  })
  return attachInventoryEvidence(jobs, {
    status: complete ? 'complete-inventory' : 'coverage-gap', surface: BOARD, firstParty: true,
    listingComplete: complete, lifecycleCleanupAllowed: false, pagesFetched: 4,
    reportedTotal: opening.count === closing.count ? closing.count : null,
    indiaFacetCount: complete ? jobs.length : null, verifiedAt: observedAt,
    reason: complete ? 'Both published job and office lists reconciled with complete postings assigned to the India office hierarchy.'
      : 'The paired feeds do not confirm a complete India office roster with current role details.',
  })
}
