import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'

import PROVIDER_METADATA, { BIFROST_COMPANY_URL, BIFROST_DECLARED_BOARD } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = BIFROST_COMPANY_URL
export const DISPOSITION = PROVIDER_METADATA.backfillMode
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary

const accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const holdFields = { abortRetries: true, softFailure: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false }
const hold = message => Object.assign(Error(`Bifrost AI ${message}`), holdFields, { failureKind: 'surface_drift_or_fail_closed' })

function accessFailure(response, url, accessChallenge) {
  return Object.assign(buildHttpError(response, url), holdFields, {
    accessChallenge, upstreamOutage: true, failureKind: 'blocked_or_access_denied',
  })
}

async function readPage(url, { fetchImpl, signal, readCompanyBody }) {
  const page = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: hold('publisher exceeded the public response limit'),
    fetchImpl: async (target, options) => {
      const response = await fetchImpl(target, { ...options, credentials: 'omit' })
      const challenge = isHttpAccessChallenge(response)
      if (!challenge && readCompanyBody && response.status === 200 && response.url === url) return response
      void disposeResponseBody(response, { bestEffort: true }).catch(() => {})
      if (challenge || accessStatuses.has(response.status)) throw accessFailure(response, url, challenge)
      return { status: response.status, url: response.url, headers: response.headers, body: null }
    },
  })
  if (page.url !== url) throw hold('publisher returned a different final URL')
  const response = { ...page, headers: new Headers(page.headers) }
  if (readCompanyBody && page.status === 200) {
    const html = Buffer.from(page.bodyBase64, 'base64').toString('utf8')
    const { titles } = activeHead(html)
    if (titles.some(title => /just a moment|request blocked|access denied|attention required/i.test(title))
      || /\b(?:_cf_chl_opt|challenge-running|challenge-form)\b/i.test(html.slice(0, 18000))) {
      throw accessFailure(response, url, true)
    }
    if (!/^text\/html(?:;|$)/i.test(page.headers['content-type'] ?? '')) throw hold('company publisher no longer returns HTML')
    return { status: page.status, html }
  }
  if (!readCompanyBody && (page.status === 404 || page.status === 200)) return { status: page.status }
  throw Object.assign(buildHttpError(response, url), holdFields)
}

function verifyCareersDeclaration(html) {
  const { titles, metas } = activeHead(html)
  const document = readNativeDocument(html)
  const visible = readVisibleNativeDocument(html, { strict: true })
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const siteNames = metas.filter(meta => meta.property === 'og:site_name').map(meta => meta.content)
  if (titles.length !== 1 || titles[0] !== 'Company · Bifrost' || canonical.length !== 1 || canonical[0] !== CAREERS_URL
    || siteNames.length !== 1 || siteNames[0] !== 'Bifrost' || visible.nodes(node => node.tag === 'main').length !== 1) {
    throw hold('current company publisher identity changed')
  }
  const declarations = new Set(visible.nodes(node => node.tag === 'a' && node.attrs.href
    && /^(?:Careers|Jobs|Open roles|View openings)$/i.test(visible.text(node))).map(node => node.attrs.href))
  if (declarations.size !== 1 || !declarations.has(BIFROST_DECLARED_BOARD)) {
    throw hold('current publisher careers declaration changed')
  }
}

export async function run({ fetchImpl = globalThis.fetch, signal, now = () => new Date() } = {}) {
  const { html } = await readPage(CAREERS_URL, { fetchImpl, signal, readCompanyBody: true })
  verifyCareersDeclaration(html)
  const board = await readPage(BIFROST_DECLARED_BOARD, { fetchImpl, signal, readCompanyBody: false })
  if (board.status !== 404) throw hold('declared Ashby board changed and requires a current inventory review')

  const jobs = attachInventoryEvidence([], {
    status: 'coverage-gap', surface: CAREERS_URL, firstParty: true, listingComplete: false,
    pagesFetched: 2, reportedTotal: null, indiaFacetCount: null, verifiedAt: now(), lifecycleCleanupAllowed: false,
    reason: 'bifrost-current-employer-declared-ashby-board-http-404;vacancy-and-company-inventory-unverified',
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source: SOURCE, declaredBoardUrl: BIFROST_DECLARED_BOARD, declaredBoardStatus: board.status,
    sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
  } })
  return jobs
}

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
