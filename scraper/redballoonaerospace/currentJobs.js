import { createHash } from 'node:crypto'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { normalizeScrapedJob } from '../../scraper-support/utils/normalizeScrapedJob.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE = 'redballoonaerospace'
const COMPANY = 'Red Balloon Aerospace Private Limited'
const ORIGIN = 'https://www.red-balloon.space'
const JOBS = `${ORIGIN}/jobs/`
const CLIENT_PATH = '/assets/index-aHRM3aJt.js'
const CLIENT = ORIGIN + CLIENT_PATH
const CLIENT_SHA256 = '591b7986bfeea781d659a4cbc7fdbd39d1c73279dcfc04429f8bb135f1d7f569'
const TITLE = 'Red Balloon Aerospace | Persistent Near-Space Infrastructure'
const INDIA_WORKSITE = 'Vijayawada, Andhra Pradesh'
const AMBIGUOUS_TYPE = 'Intern or GET'
const APPLICATION = `${ORIGIN}/jobs#application-form`

export function hasCurrentCareerShell(html) {
  const head = activeHead(html)
  const document = readNativeDocument(html)
  const scripts = document.nodes(node => node.tag === 'script' && node.attrs.type === 'module')
  const roots = document.nodes(node => node.tag === 'div' && node.attrs.id === 'root')
  return head.titles.length === 1 && head.titles[0] === TITLE
    && head.metas.some(meta => meta.property === 'og:title' && meta.content === TITLE)
    && head.metas.some(meta => meta.property === 'og:url' && meta.content === `${ORIGIN}/`)
    && scripts.length === 1 && scripts[0].attrs.src === CLIENT_PATH
    && !Object.hasOwn(scripts[0].attrs, 'nomodule') && roots.length === 1 && !document.text(roots[0])
}

function requireCurrent(ok, message) {
  if (!ok) throw firstPartyFailure(SOURCE, message)
}

function getDeclaredFeed(text) {
  const declarations = [...text.matchAll(/\b([A-Za-z_$][A-Za-z0-9_$]*)=`(https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec)`/g)]
  requireCurrent(declarations.length === 1, 'Careers client jobs feed declaration changed')
  const [, binding, url] = declarations[0]
  requireCurrent(text.includes(`fetch(${binding}).then(`) && text.includes('Failed to fetch jobs')
    && text.includes('to:`/jobs/${e.id}`') && text.includes('addressCountry:`IN`')
    && text.includes(`name:\`${COMPANY}\``), 'Careers client no longer binds its public jobs read and role model')
  return url
}

function responseBody(page) {
  return page.body ?? page.html
}

const nonemptyText = value => typeof value === 'string' && value.trim().length > 0
const criteriaList = value => Array.isArray(value) && value.every(nonemptyText)
const displayTitle = title => title.replace(/\s*\u201a(?:\u00c4[\u00ec\u00ee])?\s*/g, ' – ').trim()

async function readFeed(read, url) {
  let page = await read(url)
  requireCurrent(page.url === url, 'The published jobs request changed destination')
  if (page.status === 302) {
    const target = page.headers?.location && URL.canParse(page.headers.location, url) ? new URL(page.headers.location, url) : null
    requireCurrent(target?.origin === 'https://script.googleusercontent.com' && target.pathname === '/macros/echo'
      && !target.username && !target.password && !target.hash && target.search.length > 1,
    'The published jobs feed returned an unverified response redirect')
    page = await read(target.href)
    requireCurrent(page.url === target.href, 'The published jobs feed response changed destination')
  }
  requireCurrent(page.status === 200 && /^application\/json(?:;|$)/i.test(page.headers?.['content-type'] ?? ''),
    'The published jobs feed did not return its public JSON representation')
  const data = JSON.parse(responseBody(page))
  requireCurrent(Array.isArray(data), 'The published jobs feed shape changed')
  const used = new Set()
  return data.map(row => {
    requireCurrent(typeof row?.id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.id) && !used.has(row.id)
      && nonemptyText(row.title) && nonemptyText(row.location) && nonemptyText(row.type) && nonemptyText(row.date)
      && nonemptyText(row.about) && criteriaList(row.description) && row.description.length > 0
      && criteriaList(row.requirements) && row.requirements.length > 0 && criteriaList(row.desired),
    'The public jobs feed contains an invalid or duplicate role record')
    const time = Date.parse(row.date)
    requireCurrent(Number.isFinite(time), 'The published vacancy date is invalid')
    used.add(row.id)
    return { id: row.id, title: displayTitle(row.title), type: row.type, location: row.location, date: row.date,
      postingDate: new Date(time).toISOString(), about: row.about, description: row.description,
      requirements: row.requirements, desired: row.desired }
  })
}

