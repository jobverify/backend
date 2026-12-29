import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createRuntimeVerifiedPublicAtsScraper } from '../../scraper-support/utils/publicAtsRuntimeInventory.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { advertisedRoles, auditNativeRecords, tenableNativeProvider } from './native.js'
import { auditTenableOfficeCountries, tenableCountryCode } from './officeCountryProof.js'
import { verifyTenableRenderer, verifyTenableRendererTarget } from './rendererBinding.js'
import config from './currentConfig.json' with { type: 'json' }

const accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const challengeTitle = /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)\b/i

const failure = (message, failureKind, receipt = {}) => Object.assign(new Error(`Tenable public jobs: ${message}`), {
  failureKind, softFailure: true, abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  ...receipt,
})

const identityFailure = message => failure(message, 'source_identity_unverified')
const denied = (response, url) => failure(`access stopped at HTTP ${response.status} for ${url}`, 'blocked_or_access_denied', {
  upstreamOutage: true, status: response.status, httpStatus: response.status, requestedUrl: url, responseUrl: response.url,
})

const parseJson = (body, url) => {
  try { return JSON.parse(body) } catch { throw failure(`invalid JSON at ${url}`, 'parser_or_contract_error') }
}

function verifyPublisher(html, url) {
  if (!activeHead(html).titles.some(title => /\bTenable\b/.test(title))) throw identityFailure(`publisher title changed at ${url}`)
  const doc = readVisibleNativeDocument(html, { strict: true })
  const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (canonicals.length !== 1 || canonicals[0].attrs.href !== url) throw identityFailure(`publisher canonical changed at ${url}`)
  return doc
}

function currentWorksite(proof, record, assessment, renderer) {
  const { projection, criteria, reasons } = assessment
  const holds = [...proof.reasons, ...reasons]
  const nativeLocations = typeof record.location?.name === 'string' ? record.location.name.split(',').map(value => value.trim()).filter(Boolean) : []
  const renderedLocations = projection.location?.value
  if (!isDeepStrictEqual(renderedLocations, nativeLocations)) holds.push('renderer-and-native-location-fields-disagree')
  const rawRendererCountries = projection.country?.value
  const renderedCountries = Array.isArray(rawRendererCountries) ? [...new Set(rawRendererCountries.map(label => {
    // The publisher derives this state token from its own Boston location label.
    if (label === 'MA' && proof.countries.includes('US') && nativeLocations.includes('MA - Boston - Office')) return 'US'
    return tenableCountryCode(label, renderer) || null
  }))].sort() : []
  if (!isDeepStrictEqual(renderedCountries, [...proof.countries].sort())) holds.push('renderer-and-native-country-fields-disagree')
  if (!proof.countries.includes('IN') && /\bIndia\b/i.test(criteria.visible)) holds.push('criteria-india-scope-unresolved')
  return { ...proof, rawRendererCountries, renderedCountries, reasons: [...new Set(holds)] }
}

