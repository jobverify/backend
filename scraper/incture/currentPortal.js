import { isDeepStrictEqual } from 'node:util'

import { nativeCountryName, nativeDate, oneNative } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, activeScripts, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { mapWithConcurrency } from '../../scraper-support/utils/mapWithConcurrency.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { decodeJavaScriptStringLiteral, parseJavaScriptLiteral } from '../../scraper-support/utils/safeLiteral.js'

export const PORTAL_URL = 'https://incture.zohorecruit.com/jobs/Careers'
const COMPANY = 'Incture'
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

function check(condition, detail) {
  if (!condition) throw Error('Incture public Zoho roster: ' + detail)
}

export function isCurrentPortal(html) {
  const doc = readNativeDocument(html)
  return doc.nodes(node => node.tag === 'input' && node.attrs.id === 'meta').length > 0
    || doc.nodes(node => node.tag === 'input' && node.attrs.id === 'jobs' && clean(node.attrs.value) && !/^\[\s*\]$/.test(clean(node.attrs.value))).length > 0
}

function verifyPublisher(html) {
  const page = readNativeDocument(html)
  check(activeHead(html).titles.some(title => /\bIncture\b/i.test(title))
    && page.nodes(node => node.tag === 'a' && node.attrs.href === PORTAL_URL).length > 0,
  'the official site did not declare this careers portal')
}

function verifyPortalIdentity(meta) {
  check(meta?.list_url === PORTAL_URL && meta.page_name === 'Careers' && meta.source === 'CareerSite'
    && meta.page_id === '637404000000366640' && meta.org_info?.id === '637404000000366498'
    && meta.org_info.company_name === 'Incture Technologies' && meta.org_info.website === 'incture.com',
  'the tenant or careers page changed')
}

function readPortal(html) {
  const page = readNativeDocument(html)
  const input = id => oneNative(page.nodes(node => node.tag === 'input' && node.attrs.id === id), 'Zoho ' + id)
  const meta = JSON.parse(input('meta').attrs.value)
  const records = JSON.parse(input('jobs').attrs.value)
  input('pageJson')
  input('moduleMeta')
  verifyPortalIdentity(meta)
  check(Array.isArray(records) && records.length <= 250, 'unreadable or excessive native rows')
  const ids = new Set()
  for (const row of records) {
    check(row && typeof row.id === 'string' && /^\d{12,24}$/.test(row.id) && !ids.has(row.id)
      && clean(row.Posting_Title) && typeof row.Publish === 'boolean' && typeof row.Is_Locked === 'boolean',
    'invalid native posting identity or publication state')
    ids.add(row.id)
  }
  return records
}

