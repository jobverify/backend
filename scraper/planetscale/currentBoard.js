import { isDeepStrictEqual } from 'node:util'

import { runApiPortalScraper } from '../../scraper-support/apiPortal/engine.js'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { nativeEnvelopeFailed } from '../../scraper-support/native-sources/declaredGreenhouse/nativeCareers.js'
import { geography } from '../../scraper-support/native-sources/declaredGreenhouse/nativeData.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'

export const CAREERS_URL = 'https://planetscale.com/careers'
export const FEED_URL = 'https://boards-api.greenhouse.io/v1/boards/planetscale/jobs?content=true'
const roleURL = /^https:\/\/job-boards\.greenhouse\.io\/planetscale\/jobs\/([1-9]\d*)$/
const regionalLocation = 'Remote - EMEA, Remote - NA'
const regionalOffices = [[4007380009, 'Remote - EMEA'], [4007382009, 'Remote - NA']]
const normalize = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

function requireScope(condition, reason) {
  if (!condition) throw Object.assign(Error(`[planetscale] ${reason}`), {
    abortRetries: true, softFailure: true, failureKind: 'coverage_gap', lifecycleCleanupAllowed: false,
  })
}

function readCards(html) {
  const document = readNativeDocument(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const headings = document.nodes(node => node.tag === 'h2').map(node => document.text(node))
  requireScope(isDeepStrictEqual(activeHead(html).titles, ['Careers — PlanetScale']) && isDeepStrictEqual(canonical, [CAREERS_URL])
    && headings.includes('Global hiring guidelines') && headings.includes('Current openings')
    && !document.nodes(node => node.tag === 'base').length, 'Current employer careers identity or openings section changed')
  const regionalPolicy = document.nodes(node => node.tag === 'p').some(node =>
    /the job post on our career site will identify whether the role is location specific or can be remote/i.test(document.text(node)))
  const cards = new Map()
  for (const link of document.nodes(node => node.tag === 'a' && roleURL.test(node.attrs.href ?? ''))) {
    const id = Number(roleURL.exec(link.attrs.href)[1])
    const cells = link.children.filter(node => typeof node !== 'string' && node.tag === 'span')
    requireScope(Number.isSafeInteger(id) && !cards.has(id) && cells.length === 2, 'Current published role ID or listing format is ambiguous')
    cards.set(id, { url: link.attrs.href, title: document.text(cells[0]), location: document.text(cells[1]) })
  }
  requireScope(cards.size > 0 && cards.size <= 200, 'Current published roster is empty or exceeds the collection bound')
  return { cards, regionalPolicy }
}

async function qualifyRole(row, card, regionalPolicy, read) {
  const evidence = geography(row, { nodes: new Map() })
  if (!evidence.sourceCountryScopeUnresolved && evidence.sourceNativeCountries.length) {
    return { id: row.id, countries: evidence.sourceNativeCountries.toSorted(), regions: [] }
  }
  const offices = row.offices?.map(office => [office.id, office.name]).toSorted((a, b) => a[0] - b[0])
  if (!regionalPolicy || card.location !== regionalLocation || evidence.sourceNativeCountryConflict
    || evidence.sourceNativeCountryEvidence.typedMetadata.length || row.offices?.some(office => office.location != null)
    || !isDeepStrictEqual(offices, regionalOffices)) return null

  const html = await read(card.url)
  const document = readNativeDocument(html)
  const details = document.nodes(node => node.tag === 'div' && document.hasClass(node, 'job__location'))
  if (!isDeepStrictEqual(activeHead(html).titles, [`Job Application for ${card.title} at PlanetScale`])
    || details.length !== 1 || document.text(details[0]) !== regionalLocation) return null
  return { id: row.id, countries: [], regions: ['Europe, Middle East and Africa', 'North America'] }
}

async function collectSnapshot(read) {
  const { cards, regionalPolicy } = readCards(await read(CAREERS_URL))
  const payload = JSON.parse(await read(FEED_URL))
  requireScope(!nativeEnvelopeFailed(payload) && Array.isArray(payload?.jobs) && payload.meta?.total === cards.size
    && payload.jobs.length === cards.size && new Set(payload.jobs.map(row => row?.id)).size === cards.size
    && [payload, payload.meta].every(item => item.hasMore !== true && ['next', 'nextPage', 'nextCursor'].every(key => item[key] == null)),
    'The native roster does not reconcile with the public Careers listing')

  const worksites = []
  for (const row of payload.jobs.toSorted((left, right) => left.id - right.id)) {
    const card = cards.get(row.id)
    requireScope(card && row.company_name === 'PlanetScale' && row.absolute_url === card.url && card.title === normalize(row.title)
      && card.location === normalize(row.location?.name) && Number.isSafeInteger(row.internal_job_id) && row.internal_job_id > 0
      && hasSourceDescription({ sourceDescription: row.content }), 'A native posting diverges from the current employer listing or lacks substantive detail')
    worksites.push(await qualifyRole(row, card, regionalPolicy, read))
  }
  return { payload, worksites }
}

export async function runCurrentPlanetScaleBoard(provider, { fetchImpl = globalThis.fetch, signal: callerSignal } = {}) {
  const deadline = AbortSignal.timeout(90000)
  const signal = callerSignal ? AbortSignal.any([callerSignal, deadline]) : deadline
  let pagesFetched = 0
  const read = async url => {
    const packet = await boundedDeclaredPublicGet(url, { signal, timeoutMs: 15000,
      overflowError: Error('PlanetScale public entity exceeds input limit'),
      fetchImpl: async (request, init) => {
        const response = await fetchImpl(request, { ...init, credentials: 'omit' })
        await requireNativeHttpResponse(response, request, { signal: init.signal, callerSignal, context: 'PlanetScale' })
        return response
      },
    })
    const type = url === FEED_URL ? /^application\/json(?:;|$)/i : /^text\/html(?:;|$)/i
    requireScope(type.test(packet.headers['content-type']), 'Public recruitment response type changed')
    pagesFetched++
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(packet.bodyBase64, 'base64'))
  }

  const opening = await collectSnapshot(read)
  const closing = await collectSnapshot(read)
  const nativeJobs = await runApiPortalScraper({ provider, signal, fetchJson: async url => {
    requireScope(url === FEED_URL, 'The registered mapping requested a different native surface')
    return closing.payload
  } })
  const jobs = [...nativeJobs]
  const mapped = new Set(jobs.map(job => String(job.jobId)))
  const complete = closing.worksites.every(Boolean) && isDeepStrictEqual(opening.worksites, closing.worksites)
    && mapped.size === closing.worksites.filter(worksite => worksite.countries.includes('India')).length
    && closing.worksites.every(worksite => worksite.countries.includes('India') === mapped.has(String(worksite.id)))
  attachSourceObservationEvidence(jobs, { source: provider.source, recordKind: 'vacancy-rows', observedRecordCount: closing.payload.jobs.length,
    observedVacancyCount: closing.payload.jobs.length, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { source: provider.source, worksites: closing.worksites,
    observedNativeRoles: closing.payload.jobs.length, lifecycleCleanupAllowed: false } })
  return attachInventoryEvidence(jobs, { status: complete ? 'complete-inventory' : 'coverage-gap', surface: FEED_URL, firstParty: true,
    listingComplete: complete, reportedTotal: complete ? closing.payload.jobs.length : null, indiaFacetCount: complete ? jobs.length : null,
    lifecycleCleanupAllowed: false, pagesFetched, verifiedAt: new Date().toISOString(),
    reason: complete ? 'PlanetScale Careers, Greenhouse roster and published worksite requirements verified.' : 'PlanetScale opening and closing worksite scopes could not be reconciled.' })
}
