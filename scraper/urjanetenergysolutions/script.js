import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryDelegationEvidence } from '../../scraper-support/utils/inventoryDelegationEvidence.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { LISTING_URL, run as runArcadiaInventory } from '../arcadia/script.js'
import { URJANET_ENERGY_SOLUTIONS_CATALOG as PROVIDER_METADATA } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
const canonicalSource = PROVIDER_METADATA.canonicalSource
const relationship = PROVIDER_METADATA.inventoryDelegation.evidence
const careersPaths = [new URL(CAREERS_URL).pathname, CAREERS_URL]

function requireRelationship(condition, message) {
  if (!condition) throw Object.assign(new Error('Urjanet Energy Solutions: ' + message), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
}

async function observeRelationship(fetchImpl, signal) {
  const packet = await boundedDeclaredPublicGet(relationship.url, {
    signal,
    overflowError: new Error('Arcadia company history exceeded the public read limit'),
    fetchImpl: async (url, request) => {
      const response = await fetchImpl(url, { ...request, credentials: 'omit', cache: 'no-store' })
      await requireNativeHttpResponse(response, url, {
        context: 'Arcadia company history', signal: request.signal, callerSignal: signal,
      })
      return response
    },
  })
  requireRelationship(/^text\/html(?:;|$)/i.test(packet.headers['content-type'] ?? ''), 'Arcadia company history returned an unexpected response type')
  const body = Buffer.from(packet.bodyBase64, 'base64')
  const html = new TextDecoder('utf-8', { fatal: true }).decode(body)
  const doc = readNativeDocument(html)
  const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const titles = activeHead(html).titles
  requireRelationship(titles.length === 1 && titles[0] === 'Company History & Acquisitions | Arcadia'
    && canonicals.length === 1 && canonicals[0].attrs.href === relationship.url, 'Arcadia company history identity changed')

  const statements = doc.nodes(node => node.tag === 'p' || node.tag === 'td').map(node => doc.text(node))
  const careersLink = doc.nodes(node => node.tag === 'a' && careersPaths.includes(node.attrs.href) && doc.text(node) === 'Careers')
  requireRelationship(statements.some(text => /\bUrjanet is fully integrated into Arcadia\b/i.test(text))
    && statements.some(text => /\bUrjanet is not a separate company or competitor\b/i.test(text))
    && careersLink.length > 0, 'the current company history no longer confirms integration and links to Arcadia Careers')

  return { url: relationship.url, finalUrl: packet.url, status: packet.status, sha256: createHash('sha256').update(body).digest('hex') }
}

export const createUrjanetEnergySolutionsScraper = ({ runArcadia = runArcadiaInventory } = {}) => ({
  async run(options = {}) {
    const fetchImpl = options.fetchImpl ?? globalThis.fetch
    const opening = await observeRelationship(fetchImpl, options.signal)
    const verifiedAt = new Date().toISOString()
    const jobs = await runArcadia(options)
    const inventory = readInventoryEvidence(jobs)
    requireRelationship(inventory?.firstParty && inventory.surface === LISTING_URL
      && jobs.every(job => job.source === canonicalSource && job.company === PROVIDER_METADATA.officialBrandName && job.country === 'India'),
    'the delegated inventory lacks verified Arcadia posting identities')
    const closing = await observeRelationship(fetchImpl, options.signal)

    attachInventoryDelegationEvidence(jobs, {
      source: SOURCE, sources: [canonicalSource], preservesChildSourceAndCompany: true,
      verifiedAt, evidence: { ...relationship, responses: [opening, closing] },
    })
    const audit = Object.getOwnPropertyDescriptor(jobs, 'nativeCollectionEvidence')
    if (audit?.configurable && audit.value?.source === canonicalSource) {
      Object.defineProperty(jobs, 'nativeCollectionEvidence', {
        configurable: true,
        value: { ...audit.value, source: SOURCE, delegatedSource: canonicalSource, lifecycleCleanupAllowed: false },
      })
    }
    return attachInventoryEvidence(jobs, { ...inventory, lifecycleCleanupAllowed: false })
  },
})

export const run = async (options = {}) => createUrjanetEnergySolutionsScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