function readRoleDetail(html, row) {
  const scripts = activeScripts(html)
  const jobs = scripts.flatMap(script => [...script.matchAll(/\bvar jobs\s*=\s*JSON\.parse\(('(?:\\.|[^'\\])*')\)\s*;/g)])
  const metadata = scripts.flatMap(script => [...script.matchAll(/\bvar meta\s*=\s*(\{[^\n]*\})\s*;/g)])
  const meta = parseJavaScriptLiteral(oneNative(metadata, 'Zoho role metadata')[1])
  verifyPortalIdentity(meta)
  const records = JSON.parse(decodeJavaScriptStringLiteral(oneNative(jobs, 'Zoho role data')[1]))
  check(Array.isArray(records) && records.length === 1, 'public detail did not supply a single posting')
  const [detail] = records
  check(detail?.id === row.id && detail.Posting_Title === row.Posting_Title && detail.Publish === true && detail.Is_Locked === false
    && nativeCountryName(detail.Country) === 'India'
    && ['City', 'State', 'Date_Opened', 'Remote_Job'].every(key => row[key] == null || detail[key] === row[key]),
  'public detail identity, publication state, or worksite disagrees with the roster')

  const doc = readNativeDocument(html)
  const title = clean(oneNative(activeHead(html).titles, 'Zoho public title'))
  const expected = clean('Incture Technologies - ' + detail.Posting_Title + ' in ' + clean(detail.City))
  check(title === expected, 'public role title, worksite, or employer changed')
  const address = oneNative(doc.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:url'), 'Zoho public role URL')
  const url = new URL(address.attrs.content)
  const prefix = new URL(PORTAL_URL)
  check(url.origin === prefix.origin && !url.username && !url.password && !url.hash
    && new RegExp('^' + prefix.pathname + '/' + row.id + '(?:/[^/]+)?/?$').test(url.pathname)
    && (!url.search || url.searchParams.size === 1 && url.searchParams.get('source') === 'CareerSite')
    && meta.detail_url === url.href,
  'public detail points to another posting')
  return { detail, url: url.href }
}

export async function runCurrentPortal({ careersUrl, firstCareers, firstPortal, fetchText, now, signal, maxJobs }) {
  verifyPublisher(firstCareers)
  const start = readPortal(firstPortal)
  const active = start.filter(row => row.Publish)
  const unresolved = active.filter(row => !nativeCountryName(row.Country)).map(row => row.id)
  const india = active.filter(row => nativeCountryName(row.Country) === 'India')
  const observedAt = now()
  check(Number.isFinite(Date.parse(observedAt)), 'invalid observation clock')
  const inspected = await mapWithConcurrency(india, 3, async row => {
    signal?.throwIfAborted()
    if (row.Is_Locked) return { id: row.id, reason: 'native-posting-locked' }
    const roleUrl = PORTAL_URL + '/' + row.id
    let html
    try {
      html = await fetchText(roleUrl, { signal })
    } catch (error) {
      signal?.throwIfAborted()
      if (error?.responseUrl !== roleUrl || error.accessChallenge || ![404, 410].includes(error.httpStatus)) throw error
      return { id: row.id, reason: 'native-detail-unavailable', httpStatus: error.httpStatus }
    }
    signal?.throwIfAborted()
    let role
    try {
      role = readRoleDetail(html, row)
    } catch {
      return { id: row.id, reason: 'native-detail-unverified' }
    }
    const { url, detail } = role
    const detailComplete = Boolean(extractActiveDescription(detail.Job_Description))
    if (!detailComplete && extractActiveDescription(row.Job_Description)) {
      return { id: row.id, sourceUrl: url, reason: 'native-detail-description-disagrees-with-listing' }
    }
    const date = nativeDate(detail.Date_Opened)
    if (date.iso && Date.parse(date.iso) > Date.parse(observedAt)) {
      return { id: row.id, sourceUrl: url, reason: 'native-publication-in-future' }
    }
    const city = clean(detail.City) || null
    const state = clean(detail.State) || null
    const location = [...new Set([city, state, 'India'].filter(Boolean))].join(', ')
    const job = {
      source: 'incture', company: COMPANY, jobId: row.id, requisitionId: null, title: clean(row.Posting_Title),
      city, state, country: 'India', location, locations: [location],
      department: clean(detail.Function) || null, employmentType: clean(detail.Job_Type) || null,
      remoteStatus: detail.Remote_Job === true ? 'Remote' : null, sourceRemoteStatusUnresolved: true, postingDate: date.raw,
      closingDate: null, nativePostingDate: date.raw, sourceUrl: url, applyUrl: url, link: url,
      sourceDescription: detailComplete ? detail.Job_Description : null,
      jobDescription: detailComplete ? detail.Job_Description : null, scrapedAt: observedAt,
      sourceDetailComplete: detailComplete, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      nativePublicJobId: row.id, nativeWorksite: { country: detail.Country, city: detail.City, state: detail.State },
    }
    if (detailComplete) return { job }
    return { id: row.id, sourceUrl: url, reason: 'native-description-unavailable', job: { ...job,
      sourceDetailFailureKind: 'missing-description', preserveExistingSourceContent: true } }
  })

  const fresh = { signal, cache: 'no-store' }
  const closing = readPortal(await fetchText(PORTAL_URL, fresh))
  verifyPublisher(await fetchText(careersUrl, fresh))
  signal?.throwIfAborted()
  const recordsById = rows => new Map(rows.map(row => [row.id, row]))
  const openingById = recordsById(start)
  const closingById = recordsById(closing)
  const matched = isDeepStrictEqual(openingById, closingById)
  const held = [], completeJobs = [], partialJobs = []
  for (const { job, ...observation } of inspected) {
    if (job && !isDeepStrictEqual(openingById.get(job.jobId), closingById.get(job.jobId))) {
      held.push({ id: job.jobId, sourceUrl: job.sourceUrl, reason: 'native-posting-changed-during-collection' })
      continue
    }
    if (observation.reason) held.push(observation)
    if (!job) continue
    const bucket = job.sourceDetailComplete ? completeJobs : partialJobs
    bucket.push(job)
  }
  const allJobs = [...completeJobs, ...partialJobs]
  const jobs = allJobs.slice(0, maxJobs ?? allJobs.length)
  const unverifiedIndiaRows = india.length - allJobs.length
  const configuredIndiaRosterComplete = matched && unresolved.length === 0 && unverifiedIndiaRows === 0
  const complete = configuredIndiaRosterComplete && jobs.length === allJobs.length
  for (const job of jobs) job.sourceListingComplete = complete
  const reasons = []
  if (complete) reasons.push('Both reads of the official Zoho roster reconciled with the public India postings.')
  if (!matched) reasons.push('The native roster changed during collection.')
  if (unresolved.length) reasons.push(`Country remains unverified for ${unresolved.length} published postings.`)
  if (unverifiedIndiaRows) reasons.push(`Verification is incomplete for ${unverifiedIndiaRows} India postings.`)
  if (partialJobs.length) reasons.push(`Both publisher views omit role descriptions for ${partialJobs.length} of the verified India postings.`)
  if (jobs.length !== allJobs.length) reasons.push('The caller capped the published roster.')
  attachSourceObservationEvidence(jobs, {
    source: 'incture', recordKind: 'vacancy-rows', observedRecordCount: active.length,
    observedVacancyCount: active.length, sourceScopeComplete: false,
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    indiaRows: india.length, verifiedRoleDetails: inspected.filter(entry => entry.job || entry.sourceUrl).length,
    qualifiedJobs: completeJobs.length, qualifiedPartialJobs: partialJobs.length,
    closingInventoryMatches: matched, configuredIndiaRosterComplete, held, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, {
    status: complete ? (active.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
    surface: PORTAL_URL, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false,
    pagesFetched: 2, reportedTotal: active.length, indiaFacetCount: unresolved.length ? null : india.length,
    verifiedAt: matched ? observedAt : null,
    reason: reasons.join(' '),
  })
}
