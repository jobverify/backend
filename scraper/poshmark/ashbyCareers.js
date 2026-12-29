import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { appData, fullCriteria, nativeDate, nativeOrganization, roleURL } from '../../scraper-support/native-sources/declaredAshby/nativeData.js'
import { countryName, normalizeText, readJobPosting } from '../../scraper-support/native-sources/jobPostingData.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE = 'poshmark'
const BOARD = { companyName: 'Poshmark', boardSlug: SOURCE, websiteOrigin: 'https://poshmark.com',
  organizationId: '212b8bb8-5671-4d24-a23d-efae9088cba8' }
const ASSETS = [
  'https://d2gjrq7hs8he14.cloudfront.net/webpack5/runtime~app.20d384616b0d8f8ac880.js',
  'https://d2gjrq7hs8he14.cloudfront.net/webpack5/app.85afae0dd1adbf1becc2.js',
]
export const ASHBY_JOBS_URL = `${BOARD.websiteOrigin}/vm-rest/ashby/jobs?pm_version=vue3.2026.53.00`
const JOB_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const OFFICE = /^([A-Z]{2}) ([^()]+) \(([^()]+)\) - Office$/
const FIELDS = { firstParty: true, lifecycleCleanupAllowed: false }

export function hasCurrentAshbyPublisher(html) {
  const doc = readNativeDocument(html)
  const heading = doc.nodes(node => node.tag === 'h1' && doc.text(node) === 'Join us as we reimagine the future of shopping')
  const openings = doc.nodes(node => node.tag === 'button' && doc.text(node) === 'See Current Openings')
  if (heading.length !== 1 || openings.length !== 1) return false

  const scripts = doc.nodes(node => node.tag === 'script' && !Object.hasOwn(node.attrs, 'nomodule')
    && ['', 'text/javascript', 'application/javascript'].includes((node.attrs.type || '').toLowerCase()))
  const assets = scripts.filter(node => /^https:\/\/d2gjrq7hs8he14\.cloudfront\.net\/webpack5\/(?:runtime~app|app)\.[a-f0-9]+\.js$/.test(node.attrs.src))
  if (assets.length !== ASSETS.length || assets.some((node, at) => node.attrs.src !== ASSETS[at]
    || !Object.hasOwn(node.attrs, 'defer') || Object.hasOwn(node.attrs, 'async'))) return false

  const states = scripts.filter(node => !node.attrs.src && /window\s*\.\s*__INITIAL_STATE__/.test(node.raw))
  if (states.length !== 1) return false
  const initializer = states[0].raw.match(/^\s*window\.__INITIAL_STATE__\s*=\s*(\{[^]*\});\s*$/)
  if (!initializer) return false
  try {
    const state = JSON.parse(initializer[1])
    return state.routeName === 'careers' && Array.isArray(state.$_careers?.jobs) && state.$_careers.jobs.length === 0
      && state.common?.featureSettings?.featureSettingsV3?.web_ashby_jobs?.enabled === true
  } catch { return false }
}

export const isPoshmarkAshbyRole = url => {
  try {
    const id = new URL(url).pathname.split('/').at(-1)
    return JOB_ID.test(id) && roleURL(BOARD, url, id)
  } catch { return false }
}

function readListing(body) {
  const sections = JSON.parse(body)
  if (!Array.isArray(sections) || sections.length !== 1 || sections[0]?.name !== 'All Cost Centers'
    || !Array.isArray(sections[0].jobs)) throw firstPartyFailure(SOURCE, 'Ashby public listing shape changed')
  const rows = []
  const used = new Set()
  for (const row of sections[0].jobs) {
    const id = row?.id
    const title = typeof row?.title === 'string' ? normalizeText(row.title) : ''
    const location = row?.location?.name
    if (typeof id !== 'string' || !JOB_ID.test(id) || !title || typeof location !== 'string' || !normalizeText(location)
      || !roleURL(BOARD, row.absolute_url, id) || used.has(id)) {
      throw firstPartyFailure(SOURCE, 'Ashby public listing contains an invalid or duplicate vacancy')
    }
    const [, code, state, city] = OFFICE.exec(location) || []
    rows.push({ id, title, location, url: row.absolute_url, country: countryName(code), city, state })
    used.add(id)
  }
  return rows
}

function requireDetail(ok, message) {
  if (!ok) throw Error(message)
}

