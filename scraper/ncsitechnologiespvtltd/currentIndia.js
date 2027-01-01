import { createHash } from 'node:crypto'
import { isDeepStrictEqual as equal } from 'node:util'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryDelegationEvidence } from '../../scraper-support/utils/inventoryDelegationEvidence.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence, readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { NCS_COLLECTION_TIMEOUT_MS, runNCSNative } from '../ncs.workday/nativeCurrent.js'

export const OFFICES = 'https://www.ncs.co/en-in/about-us/regional-offices/'
export const CAREERS = 'https://www.ncs.co/en-in/careers/'
export const PORTAL = 'https://careers.in.ncs-i.com/ncsi/jobslist'
export const SOURCE = 'ncsitechnologiespvtltd'
export const EMPLOYER = 'NCSI Technologies (India) Private Limited'
export const RELATIONSHIP_METHOD = 'official-india-office-and-recruiting-portal-delegation'
const canonicalSource = 'ncs'

const failure = message => Object.assign(new Error('NCSI Technologies India: ' + message), {
  softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
})
const need = (condition, message) => { if (!condition) throw failure(message) }

const canonical = (doc, url) =>
  equal(doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href), [url])

export function hasCurrentIndiaCareersHandoff(html) {
  const doc = readNativeDocument(html)
  return equal(activeHead(html).titles, ['NCS Careers and Jobs | Working at NCS | NCS India']) && canonical(doc, CAREERS) &&
    doc.nodes(node => node.tag === 'a' && node.attrs.href === PORTAL && doc.text(node) === 'View all jobs').length === 1
}

export function readIndiaOfficeRelationship(html) {
  const doc = readNativeDocument(html)
  const offices = doc.nodes(node => doc.hasClass(node, 'office') &&
    doc.nodes(child => child.tag === 'h3' && doc.text(child) === 'NCS India', node).length === 1)
  need(equal(activeHead(html).titles, ['NCS Regional Offices - Locations & Contact | NCS IN']) &&
    canonical(doc, OFFICES) && offices.length === 1, 'The official India office declaration changed.')
  const address = doc.text(offices[0])
  need(address.startsWith('NCS India ' + EMPLOYER + ',') && /\bPune[-\s]+\d{6}, India\b/.test(address),
    'The official Pune office no longer identifies the registered NCSI entity.')
  return address
}

export async function runCurrentIndiaDelegation(options = {}) {
  const deadline = AbortSignal.any([AbortSignal.timeout(NCS_COLLECTION_TIMEOUT_MS + 15_000), ...(options.signal ? [options.signal] : [])])
  const transport = options.fetchImpl ?? globalThis.fetch
  const receipts = []

  async function observeOffice() {
    const packet = await boundedDeclaredPublicGet(OFFICES, {
      signal: deadline, overflowError: failure('The India office response exceeded the public read limit.'),
      fetchImpl: async (url, request) => {
        const response = await transport(url, { ...request, cache: 'no-store', credentials: 'omit', headers: {
          ...request.headers, Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 (compatible; Jobverify careers inventory check)',
        } })
        await requireNativeHttpResponse(response, url, {
          context: 'NCSI India office', signal: request.signal, callerSignal: options.signal ?? null,
        })
        return response
      },
    })
    need(/^text\/html(?:;|$)/i.test(packet.headers['content-type'] ?? ''), 'The India office returned an unexpected response type.')
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    const address = readIndiaOfficeRelationship(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    receipts.push({ url: OFFICES, finalUrl: packet.url, status: packet.status, sha256: createHash('sha256').update(bytes).digest('hex') })
    return { address, observedAt: new Date().toISOString() }
  }

  const opening = await observeOffice()
  const jobs = await runNCSNative({ ...options, signal: deadline })
  const childInventory = readInventoryEvidence(jobs)
  const childObservations = readSourceObservationEvidence(jobs, canonicalSource)
  const childAudit = jobs.nativeCollectionEvidence
  const closedBoard = childAudit?.wholeObservedNativeBoardClosingReconciled === true
  const interruptedBoard = childInventory?.status === 'coverage-gap' && childInventory.listingComplete === false &&
    childAudit?.interruption?.kind === 'blocked_or_access_denied' && jobs.length > 0 &&
    jobs.every(job => job.nativeNCSEvidence?.fullRoleAndCustomCriteriaClosingReconciled === true &&
      job.sourceListingComplete === false && job.lifecycleCleanupAllowed === false)
  need(childInventory?.firstParty && childObservations && (closedBoard || interruptedBoard) &&
    childAudit.routeEvidence?.corporateIndia === CAREERS && childAudit.routeEvidence?.declaredPortal === PORTAL &&
    childAudit.routeEvidence?.tenant === 15955 &&
    jobs.every(job => job.source === canonicalSource && job.company === 'NCS' && job.country === 'India'),
  'The delegated inventory lacks the current NCS India publisher and posting identity.')

  const handoffs = childAudit.originalResponses.filter(receipt => receipt.requestedURL === CAREERS || receipt.requestedURL === PORTAL)
  const hasHandoffs = url => {
    const count = handoffs.filter(receipt => receipt.requestedURL === url).length
    return closedBoard ? count === 2 : count === 1 || count === 2
  }
  need(hasHandoffs(CAREERS) && hasHandoffs(PORTAL) &&
    handoffs.every(row => row.status === 200 && row.finalURL === row.requestedURL &&
      (row.requestedURL === PORTAL || hasCurrentIndiaCareersHandoff(Buffer.from(row.bodyBase64, 'base64').toString('utf8')))),
    'The delegated India handoff is incomplete.')
  const closing = await observeOffice()
  need(opening.address === closing.address, 'The official India office declaration changed during collection.')
  const proof = {
    source: SOURCE, sources: [canonicalSource], preservesChildSourceAndCompany: true, verifiedAt: opening.observedAt,
    evidence: { method: RELATIONSHIP_METHOD, url: OFFICES, responses: [
      ...receipts, ...handoffs.map(row => ({
        url: row.requestedURL, finalUrl: row.finalURL, status: row.status, sha256: row.bodySHA256,
      })),
    ] },
  }
  attachInventoryDelegationEvidence(jobs, proof)
  attachSourceObservationEvidence(jobs, { ...childObservations, source: SOURCE })
  const audit = { ...childAudit, source: SOURCE, canonicalSource, registeredIndiaEntity: EMPLOYER,
    relationshipResponses: receipts, preservesChildSourceAndCompany: true, lifecycleCleanupAllowed: false }
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
  attachInventoryEvidence(jobs, {
    ...childInventory, surface: CAREERS, pagesFetched: childInventory.pagesFetched + receipts.length,
    reason: interruptedBoard ? 'The NCSI India office and recruiting handoff support the verified role pairs retained after the public ATS denied a later read.'
      : childInventory.listingComplete ? 'The official NCSI India office and recruiting handoff confirm the verified roster on the shared NCS India board.'
        : 'The official NCSI India office confirms the shared NCS India recruiting channel. Role and employer scope follow the delegated public inventory.',
    lifecycleCleanupAllowed: false,
  })
  if (options.onAudit) await options.onAudit(structuredClone(audit))
  if (options.onRecords) await options.onRecords(structuredClone(audit.observations))
  deadline.throwIfAborted()
  return jobs
}
