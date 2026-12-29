import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryDelegationEvidence } from '../../scraper-support/utils/inventoryDelegationEvidence.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readLiteralFlightRecords } from '../../scraper-support/utils/kulaFlight.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'
import {
  buildGreenhouseJobsApiUrl,
  extractJobsFromGreenhousePayload,
  GREENHOUSE_ALERT_URL,
  hasOfficialCareersSignal,
} from '../fivetran/script.js'

export const CAREERS_URL = 'https://www.getdbt.com/about-us/careers'
const FIVETRAN_CAREERS_URL = 'https://www.fivetran.com/careers'
const FIVETRAN_ROLE_URL = 'https://www.fivetran.com/careers/job'
const FEED_URL = buildGreenhouseJobsApiUrl('fivetran')
const SOURCE = 'dbtlabs'
const CANONICAL_SOURCE = 'fivetran'
const EMPLOYER = 'Fivetran'
const componentReference = /^\$L([0-9a-f]+)$/i
const openPriorities = new Set([null, 'P1 (+Approved Sourcing)'])
const fail = (message, fields) => firstPartyFailure(SOURCE, message, {
  failureKind: 'coverage_gap', sourceScopeComplete: false, ...fields,
})
const one = (items, label) => {
  if (items.length !== 1) throw fail('Expected one ' + label)
  return items[0]
}

function elements(node) {
  if (!Array.isArray(node)) return []
  if (node[0] === '$') return [node, ...elements(node[3]?.children)]
  return node.flatMap(elements)
}

const priority = job => {
  const items = Array.isArray(job.metadata) ? job.metadata.filter(item => item?.name === 'Priority Status') : []
  return items.length === 1 ? items[0].value : undefined
}

function jobIdentity(job) {
  if (!Number.isSafeInteger(job?.id) || job.id < 1 || typeof job.company_name !== 'string'
    || job.company_name.trim() !== EMPLOYER
    || typeof job.title !== 'string' || !job.title.trim() || typeof job.location?.name !== 'string'
    || !job.location.name.trim() || job.absolute_url !== FIVETRAN_ROLE_URL + '?gh_jid=' + job.id) {
    throw fail('Published Fivetran role identity changed')
  }
  const priorityLabel = priority(job)
  return JSON.stringify([job.id, job.title, job.location.name, job.absolute_url, job.requisition_id,
    job.first_published, job.updated_at, job.application_deadline, typeof priorityLabel, priorityLabel])
}

function roleMap(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 500) throw fail('Invalid public vacancy count')
  const byId = new Map()
  for (const job of rows) {
    const identity = jobIdentity(job)
    if (byId.has(job.id)) throw fail('Duplicate native role identity')
    byId.set(job.id, { job, identity })
  }
  return byId
}

function publishedRoleModel(records) {
  const sections = [...records.values()].map(record => record.value)
    .filter(value => Array.isArray(value) && value[0] === '$' && value[1] === 'section' && value[3]?.id === 'roles')
  const section = one(sections, 'authored Open roles section')
  const contained = elements(section)
  one(contained.filter(node => node[1] === 'h2' && node[3]?.id === 'open-roles-at-dbt-labs'
    && node[3].children === 'Open roles at dbt Labs'), 'authored Open roles heading')
  const carrier = one(contained.filter(node => typeof node[3]?.children === 'string'
    && componentReference.test(node[3].children)), 'job section model reference')
  const model = records.get(componentReference.exec(carrier[3].children)[1])?.value
  const reference = Array.isArray(model) ? componentReference.exec(model[1]) : null
  const module = reference ? records.get(reference[1])?.raw : null
  if (!module?.startsWith('I[') || JSON.parse(module.slice(1))[2] !== 'JobListClient'
    || !Array.isArray(model[3]?.departments)) throw fail('Published JobListClient model changed')
  const departments = model[3].departments
  if (!departments.length || departments.length > 100
    || departments.some(item => typeof item?.name !== 'string' || !Array.isArray(item.jobs))) {
    throw fail('Published department records are unavailable')
  }
  return roleMap(departments.flatMap(item => item.jobs))
}

function assertPublisher(page, expected) {
  const doc = readNativeDocument(page.body, { sourceRanges: true })
  const titles = doc.nodes(node => node.tag === 'title' && node.sourceNamespace !== 'svg')
  if (titles.some(node => /^(?:just a moment|access denied|verify you are human)\b/i.test(node.raw?.trim() ?? ''))
    || doc.nodes(node => node.tag === 'form' && node.attrs.id === 'challenge-form').length) {
    throw fail('Public employer page returned an access challenge', {
      httpStatus: page.status, responseUrl: page.url, accessChallenge: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied',
    })
  }
  const canonical = one(doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'publisher canonical URL')
  if (canonical.attrs.href !== expected) throw fail('Current publisher URL identity changed')
  return doc
}

function inspectDbtCareers(page) {
  const doc = assertPublisher(page, CAREERS_URL)
  one(doc.nodes(node => node.tag === 'h1' && doc.text(node) === 'Come build with us at dbt Labs'), 'active dbt Labs careers heading')
  one(doc.nodes(node => node.tag === 'h2' && node.attrs.id === 'open-roles-at-dbt-labs'
    && doc.text(node) === 'Open roles at dbt Labs'), 'active vacancy heading')
  if (!doc.nodes(node => node.tag === 'h2' && /dbt Labs\s*\+\s*Fivetran/i.test(doc.text(node))).length) {
    throw fail('Current employer relationship declaration changed')
  }
  const frames = doc.nodes(node => node.tag === 'script' && !node.attrs.src
    && node.raw?.trim().startsWith('self.__next_f.push('))
    .map(node => '<script>' + node.raw + '</script>').join('')
  const records = readLiteralFlightRecords(frames, { allowEmptyAsyncStreams: true })
  if (!records) throw fail('Published vacancy model is unavailable')
  return publishedRoleModel(records)
}

