import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

import { postURI } from '../../scraper-support/native-sources/declaredGreenhouse/nativeData.js'
import { matchesAuthoredIntegrity, selectReviewedDeclaredAsset } from '../../scraper-support/native-sources/declaredGreenhouse/reviewedDeclaredAssets.js'
import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { nativeCountryName, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { greenhouseLocationLabels, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createPublishingGapAtsScraper, publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'

const REGION_GROUPS = new Set(['APAC', 'EMEA', 'LATAM'])
const codeCountry = value => nativeCountryName(value === 'USA' ? 'US' : value) || nativeLocationCountryName(value)

function requireCymulate(condition, message) {
  if (!condition) throw Object.assign(new Error(`[cymulate] ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
}

function readDocument(html, url) {
  const head = activeHead(html)
  if (head.titles.some(title => /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(title))) {
    throw Object.assign(new Error(`[cymulate] HTTP 200 access challenge at ${url}`), {
      httpStatus: 200, accessChallenge: true, softFailure: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false,
    })
  }
  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  return { document, titles: head.titles, canonicals }
}

function qualifiesRole(html, row) {
  const view = readDocument(html, row.absolute_url)
  const headings = view.document.nodes(node => node.tag === 'h1' && view.document.text(node) === row.title.trim())
  const locations = view.document.nodes(node => view.document.hasClass(node, 'job__location')).map(node => view.document.text(node))
  return isDeepStrictEqual(view.titles, [`Job Application for ${row.title.trim()} at Cymulate`])
    && view.canonicals.length === 1 && [row.absolute_url, row.absolute_url.replace(/^https:/, 'http:')].includes(view.canonicals[0])
    && !view.document.nodes(node => node.tag === 'base' || node.attrs['http-equiv']?.toLowerCase() === 'refresh').length
    && headings.length === 1 && isDeepStrictEqual(locations, [row.location.name])
}

function nativeSnapshot(text, profile) {
  let payload
  try { payload = JSON.parse(text) } catch { requireCymulate(false, 'Invalid public Greenhouse JSON') }
  const rows = payload?.jobs
  requireCymulate(!publicAtsInventoryError(payload) && Array.isArray(rows) && payload.meta?.total === rows.length
    && [payload, payload.meta].every(value => value.hasMore !== true && ['next', 'nextPage', 'nextCursor'].every(key => value[key] == null)),
  'Published Cymulate board total is incomplete')
  requireCymulate(rows.every(row => row?.company_name === profile.publisherName && Number.isSafeInteger(row.id) && row.id > 0
    && typeof row.title === 'string' && row.title.trim() && postURI(row.absolute_url, row.id, profile))
    && new Set(rows.map(row => row.id)).size === rows.length, 'Published Cymulate employer or post identity changed')
  return { ...payload, jobs: rows.toSorted((a, b) => a.id - b.id) }
}

async function reconcileWorksite(row, readRole) {
  const location = row.location?.name
  const country = codeCountry(location)
  const evidence = { id: String(row.id), url: row.absolute_url, title: row.title.trim(), location, country: null }
  if (!country || !Array.isArray(row.offices) || hasUnhandledGreenhouseGeography(row)) return evidence
  const groups = row.offices.filter(office => office?.location === null && REGION_GROUPS.has(office.name))
  const groupNames = new Set(groups.map(office => office.name))
  if (!row.offices.every(office => groups.includes(office) || codeCountry(office?.location || office?.name) === country)
    || !greenhouseLocationLabels(row).every(label => label === location || groupNames.has(label) || codeCountry(label) === country)) return evidence
  // The reviewed employer client renders and filters the raw location.name, while
  // the addressed posting confirms the worksite for each addressless regional group.
  const hostedWorksiteConfirmed = groupNames.size > 0 && qualifiesRole((await readRole(row.absolute_url)).text, row)
  if (groupNames.size && !hostedWorksiteConfirmed) return evidence
  return { ...evidence, country, regionalOfficeGroups: [...groupNames], hostedWorksiteConfirmed }
}

export async function runCurrentBoard(profile, provider, { fetchImpl = globalThis.fetch, signal, maxJobs = null,
  sourceTimeoutMs = 90000, now = () => new Date().toISOString(), onAudit, onRecords } = {}) {
  signal?.throwIfAborted()
  if (maxJobs !== null && (!Number.isSafeInteger(maxJobs) || maxJobs < 0)) throw new RangeError('Invalid Cymulate job limit')
  if (!Number.isSafeInteger(sourceTimeoutMs) || sourceTimeoutMs < 1 || sourceTimeoutMs > 120000) throw new RangeError('Invalid Cymulate source deadline')
  const deadline = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const permitted = new Map([[profile.primaryURL, /^text\/html$/i]])
  const receipts = []
  const transport = createHTMLTransport({ validateURL: url => requireCymulate(permitted.has(url), 'Undeclared Cymulate read URL'),
    expectedContentType: url => url === profile.publicAPIURL ? 'application/json' : 'text/html' }, {
    signal: deadline,
    fetchImpl: async (url, init) => {
      const response = await fetchImpl(url, init)
      await requireNativeHttpResponse(response, url, { context: 'Cymulate current publisher', signal: init.signal, callerSignal: signal ?? null })
      return response
    },
  })
  const read = async url => {
    const packet = await transport(url)
    const mime = packet.headers['content-type']?.split(';')[0].trim()
    requireCymulate(permitted.get(url).test(mime ?? '') && packet.body.length, 'Unexpected Cymulate public response format')
    const sha256 = createHash('sha256').update(packet.body).digest('hex')
    receipts.push({ url, status: packet.status, bytes: packet.body.length, sha256 })
    return { ...packet, sha256, text: new TextDecoder('utf-8', { fatal: true }).decode(packet.body) }
  }
  const snapshot = async () => {
    const current = await read(profile.primaryURL)
    const publisher = readDocument(current.text, profile.primaryURL)
    requireCymulate(isDeepStrictEqual(publisher.canonicals, [profile.primaryURL]) && publisher.titles.length === 1
      && /\bCymulate\b/i.test(publisher.titles[0]), 'Current first-party Cymulate employer identity changed')
    const declaration = selectReviewedDeclaredAsset(current.text, profile)
    requireCymulate(declaration, 'Current Cymulate career client is missing or unreviewed')
    permitted.set(declaration.scriptURL, /^(?:text|application)\/(?:java|ecma)script$/i)
    const client = await read(declaration.scriptURL)
    requireCymulate(client.sha256 === declaration.scriptSHA256 && matchesAuthoredIntegrity(declaration, client.body.toString('base64'))
      && client.text.includes(`fetch(${JSON.stringify(profile.publicAPIURL)})`) && client.text.includes('.location.name'),
    'Current Cymulate careers client or its public declaration changed')
    permitted.set(profile.publicAPIURL, /^application\/json$/i)
    return { client: declaration.scriptURL, clientSHA256: client.sha256,
      payload: nativeSnapshot((await read(profile.publicAPIURL)).text, profile) }
  }

  const opening = await snapshot()
  const active = opening.payload.jobs.filter(row => !isGreenhouseProspectPost(row) && row.isListed !== false)
  requireCymulate(active.length <= 64, 'Cymulate location-check request scope exceeds its bound')
  const roles = []
  for (const row of active) {
    roles.push(await reconcileWorksite(row, async url => {
      permitted.set(url, /^text\/html$/i)
      return read(url)
    }))
  }
  const closing = await snapshot()
  requireCymulate(isDeepStrictEqual(opening, closing), 'Cymulate client declaration or board changed during collection')

  const india = new Map(roles.filter(role => role.country === 'India').map(role => [role.id, role]))
  let mapped = []
  if (india.size) {
    const matching = await createPublishingGapAtsScraper({ ...provider, adapter: 'publicAts', sourceScopeComplete: false }).run({
      signal: deadline, fetchJson: async url => {
        requireCymulate(url === profile.publicAPIURL, 'Native mapper requested an undeclared Cymulate feed')
        return opening.payload
      },
    })
    mapped = matching.filter(job => india.has(String(job.jobId))).map(job => ({ ...job, sourceLocationEvidence: india.get(String(job.jobId)) }))
  }
  const jobs = maxJobs === null ? mapped : mapped.slice(0, maxJobs)
  const unresolved = roles.filter(role => !role.country).length
  const complete = !unresolved && jobs.length === india.size
  const audit = { source: profile.source, configuredBoardTotal: roles.length, configuredBoardIndiaTotal: unresolved ? null : india.size,
    unresolvedWorksiteCountries: unresolved, companyIndiaTotal: null, companyGlobalTotal: null,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, roles, receipts }
  if (onAudit) await onAudit(structuredClone(audit))
  deadline.throwIfAborted()
  if (onRecords) await onRecords(structuredClone(roles))
  deadline.throwIfAborted()
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: audit })
  return attachInventoryEvidence(jobs, { status: complete ? opening.payload.meta.total ? 'complete-inventory' : 'verified-empty' : 'coverage-gap',
    surface: profile.publicAPIURL, firstParty: true, listingComplete: complete, pagesFetched: 2, reportedTotal: opening.payload.meta.total,
    indiaFacetCount: unresolved ? null : india.size, lifecycleCleanupAllowed: false, verifiedAt: typeof now === 'function' ? now() : now,
    reason: complete ? 'matched-cymulate-client-and-board-with-confirmed-role-worksites'
      : 'matched-cymulate-client-and-board-with-unresolved-role-country-or-detail-scope' })
}
