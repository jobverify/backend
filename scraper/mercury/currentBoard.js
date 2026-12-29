import { isDeepStrictEqual } from 'node:util'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { createPublishingGapAtsScraper, publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'

const SOURCE = 'mercury'
const CAREERS = 'https://mercury.com/jobs'
const FEED = 'https://boards-api.greenhouse.io/v1/boards/mercury/jobs?content=true'
const HOSTED = 'https://job-boards.greenhouse.io/mercury/jobs/'
const requireBoard = (condition, message) => {
  if (!condition) throw Object.assign(new Error(`Mercury current inventory: ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
}

function publisherIdentities(html) {
  const original = readNativeDocument(html), visible = readVisibleNativeDocument(html, { strict: true })
  const canonicals = original.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const sections = visible.nodes(node => node.tag === 'section' && node.attrs.id === 'job-listings')
  requireBoard(activeHead(html).titles.some(title => /^Shape your career at Mercury\b/.test(title))
    && isDeepStrictEqual(canonicals, [CAREERS]) && !original.nodes(node => node.tag === 'base').length
    && visible.nodes(node => node.tag === 'a' && node.attrs.href === '/jobs#job-listings' && visible.text(node) === 'See open roles').length
    && sections.length === 1,
  'active Jobs declaration changed')
  const links = original.nodes(node => node.tag === 'a' && node.attrs.href?.startsWith(HOSTED), sections[0]).map(node => node.attrs.href)
  const ids = [...new Set(links.map(link => link.slice(HOSTED.length)))].sort()
  requireBoard(ids.length && ids.every(id => /^[1-9]\d*$/.test(id)), 'active Greenhouse role identities are incomplete')
  return ids
}

function nativeFeed(html, advertised) {
  let payload
  try {
    payload = JSON.parse(html)
  } catch {
    requireBoard(false, 'native listing is not valid JSON')
  }
  const records = payload?.jobs
  requireBoard(!publicAtsInventoryError(payload) && Array.isArray(records) && payload.meta?.total === records.length
    && payload.hasMore !== true && ['next', 'nextPage', 'nextCursor'].every(name => payload[name] == null && payload.meta[name] == null),
  'native listing envelope is incomplete')
  requireBoard(records.every(record => Number.isSafeInteger(record?.id) && record.id > 0 && record.company_name === 'Mercury'
    && (isGreenhouseProspectPost(record) || Number.isSafeInteger(record.internal_job_id) && record.internal_job_id > 0)
    && typeof record.title === 'string' && record.title.trim() && record.absolute_url === `${HOSTED}${record.id}`), 'native role identity changed')
  const roster = records.toSorted((left, right) => String(left.id).localeCompare(String(right.id)))
  requireBoard(isDeepStrictEqual(roster.map(record => String(record.id)), advertised), 'publisher and Greenhouse role identities do not reconcile')
  return { ...payload, jobs: roster }
}

export async function runCurrentMercury(options = {}) {
  const reader = createCurrentNativeReader(options, { source: SOURCE, admitted: [[CAREERS, 'html']],
    learnedURL: (url, kind) => url === FEED && kind === 'json' })
  const snapshot = async () => {
    const publisher = publisherIdentities((await reader.read(CAREERS)).body)
    reader.allow(FEED, 'json')
    return nativeFeed((await reader.read(FEED)).body, publisher)
  }
  try {
    const opening = await snapshot(), closing = await snapshot()
    requireBoard(isDeepStrictEqual(opening, closing), 'current native roster changed during verification')
    const jobs = await createPublishingGapAtsScraper({ source: SOURCE, companyName: 'Mercury', companyCareerPage: CAREERS,
      companyDomain: 'mercury.com', atsPlatform: 'greenhouse', boardToken: 'mercury' }).run({ signal: options.signal, async fetchJson(url) {
      requireBoard(url === FEED, 'mapping requested an undeclared Greenhouse board')
      return closing
    } })
    const evidence = readInventoryEvidence(jobs), transport = reader.stats()
    for (const job of jobs) Object.assign(job, { sourceScopeComplete: false, sourceCompanyWideScopeComplete: false, lifecycleCleanupAllowed: false })
    const vacancies = closing.jobs.filter(record => !isGreenhouseProspectPost(record)).length
    const audit = { ...jobs.nativeCollectionEvidence, source: SOURCE, recordKind: vacancies === closing.jobs.length ? 'vacancy-rows' : 'mixed',
      observedRecordCount: closing.jobs.length, observedVacancyCount: vacancies, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null,
      lifecycleCleanupAllowed: false, transport, configuredBoardTotal: closing.jobs.length, listingRosterMatched: true }
    attachSourceObservationEvidence(jobs, audit)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    return attachInventoryEvidence(jobs, { ...evidence, pagesFetched: transport.requests, lifecycleCleanupAllowed: false,
      status: evidence.listingComplete ? evidence.status : 'coverage-gap',
      indiaFacetCount: evidence.listingComplete ? evidence.indiaFacetCount : null,
      reason: evidence.listingComplete ? 'current-mercury-publisher-and-native-board-reconciled'
        : `current-mercury-publisher-and-native-roster-reconciled;${evidence.reason}` })
  } finally {
    reader.close()
  }
}