function normalizeJob(role, timestamp) {
  const ambiguous = role.type === AMBIGUOUS_TYPE
  const description = [role.about, `Responsibilities\n${role.description.join('\n')}`, `Requirements\n${role.requirements.join('\n')}`,
    role.desired.length ? `Preferred qualifications\n${role.desired.join('\n')}` : null].filter(Boolean).join('\n\n')
  const job = normalizeScrapedJob({ source: SOURCE, company: COMPANY, title: role.title, jobId: role.id, requisitionId: role.id,
    country: 'India', city: 'Vijayawada', state: 'Andhra Pradesh', location: role.location,
    sourceUrl: `${ORIGIN}/jobs/${role.id}`, applyUrl: APPLICATION, applicationUrlIsGeneric: true,
    companyCareerPage: JOBS, companyDomain: 'red-balloon.space', atsPlatform: 'official-company-careers',
    postingDate: role.postingDate, employerPostedAt: role.postingDate, sourcePublicationDate: role.date,
    postedAtProvenance: 'source', postedAtProvenanceValue: role.postingDate, scrapedAt: timestamp,
    employmentType: ambiguous ? null : role.type, sourceEmploymentType: role.type, sourceEmploymentTypeUnresolved: ambiguous,
    jobDescription: description, preferredQualification: role.desired.join('\n') || null, sourceDetailComplete: true,
    sourceScopeComplete: false, sourceListingComplete: false, lifecycleCleanupAllowed: false,
  }, { companyName: COMPANY, companyCareerPage: JOBS, countryFilter: 'India' })
  return ambiguous ? { ...job, employmentType: null } : job
}

const signature = roles => JSON.stringify([...roles].sort((left, right) => left.id.localeCompare(right.id)))

export async function runCurrentCareerFeed(read, timestamp) {
  let requests = 1
  const watchedRead = async url => { requests++; return read(url) }
  const jobsPage = await watchedRead(JOBS)
  requireCurrent(jobsPage.url === JOBS && jobsPage.status === 200 && hasCurrentCareerShell(responseBody(jobsPage)),
    'The declared careers page no longer matches the employer client shell')
  const client = await watchedRead(CLIENT)
  requireCurrent(client.url === CLIENT && client.status === 200
    && /^(?:application|text)\/(?:x-)?(?:javascript|ecmascript)(?:;|$)/i.test(client.headers?.['content-type'] ?? ''),
  'The declared employer careers client did not return the reviewed program representation')
  const program = responseBody(client)
  requireCurrent(createHash('sha256').update(program).digest('hex') === CLIENT_SHA256,
    'The declared employer careers program changed')
  const feed = getDeclaredFeed(program)
  const opening = await readFeed(watchedRead, feed)
  const closing = await readFeed(watchedRead, feed)
  requireCurrent(signature(opening) === signature(closing), 'The public careers feed changed between opening and closing')
  const jobs = opening.filter(row => row.location === INDIA_WORKSITE).map(row => normalizeJob(row, timestamp))
  const held = opening.filter(row => row.location !== INDIA_WORKSITE)
    .map(row => ({ id: row.id, location: row.location, reason: 'Unqualified worksite geography' }))
  attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: opening.length,
    observedVacancyCount: opening.length, sourceScopeComplete: false })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: SOURCE, observedListingCount: opening.length, qualifiedIndiaJobs: jobs.length,
    heldNativeRecords: held, finalNativeInventoryMatch: true, sourceScopeComplete: false,
    lifecycleCleanupAllowed: false, companyGlobalTotal: null, companyIndiaTotal: null,
  } })
  return attachInventoryEvidence(jobs, { status: jobs.length ? 'discovery-only' : 'coverage-gap', surface: JOBS,
    firstParty: true, pagesFetched: requests, listingComplete: false, lifecycleCleanupAllowed: false, verifiedAt: timestamp,
    reason: 'paired-company-declared-public-role-feed;company-wide-coverage-unverified' })
}
