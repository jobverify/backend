import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'

export const CURRENT_CAREERS_URL = 'https://splitpay.com/careers'
const source = 'split'
const company = 'Split Pay'
const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const indiaLocation = /^(?:India|Remote\s*\(India\)|[^()]+,\s*India)$/i
const outsideIndiaLocation = /^(?:Remote\s*\(US\)|United States|[^()]+,\s*(?:US|USA|United States))$/i

const fail = (message, fields) => firstPartyFailure(source, message, {
  failureKind: 'coverage_gap', sourceScopeComplete: false, ...fields,
})
const resolvedLink = value => typeof value === 'string' && URL.canParse(value, CURRENT_CAREERS_URL)
  ? new URL(value, CURRENT_CAREERS_URL).href : null

function readActiveRoster(page) {
  const titles = activeHead(page.body).titles
  const doc = readNativeDocument(page.body, { sourceRanges: true })
  if (titles.some(title => /^(?:access denied|just a moment|verify you are human)\b/i.test(title))
    || doc.nodes(node => node.tag === 'form' && node.attrs.id === 'challenge-form').length) {
    throw fail('Current publisher returned an access challenge', { failureKind: 'blocked_or_access_denied', upstreamOutage: true,
      httpStatus: page.status, responseUrl: page.url, accessChallenge: true })
  }
  if (!titles.includes('Careers | Split Pay')
    || doc.nodes(node => node.tag === 'h1' && doc.text(node) === 'Join Split Pay').length !== 1
    || doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'
      && node.attrs.href === CURRENT_CAREERS_URL).length !== 1) throw fail('Split Pay publisher identity changed')
  const markers = doc.nodes(node => node.tag === 'script' && node.attrs.id === '__NEXT_DATA__'
    && node.attrs.type === 'application/json')
  if (markers.length !== 1) throw fail('Current Careers roster marker changed')
  let data
  try { data = JSON.parse(markers[0].raw) } catch (cause) { throw fail('Invalid Careers roster data', { cause }) }
  const jobs = data?.props?.pageProps?.jobs
  if (data?.page !== '/careers' || !Array.isArray(jobs) || jobs.length > 200) throw fail('Current Careers roster shape changed')

  const renderedLabels = doc.nodes(node => node.tag === 'button' && node.attrs.type === 'button').map(node => doc.text(node))
  const renderedDepartments = doc.nodes(node => /^h[2-5]$/.test(node.tag)).map(node => doc.text(node))
  const ids = new Set()
  for (const job of jobs) {
    if (typeof job?.id !== 'string' || !idPattern.test(job.id) || ids.has(job.id)
      || typeof job.title !== 'string' || !job.title.trim() || typeof job.department !== 'string'
      || !renderedDepartments.includes(job.department) || job.location != null && typeof job.location !== 'string'
      || resolvedLink(job.url) !== CURRENT_CAREERS_URL + '/' + job.id + '/apply'
      || resolvedLink(job.apply_url) !== new URL('/api/v1/jobs/' + job.id + '/applications', CURRENT_CAREERS_URL).href
      || renderedLabels.filter(label => label === [job.title, job.location].filter(Boolean).join(' ')).length !== 1) {
      throw fail('Published role and rendered Careers card disagree')
    }
    ids.add(job.id)
  }
  return jobs
}

function qualifiedIndiaRole(job, verifiedAt) {
  const posted = typeof job.posted_at === 'string' ? Date.parse(job.posted_at) : NaN
  if (!indiaLocation.test(job.location ?? '') || !(posted > 0) || posted > Date.parse(verifiedAt)
    || !hasSourceDescription({ jobDescription: job.description_html })) return null
  const jobUrl = resolvedLink(job.url)
  return { source, company, companyDomain: 'splitpay.com', companyCareerPage: CURRENT_CAREERS_URL,
    title: job.title, jobId: job.id, department: job.department, country: 'India', location: job.location,
    sourceUrl: jobUrl, applyUrl: jobUrl, link: jobUrl, sourceEmploymentType: job.employment_type ?? null,
    jobDescription: job.description_html, originalPublicationDate: job.posted_at,
    postingDate: new Date(posted).toISOString(), sourceScopeComplete: false, lifecycleCleanupAllowed: false }
}

export async function runCurrentSplit(options = {}) {
  const verifiedAt = options.now?.() ?? new Date().toISOString()
  if (!Number.isFinite(Date.parse(verifiedAt))) throw fail('Invalid observation clock')
  const reader = createCurrentNativeReader(options, { source, requestLimit: 2, admitted: [[CURRENT_CAREERS_URL, 'html']] })
  const responses = () => reader.stats().receipts.map(({ requestedUrl, finalUrl, status, bytes, sha256 }) =>
    ({ url: requestedUrl, finalUrl, status, bytes, sha256 }))

  try {
    const first = readActiveRoster(await reader.read(CURRENT_CAREERS_URL))
    const last = readActiveRoster(await reader.read(CURRENT_CAREERS_URL))
    if (JSON.stringify(first) !== JSON.stringify(last)) throw fail('Current Split Pay roster changed between reads')
    const jobs = first.map(job => qualifiedIndiaRole(job, verifiedAt)).filter(Boolean)
    const confirmedForeign = first.filter(job => outsideIndiaLocation.test(job.location ?? '')).length
    const explicitIndia = first.filter(job => indiaLocation.test(job.location ?? '')).length
    attachSourceObservationEvidence(jobs, { source, recordKind: 'vacancy-rows', observedRecordCount: first.length,
      observedVacancyCount: first.length, sourceScopeComplete: false })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
      ...jobs.nativeCollectionEvidence, originalResponses: responses(), confirmedForeignCount: confirmedForeign,
      unresolvedLocationCount: first.length - confirmedForeign - explicitIndia, observedIndiaCount: explicitIndia,
      lifecycleCleanupAllowed: false,
    } })
    reader.check()
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: CURRENT_CAREERS_URL, firstParty: true,
      listingComplete: false, pagesFetched: 2, lifecycleCleanupAllowed: false, verifiedAt,
      reason: 'current-split-pay-authored-roles-wider-inventory-unverified' })
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.defineProperty(error, 'nativeCollectionEvidence', { configurable: true, value: {
        originalResponses: responses(), sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      } })
    }
    throw error
  } finally {
    reader.close()
  }
}
