import { createCurrentReader } from '../salesforce.workday/currentRead20261120.js'
import { readCurrentConsumer, readCurrentJobsPage } from '../salesforce.workday/currentProtocol20261120.js'
import { qualifyCurrentRecord, readCurrentFeed } from '../salesforce.workday/currentPublished20261120.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const CAREERS_URL = 'https://www.informatica.com/about-us/careers.html'
export const LEGACY_SALESFORCE_SEARCH = 'https://careers.salesforce.com/en/jobs/?search=informatica&pagesize=20#results'
export const CURRENT_SALESFORCE_SEARCH = 'https://www.salesforce.com/company/careers/jobs/?search=informatica&pagesize=20&bc=DB'
const intermediateSearch = 'https://www.salesforce.com/company/careers/jobs/?search=informatica&pagesize=20'
const source = 'informatica'
const redirectStatuses = new Set([301, 302, 307, 308])
const keyword = /\bInformatica\b/i
const identityFields = ['Job_Posting_Title', 'External_Job_Posting_Site', 'External_Job_Posting_Start_Date',
  'Job_Requisition_Primary_Location', 'Job_Requisition_Additional_Locations', 'Countries', 'Job_Family_Group', 'Locations', 'Regions']
const workdayId = row => row.Job_Requisition_Ref_ID
const fingerprint = row => JSON.stringify(identityFields.map(key => row[key] ?? null))
const brandKeyword = row => keyword.test(row.Job_Posting_Title ?? '') || keyword.test(row.Job_Description ?? '')
const fail = (message, fields) => firstPartyFailure(source, message, {
  failureKind: 'coverage_gap', sourceScopeComplete: false, ...fields,
})

function matchFeeds(primary, full) {
  const listed = new Map(primary.rows.map(row => [workdayId(row), fingerprint(row)]))
  if (primary.originalModel.Total_Jobs !== full.originalModel.Total_Jobs
    || primary.rows.length !== full.rows.length
    || full.rows.some(row => listed.get(workdayId(row)) !== fingerprint(row))) {
    throw fail('Salesforce’s declared primary and full job inventory disagree')
  }
  const matches = full.rows.filter(brandKeyword)
  const matchedIdentity = JSON.stringify(matches.map(row => [workdayId(row), fingerprint(row), row.Job_Description]).sort())
  return { parentCount: full.rows.length, matches, matchedIdentity }
}

async function readHandoff(reader, url, target) {
  reader.allow(url)
  const page = await reader.read(url, 'html', undefined, true)
  const { status, headers } = page.receipt
  if (!redirectStatuses.has(status) || typeof headers.location !== 'string'
    || !URL.canParse(headers.location, url) || new URL(headers.location, url).href !== target) {
    throw fail('The exact public Informatica Careers handoff changed', { httpStatus: status, responseUrl: url })
  }
}

async function readPublishedInventory(reader, at) {
  const legacyHttp = LEGACY_SALESFORCE_SEARCH.split('#')[0]
  await readHandoff(reader, CAREERS_URL, LEGACY_SALESFORCE_SEARCH)
  await readHandoff(reader, legacyHttp, intermediateSearch)
  await readHandoff(reader, intermediateSearch, CURRENT_SALESFORCE_SEARCH)
  reader.allow(CURRENT_SALESFORCE_SEARCH)
  const page = await reader.read(CURRENT_SALESFORCE_SEARCH)
  const title = activeHead(page.body).titles
  if (title.some(value => /^(?:access denied|just a moment|verify you are human)\b/i.test(value))) {
    throw fail('The declared Salesforce search returned an access challenge', {
      failureKind: 'blocked_or_access_denied', upstreamOutage: true, accessChallenge: true,
      httpStatus: page.receipt.status, responseUrl: CURRENT_SALESFORCE_SEARCH,
    })
  }
  const publisher = readCurrentJobsPage(page.body)
  reader.allow(publisher.clientURL)
  const consumer = readCurrentConsumer((await reader.read(publisher.clientURL, 'javascript')).body, publisher, at)
  reader.allow(consumer.primaryURL)
  reader.allow(consumer.fullURL)
  const primary = readCurrentFeed((await reader.read(consumer.primaryURL, 'json')).body)
  const full = readCurrentFeed((await reader.read(consumer.fullURL, 'json')).body)
  return matchFeeds(primary, full)
}

function indiaKeywordObservations(rows, at) {
  return rows.filter(row => Array.isArray(row.Countries) && row.Countries.includes('India')).map(row => {
    try {
      const detail = qualifyCurrentRecord(row, at)
      return { requisitionId: detail.id, country: detail.country, nativeEmployer: detail.nativeEmployerDisplayName,
        nativeDetailQualified: true, informaticaEmployerQualified: false }
    } catch {
      return { requisitionId: workdayId(row), country: 'India', nativeDetailQualified: false,
        informaticaEmployerQualified: false }
    }
  })
}

export async function runCurrentInformatica(options = {}) {
  const at = options.now?.() ?? new Date().toISOString()
  if (!Number.isFinite(Date.parse(at))) throw fail('Invalid observation clock')
  const reader = createCurrentReader(source, [CAREERS_URL], options)
  const audit = (fields = {}) => ({ source, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    originalResponses: reader.stats().receipts.map(({ requestedUrl, url, status, bytes, sha256 }) =>
      ({ url: requestedUrl, finalUrl: url, status: status ?? null, bytes, sha256 })), ...fields })

  try {
    const opening = await readPublishedInventory(reader, at)
    const closing = await readPublishedInventory(reader, at)
    reader.check()
    if (opening.matchedIdentity !== closing.matchedIdentity) throw fail('Current Informatica keyword matches changed during verification')
    const india = indiaKeywordObservations(opening.matches, at)
    const jobs = []
    attachSourceObservationEvidence(jobs, { source, recordKind: 'mixed', observedRecordCount: opening.matches.length,
      observedVacancyCount: 0, sourceScopeComplete: false })
    const evidence = audit({ ...jobs.nativeCollectionEvidence, openingParentFeedCount: opening.parentCount,
      closingParentFeedCount: closing.parentCount, keywordMatches: opening.matches.length,
      indiaKeywordMatches: india.length, indiaObservations: india, verifiedInformaticaEmployerRecords: 0 })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: evidence })
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', firstParty: true, surface: CURRENT_SALESFORCE_SEARCH,
      pagesFetched: evidence.originalResponses.length, verifiedAt: at, listingComplete: false, lifecycleCleanupAllowed: false,
      reason: 'current-salesforce-keyword-search-informatica-employer-inventory-unverified' })
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      const evidence = audit()
      if ([401, 403, 429, 451].includes(error.httpStatus) && !error.failureKind) {
        Object.assign(error, { failureKind: 'blocked_or_access_denied', upstreamOutage: true,
          responseUrl: evidence.originalResponses.at(-1)?.url })
      }
      Object.defineProperty(error, 'nativeCollectionEvidence', { configurable: true, value: evidence })
    }
    throw error
  } finally {
    reader.close()
  }
}
