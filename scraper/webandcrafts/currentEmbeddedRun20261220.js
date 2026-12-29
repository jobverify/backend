import {isDeepStrictEqual} from 'node:util'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {INDEX} from './currentProtocol20261120.js'
import {embeddedListing} from './currentEmbedded20261220.js'
import {embeddedRole} from './currentEmbeddedDetail20261220.js'
import {createEmbeddedReader} from './currentEmbeddedRead20261220.js'

const unique = values => [...new Set(values)]
const failure = message => Object.assign(new Error('Webandcrafts native collection: ' + message), {
  abortRetries: true, failureKind: 'parser_or_contract_error', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
})
const rowIdentity = row => ({record: row.originalRecord, departmentId: row.departmentId,
  department: row.department, activeCategory: row.originalCategory?.is_active, url: row.url, nativeLinks: row.nativeLinks})

// Applicant counters, raw CMS timestamps, category display totals and siblings
// are not this role's eligibility. Everything else in the retained role record
// participates in closing comparison; each parser separately holds new fields.
// Resolve Flight text references before comparison so their framing IDs cannot
// masquerade as a change to the full native criteria.
const roleCriteria = job => {
  const record = structuredClone(job.sourceNativeRoleModel)
  if (record) {
    for (const name of ['created_at', 'updated_at', 'total_applicants']) delete record[name]
    const category = record.wac_pro_job_dept
    if (category) record.wac_pro_job_dept = {id: category.id, category_name: category.category_name,
      is_active: category.is_active, ownSummaries: category.job_post?.filter(row => String(row.id) === job.nativePublicJobId)}
    for (const [name, value] of Object.entries(job.sourceNativeSelectedCriteria ?? {})) record[name] = value.resolved
  }
  return {record, description: job.sourceDescription, country: job.country, location: job.location,
    title: job.title, requisitionId: job.requisitionId, postingDate: job.postingDate, closingDate: job.closingDate,
    dates: job.sourceNativeDates, application: job.sourceNativeApplication.nativeBinding,
    enabledApplicationControls: job.sourceNativeApplication.nativeEnabledControlsObserved}
}

const observation = row => ({nativePublicJobId: row.id, row: structuredClone(row), closingRow: null,
  opening: null, closing: null, job: null, criteriaHolds: [...row.holds], holds: [...row.holds]})
const hold = (entry, reason, criteria = true) => {
  entry.holds.push(reason)
  if (criteria) entry.criteriaHolds.push(reason)
}
const finishObservation = entry => {
  entry.holds = unique(entry.holds)
  entry.criteriaHolds = unique(entry.criteriaHolds)
  if (!entry.job) return
  const job = entry.job
  job.sourceCriteriaHolds = unique([...job.sourceCriteriaHolds, ...entry.criteriaHolds])
  const complete = entry.opening?.sourceDetailComplete === true && entry.closing?.sourceDetailComplete === true
    && job.sourceCriteriaHolds.length === 0 && Boolean(entry.closingRow)
  job.sourceDetailComplete = complete
  job.sourceDetailStatus = complete ? 'complete' : 'partial'
  job.sourceDetailFailureKind = complete ? null : 'native-role-criteria-or-closing-hold'
  job.detailClosingQualified = complete
  job.sourceDetailClosingQualified = complete
  job.sourceNativeApplication.closingQualified = complete
  job.sourceNativeClosingRecord = entry.closingRow ? structuredClone(entry.closingRow) : null
}

