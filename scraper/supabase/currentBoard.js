import { isDeepStrictEqual } from 'node:util'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const CAREERS_PAGE_URL = 'https://supabase.com/careers'
export const ASHBY_JOB_BOARD_URL = 'https://api.ashbyhq.com/posting-api/job-board/supabase'
const sourceName = 'supabase'
const roleURL = /^https:\/\/jobs\.ashbyhq\.com\/supabase\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/
const normalize = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

function requireCurrent(condition, reason) {
  if (!condition) throw Object.assign(Error(`[supabase] ${reason}`), {
    abortRetries: true, softFailure: true, failureKind: 'coverage_gap', lifecycleCleanupAllowed: false,
  })
}

function readCareerCards(html) {
  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  requireCurrent(isDeepStrictEqual(activeHead(html).titles, ['Careers | Supabase']) && isDeepStrictEqual(canonicals, [CAREERS_PAGE_URL])
    && document.nodes(node => node.tag === 'h2' && document.text(node) === 'Open positions').length === 1
    && !document.nodes(node => node.tag === 'base').length, 'The current Careers publisher or openings section changed')

  const cards = new Map()
  for (const anchor of document.nodes(node => node.tag === 'a' && roleURL.test(node.attrs.href))) {
    const id = roleURL.exec(anchor.attrs.href)[1]
    const title = document.nodes(node => node.tag === 'h4', anchor)
    const location = document.nodes(node => node.tag === 'span' && document.hasClass(node, 'truncate'), anchor)
    requireCurrent(!cards.has(id) && title.length === 1 && location.length === 1 && document.text(title[0]) && document.text(location[0]),
      'A current employer role card is incomplete or repeated')
    cards.set(id, { title: document.text(title[0]), location: document.text(location[0]), url: anchor.attrs.href })
  }
  requireCurrent(cards.size > 0, 'No employer role card establishes the public Ashby account')
  return [...cards].sort(([left], [right]) => left.localeCompare(right))
}

async function collect(read) {
  const html = await read(CAREERS_PAGE_URL)
  const cards = readCareerCards(html)
  const payload = JSON.parse(await read(ASHBY_JOB_BOARD_URL))
  requireCurrent(!publicAtsInventoryError(payload) && Array.isArray(payload?.jobs), 'The public Ashby vacancy feed is unavailable')
  const cardById = new Map(cards)
  const listed = payload.jobs.filter(role => role?.isListed === true)
  const nativeIds = new Set(listed.map(role => role.id))
  const discrepancies = listed.filter(role => {
    const card = cardById.get(role.id)
    return !card || card.url !== role.jobUrl || card.title !== normalize(role.title) || card.location !== normalize(role.location)
  }).map(role => role.id)
  const publisherOnly = [...cardById.keys()].filter(id => !nativeIds.has(id))
  const agrees = cards.length === listed.length && nativeIds.size === listed.length && !discrepancies.length && !publisherOnly.length
  return { cards, payload, agrees, listed, discrepancies, publisherOnly }
}

export async function runCurrentSupabase(runNative, { fetchImpl = globalThis.fetch, signal: callerSignal, onAudit } = {}) {
  const deadline = AbortSignal.timeout(90000)
  const signal = callerSignal ? AbortSignal.any([callerSignal, deadline]) : deadline
  let pagesFetched = 0
  const read = async url => {
    const packet = await boundedDeclaredPublicGet(url, { signal, timeoutMs: 15000,
      overflowError: Error('Supabase public recruitment response exceeds input limit'),
      fetchImpl: async (request, init) => {
        const response = await fetchImpl(request, { ...init, credentials: 'omit' })
        await requireNativeHttpResponse(response, request, { signal: init.signal, callerSignal, context: 'Supabase' })
        return response
      },
    })
    const type = url === ASHBY_JOB_BOARD_URL ? /^application\/json(?:;|$)/i : /^text\/html(?:;|$)/i
    requireCurrent(type.test(packet.headers['content-type']), 'The current public recruitment response type changed')
    pagesFetched++
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(packet.bodyBase64, 'base64'))
  }

  const opening = await collect(read)
  const closing = await collect(read)
  const byPostingId = (left, right) => String(left?.id ?? '').localeCompare(String(right?.id ?? ''))
  const stable = opening.agrees && closing.agrees && isDeepStrictEqual(opening.cards, closing.cards)
    && isDeepStrictEqual({ ...opening.payload, jobs: opening.payload.jobs.toSorted(byPostingId) },
      { ...closing.payload, jobs: closing.payload.jobs.toSorted(byPostingId) })
  const nativeJobs = await runNative(closing.payload, { signal })
  const jobs = [...nativeJobs]
  const nativeAudit = nativeJobs.sourceAudit
  const nativeEvidence = nativeAudit.strongestEngineEvidence
  const observed = closing.listed.length
  const complete = stable && nativeEvidence.listingComplete === true && nativeEvidence.indiaFacetCount === jobs.length
  const audit = { ...nativeAudit, currentLiveQualification: stable, noClosingCaptureClaimed: false,
    currentPublisherRosterReconciled: stable, currentPublisherRoleCount: closing.cards.length, observedNativeBoardCount: observed,
    publisherOnlyPostingIds: closing.publisherOnly, unmatchedNativePostingIds: closing.discrepancies,
    currentWorksiteDeclarations: closing.listed.map(role => ({ id: role.id, title: role.title, location: role.location,
      address: role.address, secondaryLocations: role.secondaryLocations })),
    missingProofs: complete ? [] : [stable ? 'complete current native worksite country scope' : 'matched opening and closing employer and native rosters'],
  }
  Object.defineProperty(jobs, 'sourceAudit', { value: audit })
  attachSourceObservationEvidence(jobs, { source: sourceName, recordKind: 'vacancy-rows', observedRecordCount: observed,
    observedVacancyCount: observed, sourceScopeComplete: false })
  await onAudit?.(structuredClone(audit))
  signal.throwIfAborted()
  return attachInventoryEvidence(jobs, { ...readInventoryEvidence(nativeJobs), status: complete ? 'complete-inventory' : 'coverage-gap',
    firstParty: true, listingComplete: complete, reportedTotal: stable ? observed : null,
    indiaFacetCount: complete ? jobs.length : null, pagesFetched, lifecycleCleanupAllowed: false,
    verifiedAt: new Date().toISOString(), reason: complete ? 'Current Supabase Careers and Ashby worksite inventories verified.'
      : stable ? 'supabase-source-scope-unresolved: current employer and Ashby rosters match; current native region and country scope remains incomplete'
        : 'supabase-source-scope-unresolved: opening and closing employer and native rosters differ' })
}