function inspectFivetranCareers(page) {
  const doc = assertPublisher(page, FIVETRAN_CAREERS_URL)
  if (!hasOfficialCareersSignal(page.body) || !doc.nodes(node => node.tag === 'a'
    && node.attrs.href === GREENHOUSE_ALERT_URL && /\bFivetran\b/i.test(doc.text(node))).length) {
    throw fail('Fivetran’s active Greenhouse recruitment declaration changed')
  }
}

const isIndiaLocation = value => typeof value === 'string' && value.split(';').every(location =>
  location.split(',').some(part => /^India$/i.test(part.trim())))
const hasIndiaOffice = job => Array.isArray(job.offices) && job.offices.length > 0
  && job.offices.every(office => isIndiaLocation(office?.location)
    && (!office.country || /^(?:IN|India)$/i.test(office.country)))

function finishRows(rows, observedAt) {
  const checkedAt = Date.parse(observedAt)
  const qualified = rows.filter(job => {
    const label = priority(job)
    const publishedAt = Date.parse(job.first_published)
    return hasIndiaOffice(job) && openPriorities.has(label)
      && typeof job.first_published === 'string' && publishedAt > 0 && publishedAt <= checkedAt
      && (job.application_deadline == null || Date.parse(job.application_deadline) > checkedAt)
  })
  const results = extractJobsFromGreenhousePayload({ jobs: qualified }, { scrapedAt: observedAt })
    .filter(job => hasSourceDescription({ jobDescription: job.jobDescription }))
  const rawById = new Map(qualified.map(job => [job.id, job]))
  return results.map(job => {
    const native = rawById.get(job.jobId)
    return {
      ...job,
      country: 'India',
      postingDate: new Date(native.first_published).toISOString().slice(0, 10),
      originalPublicationDate: native.first_published,
      sourceCompanyName: native.company_name.trim(),
      companyCareerPage: FIVETRAN_CAREERS_URL,
      companyDomain: 'fivetran.com',
      atsPlatform: 'greenhouse',
      sourceScopeComplete: false,
      lifecycleCleanupAllowed: false,
    }
  })
}

async function readCohort(reader) {
  const sourcePage = await reader.read(CAREERS_URL)
  const listed = inspectDbtCareers(sourcePage)
  const companyPage = await reader.read(FIVETRAN_CAREERS_URL)
  inspectFivetranCareers(companyPage)
  const feed = await reader.read(FEED_URL)
  let payload
  try { payload = JSON.parse(feed.body) } catch (cause) { throw fail('Invalid native Fivetran inventory', { cause }) }
  if (!Array.isArray(payload?.jobs) || payload.meta?.total !== payload.jobs.length) {
    throw fail('Native Fivetran inventory count changed')
  }
  const native = roleMap(payload.jobs)
  if ([...listed].some(([id, row]) => row.identity !== native.get(id)?.identity)) {
    throw fail('dbt Labs roster disagrees with a current Fivetran native role')
  }
  const signature = JSON.stringify([...listed.values()].map(item => item.identity).sort())
  return { listed, native, signature, feedSHA256: feed.sha256 }
}

export async function runCurrentDbtDelegation(options = {}) {
  const verifiedAt = options.now?.() ?? new Date().toISOString()
  if (!Number.isFinite(Date.parse(verifiedAt))) throw fail('Invalid current observation date')
  const reader = createCurrentNativeReader(options, {
    source: SOURCE, admitted: [[CAREERS_URL, 'html'], [FIVETRAN_CAREERS_URL, 'html'], [FEED_URL, 'json']],
  })
  const receipts = () => reader.stats().receipts.map(({ requestedUrl, finalUrl, status, bytes, sha256 }) =>
    ({ url: requestedUrl, finalUrl, status, bytes, sha256 }))
  try {
    const opening = await readCohort(reader)
    const closing = await readCohort(reader)
    if (opening.signature !== closing.signature || opening.feedSHA256 !== closing.feedSHA256) {
      throw fail('Current published and native roles changed between verification passes')
    }
    const india = [...opening.listed.keys()].map(id => opening.native.get(id).job)
      .filter(job => isIndiaLocation(job.location.name))
    const jobs = finishRows(india, verifiedAt)
    const responses = receipts()
    attachSourceObservationEvidence(jobs, {
      source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: opening.listed.size,
      observedVacancyCount: opening.listed.size, sourceScopeComplete: false,
    })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
      ...jobs.nativeCollectionEvidence, canonicalSource: CANONICAL_SOURCE, originalResponses: responses,
      nativeRecordCount: opening.native.size, observedIndiaVacancyCount: india.length,
      heldIndiaVacancyCount: india.length - jobs.length, lifecycleCleanupAllowed: false,
    } })
    attachInventoryDelegationEvidence(jobs, {
      source: SOURCE, sources: [CANONICAL_SOURCE], preservesChildSourceAndCompany: true, verifiedAt,
      evidence: { method: 'official-merged-employer-native-vacancy-match', url: CAREERS_URL, responses },
    })
    reader.check()
    return attachInventoryEvidence(jobs, {
      status: 'coverage-gap', surface: CAREERS_URL, firstParty: true, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: responses.length, verifiedAt,
      reason: 'matched-fivetran-roles-on-dbt-careers-with-unverified-wider-inventory',
    })
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.defineProperty(error, 'nativeCollectionEvidence', {
        value: { source: SOURCE, originalResponses: receipts(), sourceScopeComplete: false, lifecycleCleanupAllowed: false },
        configurable: true,
      })
    }
    throw error
  } finally {
    reader.close()
  }
}
