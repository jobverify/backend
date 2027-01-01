import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { nativeFailureDiagnostics } from '../../scraper-support/shared/nativeFailureDiagnostics.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

import { EMTEC_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = EMTEC_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

const INDIA_BOARD_ORIGIN = 'https://indcareers-bridgenext.icims.com'
const CAREERS_TITLE = 'Careers - Engineering, Marketing, & Technology - Bridgenext'

export const hasOfficialCareersSignal = (html = '') => {
  const document = readNativeDocument(html)
  const title = [...new Set(activeHead(html).titles)]
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return title.length === 1 && title[0] === CAREERS_TITLE && canonicals.length === 1
    && canonicals[0].attrs.href === CAREERS_URL && !document.nodes(node => node.tag === 'base').length
}

function indiaBoardURL(html) {
  const document = readNativeDocument(html)
  const targets = [...new Set(document.nodes(node => node.tag === 'a' && !node.inert
    && /^India Openings$/i.test(document.text(node))).map(node => node.attrs.href))]
  if (targets.length !== 1 || !URL.canParse(targets[0])) return null
  const url = new URL(targets[0])
  const entries = [...url.searchParams]
  if (url.origin !== INDIA_BOARD_ORIGIN || url.pathname !== '/jobs/search' || url.username || url.password || url.hash
    || entries.length !== new Set(entries.map(([name]) => name)).size
    || !entries.every(([name, value]) => (name === 'hashed' && /^-?\d+$/.test(value)) || (name === 'ss' && value === '1'))) return null
  return url.href
}

export const hasExternalIcimsHandoff = (html = '') => Boolean(indiaBoardURL(html))

export const hasFirstPartyInventorySignal = (html = '') =>
  /Salesforce Technical Architect|MDM Profisee|itemtype=["']https:\/\/schema\.org\/JobPosting|Pune, India/i.test(String(html))

export const createEmtecScraper = () => ({
  async run({ fetchText, fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
    const publicResponses = []
    const read = async url => {
      signal?.throwIfAborted()
      if (fetchText) return fetchText(url, { signal })
      const page = await boundedDeclaredPublicGet(url, {
        signal, timeoutMs: 15000, overflowError: new Error('Bridgenext public careers page exceeded its read limit'),
        fetchImpl: async (target, options) => {
          const response = await fetchImpl(target, { ...options, credentials: 'omit', headers: { ...options.headers, Accept: 'text/html' } })
          await requireNativeHttpResponse(response, target, { context: 'Bridgenext public careers page', signal: options.signal, callerSignal: signal ?? null })
          return response
        },
      })
      if (!/^text\/html(?:;|$)/i.test(page.headers['content-type'] ?? '')) throw new Error('Bridgenext public careers response is not HTML')
      publicResponses.push({ url, status: page.status })
      return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(page.bodyBase64, 'base64'))
    }

    const html = await read(CAREERS_URL)
    const board = indiaBoardURL(html)
    if (!hasOfficialCareersSignal(html) || !board || hasFirstPartyInventorySignal(html)) {
      throw new Error('The verified Emtec/Bridgenext recruiting surface no longer matches its India handoff')
    }
    const firstParty = publicResponses.some(response => response.url === CAREERS_URL)
    const observedAt = typeof now === 'function' ? now() : now
    let boardFailure = null
    try {
      await read(board)
    } catch (error) {
      signal?.throwIfAborted()
      boardFailure = { ...nativeFailureDiagnostics(error), status: error.status ?? null, code: error.code ?? error.cause?.code ?? null }
    }
    signal?.throwIfAborted()
    const reason = boardFailure?.code === 'ENOTFOUND' ? 'The declared Bridgenext India iCIMS hostname did not resolve'
      : boardFailure ? 'The declared Bridgenext India board could not be read'
        : 'The declared Bridgenext India board has no verified inventory reader'
    const jobs = attachInventoryEvidence([], { status: 'coverage-gap', surface: board, firstParty, listingComplete: false,
      pagesFetched: publicResponses.length, reportedTotal: null, indiaFacetCount: null,
      verifiedAt: firstParty ? observedAt : null, lifecycleCleanupAllowed: false, reason })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { source: SOURCE, declaredIndiaBoard: board,
      publicResponses, boardFailure, sourceScopeComplete: false, lifecycleCleanupAllowed: false } })
    return jobs
  },
})

export const run = async (options = {}) => createEmtecScraper().run(options)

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