function qualifyDetail(row, html, now) {
  const { document, candidate, errors } = readJobPosting(html)
  const { organization, posting } = appData(document)
  const schema = candidate?.model
  const ogUrls = document.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:url')
  requireDetail(nativeOrganization(BOARD, organization) && schema?.hiringOrganization?.name === BOARD.companyName
    && schema.hiringOrganization.sameAs === `${BOARD.websiteOrigin}/` && ogUrls.length === 1
    && ogUrls[0].attrs.content === row.url, 'Ashby role employer or URL does not match')
  requireDetail(!errors.length && posting?.id === row.id && schema.identifier?.value === row.id
    && schema.identifier.name === BOARD.companyName && posting.isListed === true && posting.isConfidential === false
    && normalizeText(posting.title) === row.title && normalizeText(schema.title) === row.title,
  'Ashby vacancy identity, title or publication does not match')
  const address = schema.jobLocation?.address
  requireDetail(posting.locationName === row.location && Array.isArray(posting.secondaryLocationNames)
    && posting.secondaryLocationNames.length === 0 && normalizeText(address?.addressLocality) === row.city
    && countryName(address?.addressCountry) === row.country && (!address.addressRegion || address.addressRegion === row.state)
    && !schema.applicantLocationRequirements && !schema.jobLocationType, 'Ashby role country or workplace does not match')
  const description = fullCriteria(posting)
  requireDetail(typeof posting.descriptionHtml === 'string' && schema.description === posting.descriptionHtml
    && description, 'Ashby role criteria do not match')
  const deadline = nativeDate(posting.applicationDeadline)
  requireDetail(posting.applicationDeadline == null || deadline && Date.parse(deadline) >= Date.parse(now),
    'Ashby role application deadline is invalid or has passed')

  return { title: row.title, company: BOARD.companyName, source: SOURCE, atsPlatform: 'ashby', jobId: row.id,
    country: row.country, city: row.city, state: row.state, location: `${row.city}, ${row.state}, ${row.country}`,
    jobDescription: description, sourceDescription: description, employmentType: posting.employmentType || null,
    postingDate: /^\d{4}-\d{2}-\d{2}$/.test(schema.datePosted) ? schema.datePosted : null, closingDate: deadline,
    link: row.url, sourceUrl: row.url, applyUrl: row.url, applicationUrlIsGeneric: true,
    sourceNativePostingIdentityQualified: true, scrapedAt: now, sourceScopeComplete: false, sourceListingComplete: false,
    lifecycleCleanupAllowed: false }
}

const listingSignature = rows => JSON.stringify(rows.map(row => [row.id, row.title, row.location, row.url]).sort())

export async function runCurrentAshby(reader, timestamp) {
  const opening = readListing((await reader.read(ASHBY_JOBS_URL)).body)
  const jobs = []
  const held = []
  const excluded = []
  for (const row of opening) {
    if (!row.country) {
      held.push({ id: row.id, reason: 'Unqualified office geography' })
      continue
    }
    if (row.country !== 'India') {
      excluded.push({ id: row.id, country: row.country })
      continue
    }
    reader.allow(row.url, 'html')
    const { body } = await reader.read(row.url)
    try { jobs.push(qualifyDetail(row, body, timestamp)) }
    catch (error) { held.push({ id: row.id, reason: error.message }) }
  }
  const closing = readListing((await reader.read(ASHBY_JOBS_URL)).body)
  if (listingSignature(opening) !== listingSignature(closing)) {
    throw firstPartyFailure(SOURCE, 'Ashby public listing changed between opening and closing')
  }

  attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: opening.length,
    observedVacancyCount: opening.length, sourceScopeComplete: false })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: SOURCE, observedListingCount: opening.length, qualifiedIndiaJobs: jobs.length, heldNativeRecords: held,
    excludedNonIndiaJobs: excluded, finalNativeInventoryMatch: true, sourceScopeComplete: false,
    lifecycleCleanupAllowed: false, companyGlobalTotal: null, companyIndiaTotal: null,
  } })
  return attachInventoryEvidence(jobs, { ...FIELDS, status: 'discovery-only', surface: ASHBY_JOBS_URL,
    listingComplete: false, pagesFetched: reader.stats().requests, reportedTotal: opening.length,
    verifiedAt: timestamp, reason: held.length
      ? 'paired-poshmark-ashby-feed-with-unqualified-records-held'
      : 'paired-poshmark-ashby-feed-and-matched-india-details;company-wide-coverage-unverified' })
}
