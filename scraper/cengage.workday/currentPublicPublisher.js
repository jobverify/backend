import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const companyCareers = 'https://www.cengage.com/company/careers'
const indiaPublisher = 'https://www.cengage.co.in/'
const indiaCareers = 'https://www.cengage.co.in/careers'

function requirePublisher(condition, message) {
  if (!condition) throw Object.assign(Error(`Cengage public publisher: ${message}`), {
    softFailure: true, abortRetries: true, failureKind: 'source_changed',
    sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}

async function readPublicPublisher(url, { signal, fetchImpl, allowMigration = false }) {
  const original = await boundedDeclaredPublicGet(url, {
    signal, timeoutMs: 15000, overflowError: Error('Cengage corporate publisher exceeded the byte limit'),
    fetchImpl: async (requested, options) => {
      const response = await fetchImpl(requested, { ...options, credentials: 'omit', cache: 'no-store' })
      if (allowMigration && response.url === requested && response.status === 301 && !isHttpAccessChallenge(response)) {
        await disposeResponseBody(response, { signal: options.signal, bestEffort: true })
        return { url: response.url, status: response.status, headers: response.headers, body: null }
      }
      try {
        await requireNativeHttpResponse(response, requested, { context: 'Cengage public publisher', signal: options.signal, callerSignal: signal })
      } catch (error) {
        if (error.status === 202) error.abortRetries = true
        throw error
      }
      return response
    },
  })
  if (original.status === 301) return { url, status: 301, location: original.headers.location ?? null }
  requirePublisher(/^text\/html\b/i.test(original.headers['content-type'] ?? ''), 'expected HTML')
  const bytes = Buffer.from(original.bodyBase64, 'base64')
  return { url, status: 200, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), text: bytes.toString('utf8') }
}

function hasPublisherLink(document, base, target, label = /./) {
  return document.nodes((node) => node.tag === 'a' && node.attrs.href && label.test(document.text(node))).some((node) => {
    try { return new URL(node.attrs.href, base).href === target } catch { return false }
  })
}

function verifyBrand(text, candidate) {
  const title = activeHead(text).titles
  requirePublisher(title.length === 1 && title[0] === candidate, `expected ${candidate} identity`)
  return readNativeDocument(text)
}

export async function readMigratedCengagePublisher({ originalCareersUrl, boardUrl, signal, fetchImpl = fetch }) {
  const options = { signal, fetchImpl }
  const opening = await readPublicPublisher(originalCareersUrl, { ...options, allowMigration: true })
  if (opening.status === 200) return null
  requirePublisher(opening.location === companyCareers, 'corporate redirect destination changed')

  const current = await readPublicPublisher(companyCareers, options)
  const corporate = verifyBrand(current.text, 'Careers | Cengage')
  const canonical = corporate.nodes((node) => node.tag === 'link' && node.attrs.rel === 'canonical')
  requirePublisher(canonical.length === 1 && canonical[0].attrs.href === companyCareers
    && hasPublisherLink(corporate, companyCareers, indiaPublisher, /\bIndia$/i), 'current corporate Careers does not declare Cengage India')

  const local = await readPublicPublisher(indiaPublisher, options)
  const localDocument = verifyBrand(local.text, 'Cengage India')
  requirePublisher(hasPublisherLink(localDocument, indiaPublisher, indiaCareers, /^careers$/i), 'Cengage India Careers declaration changed')

  const careers = await readPublicPublisher(indiaCareers, options)
  const careersDocument = verifyBrand(careers.text, 'Cengage India')
  requirePublisher(!hasPublisherLink(corporate, companyCareers, boardUrl)
    && !hasPublisherLink(localDocument, indiaPublisher, boardUrl)
    && !hasPublisherLink(careersDocument, indiaCareers, boardUrl), 'the registered Workday board is publicly declared again')
  const sections = careersDocument.nodes((node) => node.tag === 'section'
    && careersDocument.hasClass(node, 'current_opening_careers_inner_page'))
  requirePublisher(sections.length === 1 && careersDocument.text(sections[0]) === 'Current Openings'
    && !careersDocument.nodes((node) => ['a', 'article', 'li', 'iframe'].includes(node.tag), sections[0]).length
    && !careersDocument.nodes((node) => node.tag === 'script' && node.attrs.type === 'application/ld+json'
      && /\bJobPosting\b/.test(node.raw ?? '')).length, 'current India openings structure changed')

  const jobs = []
  const responses = [opening, current, local, careers].map(({ text: _text, ...response }) => response)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: 'cengage', corporateCareers: companyCareers, indiaCareers, responses,
    legacyWorkdayBoard: boardUrl, currentWorkdayBoardDeclared: false,
    companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: indiaCareers, firstParty: true,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: responses.length,
    verifiedAt: new Date().toISOString(), reason: 'Current Cengage India Careers does not publish an active roster or declare the registered Workday board',
  })
}