export async function run({ fetchImpl = globalThis.fetch, signal, onAudit, fetchText, fetchJson, fetchPage, maxJobs, maxPages } = {}) {
  if (fetchText !== undefined || fetchJson !== undefined || fetchPage !== undefined) throw identityFailure('body-only transport is unsupported')
  if (maxJobs != null || maxPages != null) throw identityFailure('inventory caps are unsupported')
  const receipts = []
  const read = async (url, mime) => {
    const result = await boundedDeclaredPublicGet(url, { signal, timeoutMs: 20000,
      overflowError: failure(`body budget exhausted at ${url}`, 'parser_or_contract_error'),
      fetchImpl: async (input, init) => {
        const response = await fetchImpl(input, { ...init, credentials: 'omit' })
        if (accessStatuses.has(response.status) || isHttpAccessChallenge(response)) {
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw denied(response, url)
        }
        if (response.status !== 200 || response.url !== url) {
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw failure(`unexpected HTTP status or authority at ${url}`, 'source_identity_unverified', {
            status: response.status, httpStatus: response.status, requestedUrl: url, responseUrl: response.url,
          })
        }
        return response
      },
    })
    const bytes = Buffer.from(result.bodyBase64, 'base64')
    const body = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    const contentType = (result.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
    if (contentType === 'text/html' && activeHead(body).titles.some(title => challengeTitle.test(title.trim()))) throw denied(result, url)
    if (contentType !== mime) throw failure(`unexpected content type at ${url}`, 'parser_or_contract_error')
    receipts.push({ url, responseUrl: result.url, status: result.status, contentType,
      bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
    return body
  }
  const json = async url => parseJson(await read(url, 'application/json'), url)
  const snapshot = async () => {
    const official = await read(config.officialUrl, 'text/html'), publisher = verifyPublisher(official, config.officialUrl)
    if (!publisher.nodes(node => node.tag === 'a' && node.attrs.href
      && new URL(node.attrs.href, config.officialUrl).href === config.searchUrl && /search jobs|view all jobs/i.test(publisher.text(node))).length) {
      throw identityFailure('visible employer search handoff missing')
    }
    const advertised = advertisedRoles(official)
    if (!advertised.length) throw identityFailure('published Greenhouse tenant missing')
    const search = await read(config.searchUrl, 'text/html')
    verifyPublisher(search, config.searchUrl)
    try { verifyTenableRendererTarget(search) } catch (error) { throw identityFailure(error.message) }
    const program = await read(config.rendererUrl, 'application/javascript')
    let renderer
    try { renderer = verifyTenableRenderer(search, program) } catch (error) { throw identityFailure(error.message) }
    const firstParty = await json(renderer.apiUrl)
    if (!Array.isArray(firstParty?.jobs) || firstParty.jobs.some(role => !Number.isSafeInteger(role?.id) || role.id <= 0
      || ![`https://job-boards.greenhouse.io/tenableinc/jobs/${role.id}`, `https://boards.greenhouse.io/tenableinc/jobs/${role.id}`].includes(role.url)
      || role._raw?.company_name !== config.companyName)) throw identityFailure('first-party feed does not bind the declared Greenhouse tenant')
    const payload = await json(config.apiUrl)
    const records = auditNativeRecords(payload, firstParty)
    const offices = await json(config.officeUrl)
    return { official, search, advertised, renderer, firstParty, payload, offices, ...records }
  }
  const opening = await snapshot(), closing = await snapshot()
  for (const field of ['advertised', 'renderer', 'firstParty', 'payload', 'offices']) {
    if (!isDeepStrictEqual(opening[field], closing[field])) throw failure(`${field} changed during the paired reads`, 'parser_or_contract_error')
  }
  const { records, assessments, prospectIds, renderer } = opening
  const countryAudit = auditTenableOfficeCountries(opening.offices, records, tenableNativeProvider, config, renderer, { requireReviewedCriteria: false })
  const recordById = new Map(records.map(record => [String(record.id), record]))
  const workplaceProofs = countryAudit.proofs.map(proof => currentWorksite(proof, recordById.get(proof.jobId), assessments.get(proof.jobId), renderer))
  const qualified = workplaceProofs.filter(proof => !proof.reasons.length)
  const selectedIndia = new Set(qualified.filter(proof => proof.countries.includes('IN')).map(proof => proof.jobId))
  const broaderHolds = countryAudit.reasons.filter(reason => !/:\d+$/.test(reason))
  if (!isDeepStrictEqual(opening.firstParty.filterFields, config.reviewedFirstPartyFilterFields)) broaderHolds.push('renderer-filter-field-contract-changed')
  const engine = createRuntimeVerifiedPublicAtsScraper(tenableNativeProvider)
  const mapped = selectedIndia.size && !broaderHolds.length ? await engine.run({ signal,
    fetchPage: async url => ({ status: 200, url, html: url === config.officialUrl ? opening.official : opening.search }),
    fetchJson: async () => opening.payload,
  }) : []
  const jobs = mapped.filter(job => selectedIndia.has(String(job.jobId))).map(job => {
    const id = String(job.jobId), record = recordById.get(id)
    return { ...job, source: tenableNativeProvider.source, company: record.company_name, companyCareerPage: config.officialUrl,
      sourceScopeComplete: false, sourceListingComplete: false, lifecycleCleanupAllowed: false, sourceDetailComplete: true,
      sourceNativePayload: record, jobDescription: assessments.get(id).criteria.visible }
  })
  const observation = { source: tenableNativeProvider.source, recordKind: records.length === workplaceProofs.length ? 'vacancy-rows' : 'mixed',
    observedRecordCount: records.length, observedVacancyCount: workplaceProofs.length,
    sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null }
  const recordIds = new Set(records.map(row => String(row.id)))
  const audit = { ...observation, receipts, rendererProof: renderer, officeCount: countryAudit.officeCount, prospectIds,
    selectedOutOfIndiaIds: qualified.filter(proof => !proof.countries.includes('IN')).map(proof => proof.jobId),
    workplaceProofs, broaderHolds, advertisedOutsideRoster: opening.advertised.filter(role => !recordIds.has(role.id)),
    lifecycleCleanupAllowed: false }
  attachSourceObservationEvidence(jobs, observation)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
  onAudit?.(structuredClone(audit))
  signal?.throwIfAborted()
  return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: config.apiUrl, firstParty: true,
    listingComplete: false, lifecycleCleanupAllowed: false, reportedTotal: null, indiaFacetCount: null, pagesFetched: receipts.length,
    reason: 'tenable-selected-public-job-board-paired-worksites-broader-scope-unverified', verifiedAt: new Date().toISOString() })
}
