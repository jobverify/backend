import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { nativeDate, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const CAREERS_URL = 'https://redcliffelabs.com/career'
const SOURCE = 'redcliffelabs'
const COMPANY = 'Redcliffe Labs'
const EMPLOYERS = new Set([COMPANY, 'REDCLIFFE LIFETECH PRIVATE LIMITED'])
const INDIA_CITIES = new Set(['Ahmedabad', 'Chennai', 'Gurugram', 'Hyderabad', 'Noida', 'Pune', 'Silchar'])
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

function check(condition, detail) {
  if (!condition) throw new Error('Redcliffe Labs public careers: ' + detail)
}

export function readRedcliffeCareers(html) {
  const document = readNativeDocument(html)
  check(document.nodes(node => node.tag === 'h2' && document.text(node) === 'Current Job Openings').length === 1
    && document.nodes(node => /^h[12]$/.test(node.tag) && document.text(node) === 'Opportunities @ Redcliffe').length === 1,
  'the official openings section changed')
  const models = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/json' && node.attrs.id === '__NEXT_DATA__')
  check(models.length === 1, 'the public careers data is missing or ambiguous')
  const route = JSON.parse(models[0].raw), payload = route?.props?.pageProps?.data?.getJobList
  check(route.page === '/career' && Array.isArray(payload?.results) && Number.isSafeInteger(payload.count)
    && payload.count === payload.results.length && Number.isSafeInteger(payload.page_size) && payload.page_size > 0
    && payload.results.length <= payload.page_size && payload.results.length <= 500
    && payload.links?.previous === null && payload.links?.next === null, 'the public vacancy list does not reconcile')
  const clients = document.nodes(node => node.tag === 'script' && /^\/_next\/static\/chunks\/pages\/career-[a-f\d]+\.js$/.test(node.attrs.src || ''))
  check(clients.length === 1, 'the deployed careers controller changed')
  return { rows: payload.results, client: new URL(clients[0].attrs.src, CAREERS_URL).href }
}

function verifyClient(script) {
  check(/\?\.data\?\.getJobList\b/.test(script) && /\?\.results\?\.map\(/.test(script)
    && /children:["']Apply For This Job["']/.test(script)
    && /children:["']Posted on:\s*["'][\s\S]{0,160}\([\w$]+\.created_at\)\.format\(["']Do MMM\s+YYYY["']\)/.test(script),
  'the deployed careers display, application or publication date contract changed')
}

function projectRoster(rows, observedAt) {
  const ids = new Set(), jobs = []
  let held = 0
  for (const row of rows) {
    check(Number.isSafeInteger(row?.id) && row.id > 0 && !ids.has(row.id), 'invalid vacancy identity')
    ids.add(row.id)
    const title = clean(row.headline), location = clean(row.location), city = INDIA_CITIES.has(location) ? location : null
    const country = nativeLocationCountryName(location) || (city && 'India')
    const instant = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.exec(row.created_at || '')
    const postingDate = instant && Number.isFinite(Date.parse(instant[0])) && nativeDate(instant[1]).iso
    const description = [row.job_description, row.job_responsibility, row.job_skills, row.qualification]
      .map(extractActiveDescription).filter(Boolean).join('\n')
    if (!EMPLOYERS.has(row.company_name) || !title || !country || !postingDate
      || Date.parse(instant[0]) > Date.parse(observedAt) || !Number.isSafeInteger(row.no_of_vacancy) || row.no_of_vacancy <= 0
      || !extractActiveDescription(row.job_description)) {
      held++
      continue
    }
    if (country !== 'India') continue
    jobs.push({
      source: SOURCE, company: COMPANY, companyDomain: 'redcliffelabs.com', companyCareerPage: CAREERS_URL,
      jobId: String(row.id), title, country, city, location, sourceNativeEmployer: row.company_name,
      jobDescription: description, sourceDescription: description, employmentType: clean(row.employment_type) || null,
      postingDate, postedAt: postingDate, nativePostingDate: row.created_at, sourcePostingDatePrecision: 'day', closingDate: null,
      sourceUrl: CAREERS_URL, applyUrl: CAREERS_URL, link: CAREERS_URL, applicationUrlIsGeneric: true,
      sourceNativeVacancyCount: row.no_of_vacancy, sourceNativeUpdatedAt: row.updated_at || null,
      scrapedAt: observedAt, sourceDetailComplete: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    })
  }
  return { jobs, held }
}

export async function runCurrentCareers({ fetchImpl = globalThis.fetch, now = () => new Date().toISOString(), signal } = {}) {
  const active = AbortSignal.any([AbortSignal.timeout(45000), signal].filter(Boolean))
  async function read(url, expectedMime) {
    const response = await boundedDeclaredPublicGet(url, {
      fetchImpl: (address, request) => fetchImpl(address, { ...request, cache: 'no-store', credentials: 'omit' }),
      signal: active, overflowError: new Error('Redcliffe Labs careers response exceeds the public read limit'),
    })
    check(response.status === 200 && response.url === url && expectedMime.test(response.headers['content-type'] || ''),
      'the exact careers resource is unavailable')
    return Buffer.from(response.bodyBase64, 'base64').toString('utf8')
  }
  const pageType = /^text\/html(?:\s*;|$)/i
  const opening = readRedcliffeCareers(await read(CAREERS_URL, pageType))
  verifyClient(await read(opening.client, /^(?:application|text)\/javascript(?:\s*;|$)/i))
  const closing = readRedcliffeCareers(await read(CAREERS_URL, pageType))
  active.throwIfAborted()
  check(opening.client === closing.client && JSON.stringify(opening.rows) === JSON.stringify(closing.rows),
    'the public careers list or deployed client changed during collection')
  const observedAt = new Date(now()).toISOString()
  const { jobs, held } = projectRoster(closing.rows, observedAt)
  const complete = held === 0
  for (const job of jobs) job.sourceListingComplete = complete
  attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: closing.rows.length,
    observedVacancyCount: closing.rows.length, sourceScopeComplete: false })
  return attachInventoryEvidence(jobs, { status: complete ? (closing.rows.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
    surface: CAREERS_URL, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false,
    pagesFetched: 2, reportedTotal: closing.rows.length, indiaFacetCount: complete ? jobs.length : null, verifiedAt: observedAt,
    reason: complete ? 'Both reads of the rendered careers data reconciled with its authored vacancy and posting date fields.'
      : 'The paired careers roster contains entries with unresolved role details or work locations.' })
}