// This is the direct current native collection path. It deliberately makes no
// company-total or cleanup assertion: 35 saved summary rows and 49 advertised
// openings are different observations, and no complete pagination contract was
// declared by their owner. Registration remains a separate reviewed change.
export async function runEmbeddedCurrent(options = {}) {
  options.signal?.throwIfAborted()
  const limit = options.maxJobs ?? 1000
  if (!Number.isSafeInteger(limit) || limit < 0 || limit > 1000) throw failure('invalid finite native role cap')
  const at = new Date((options.now ?? (() => new Date().toISOString()))()).toISOString()
  const io = createEmbeddedReader(options)
  const audit = {source: 'webandcrafts', recordKind: 'vacancy-rows', scope: 'configured native embedded listing and its literal role hrefs',
    observedAt: at, openingListing: null, closingListing: null, observations: [], originalResponses: [],
    observedRecordCount: 0, observedVacancyCount: 0, companyIndiaTotal: null, companyGlobalTotal: null,
    sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    nativeProgramsExecuted: false, backendActivationVerified: false, applicationSubmitted: false,
    requestedRoleCap: limit, attemptedRoleCount: 0, scopeHolds: []}
  const retain = () => {
    audit.originalResponses = structuredClone(io.receipts)
    audit.observedRecordCount = audit.observations.length
    audit.observedVacancyCount = audit.observations.length
    audit.reader = io.stats()
  }
  try {
    if (limit === 0) audit.scopeHolds.push('native-listing-not-read-caller-cap')
    else {
      audit.openingListing = embeddedListing((await io.read(INDEX)).text)
      audit.scopeHolds.push(...audit.openingListing.scopeHolds)
      audit.observations = audit.openingListing.rows.map(observation)
      for (const entry of audit.observations) {
        io.check()
        if (audit.attemptedRoleCount >= limit) { hold(entry, 'native-detail-not-read-caller-cap', false); continue }
        if (entry.criteriaHolds.length || !entry.row.url) { hold(entry, 'native-detail-not-read-listing-contract'); continue }
        audit.attemptedRoleCount++
        io.allowRole(entry.row.url)
        try {
          const opening = await io.read(entry.row.url)
          entry.opening = embeddedRole(opening.text, entry.row, {responseUrl: opening.url, observedAt: at})
          entry.job = structuredClone(entry.opening)
          for (const reason of entry.opening.sourceCriteriaHolds) hold(entry, reason)
          if (!entry.opening.country) hold(entry, 'native-role-country-unresolved', false)
          else if (entry.opening.country !== 'India') hold(entry, 'native-role-outside-India', false)
          if (!entry.opening.sourceDetailComplete) { hold(entry, 'native-closing-detail-not-read-opening-contract'); continue }
          const closing = await io.read(opening.url)
          entry.closing = embeddedRole(closing.text, entry.row, {responseUrl: closing.url, observedAt: at})
          entry.job = structuredClone(entry.closing)
          for (const reason of entry.closing.sourceCriteriaHolds) hold(entry, reason)
          if (!entry.closing.country) hold(entry, 'native-role-country-unresolved', false)
          else if (entry.closing.country !== 'India') hold(entry, 'native-role-outside-India', false)
          if (entry.closing.sourceDetailComplete && !isDeepStrictEqual(roleCriteria(entry.opening), roleCriteria(entry.closing))) hold(entry, 'native role criteria or identity changed at closing')
        } catch (error) {
          if (!error?.nativeRoleUnavailable) throw error
          hold(entry, 'native role unavailable with HTTP ' + error.status + '; closure unverified')
        }
      }
      audit.closingListing = embeddedListing((await io.read(INDEX)).text)
      audit.scopeHolds.push(...audit.closingListing.scopeHolds)
      const closingById = new Map()
      for (const row of audit.closingListing.rows) {
        const entries = closingById.get(row.id) ?? []
        entries.push(row); closingById.set(row.id, entries)
      }
      const openingIds = new Set(audit.observations.map(entry => entry.nativePublicJobId))
      for (const entry of audit.observations) {
        const rows = closingById.get(entry.nativePublicJobId) ?? []
        if (rows.length !== 1) { hold(entry, rows.length ? 'closing native summary ID is duplicated' : 'closing native summary is missing; closure unverified'); continue }
        entry.closingRow = structuredClone(rows[0])
        for (const reason of rows[0].holds) hold(entry, reason)
        if (!isDeepStrictEqual(rowIdentity(entry.row), rowIdentity(rows[0]))) hold(entry, 'native summary criteria or identity changed at closing')
      }
      for (const row of audit.closingListing.rows) if (!openingIds.has(row.id)) {
        const entry = observation(row)
        entry.closingRow = structuredClone(row)
        hold(entry, 'native role first observed at closing; opening and detail unverified')
        audit.observations.push(entry)
      }
    }
    for (const entry of audit.observations) finishObservation(entry)
    audit.scopeHolds = unique(audit.scopeHolds)
    retain()
    const jobs = audit.observations.filter(entry => entry.job?.sourceDetailComplete && entry.job.country === 'India'
      && entry.job.detailClosingQualified && entry.holds.length === 0).map(entry => entry.job)
    attachSourceObservationEvidence(jobs, {source: 'webandcrafts', recordKind: 'vacancy-rows',
      observedRecordCount: audit.observedRecordCount, observedVacancyCount: audit.observedVacancyCount,
      sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null})
    Object.defineProperty(jobs, 'nativeCollectionEvidence', {value: audit, configurable: true})
    if (options.onAudit) await io.callback(() => options.onAudit(structuredClone(audit)))
    io.check()
    return attachInventoryEvidence(jobs, {status: 'coverage-gap', surface: INDEX,
      firstParty: Boolean(audit.openingListing), listingComplete: false, pagesFetched: io.receipts.length,
      reportedTotal: null, indiaFacetCount: null, verifiedAt: at, lifecycleCleanupAllowed: false,
      reason: 'native embedded observations; paired role criteria; broader inventory and unresolved role countries held'})
  } catch (error) {
    for (const entry of audit.observations) finishObservation(entry)
    retain()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      error.nativeEvidence = audit
      error.partial = audit.observations.length > 0
      error.abortRetries = true
      error.sourceScopeComplete = false
      error.lifecycleCleanupAllowed = false
      error.failureKind ??= 'parser_or_contract_error'
    }
    throw error
  } finally { io.close() }
}
