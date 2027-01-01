import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createCurrentDeclaredNativeRead, nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { collectTrentDivision } from '../trent.workday/currentBoard.js'

export const TRENT_CORPORATE_HOME = 'https://trentlimited.com/'
export const TRENT_CORPORATE_CAREERS = 'https://trentlimited.com/pages/careers'
export const TRENT_SHARED_BOARD = 'https://careers.trentlimited.com/'
const WESTSIDE_TITLE = 'Westside - A Tata Enterprise | Best Online Shopping Site in India'
const ACCESS = new Set([401, 402, 403, 406, 407, 429, 451, 999])

function inspectCorporate(html, url, title, canonical) {
  const headings = activeHead(html).titles
  const document = readNativeDocument(html)
  const declarations = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const titleMatches = typeof title === 'string' ? headings[0] === title : title.test(headings[0] ?? '')
  nativeContract(headings.length === 1 && titleMatches && declarations.length === 1
    && URL.canParse(declarations[0].attrs.href, url) && new URL(declarations[0].attrs.href, url).href === canonical,
  'the exact corporate publisher identity changed')
  const links = document.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, url))
    .map(node => ({ label: document.text(node), url: new URL(node.attrs.href, url).href }))
  const structuredJobPostings = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json'
    && /\bJobPosting\b/.test(node.raw ?? '')).length
  return { links, structuredJobPostings }
}

function declaredLink(page, label, url) {
  const declared = page.links.filter(link => label.test(link.label))
  return declared.length > 0 && declared.every(link => link.url === url)
}

export async function runCurrentCorporateCareers({ source, retail }, { fetchImpl, fetchText, signal, now = () => new Date(), onAudit, maxJobs } = {}) {
  signal?.throwIfAborted()
  nativeContract(maxJobs === undefined || Number.isSafeInteger(maxJobs) && maxJobs >= 0, 'invalid Trent job limit')
  const responses = [], observations = []
  let firstParty = false
  const audit = { source, responses, observations, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false }
  const inventory = (reason, scopedCount = null) => normalizeInventoryEvidence({
    status: scopedCount === null ? 'coverage-gap' : 'complete-inventory', surface: retail ?? TRENT_CORPORATE_CAREERS, firstParty,
    listingComplete: scopedCount !== null, lifecycleCleanupAllowed: false, pagesFetched: responses.filter(receipt => receipt.sha256).length,
    reportedTotal: scopedCount, indiaFacetCount: scopedCount, verifiedAt: typeof now === 'function' ? now() : now, reason })
  const gap = (message, fields = {}) => Object.assign(new Error(`${retail ? 'Westside' : 'Trent'} corporate careers: ${message}`), { softFailure: true,
    abortRetries: true, failureKind: 'coverage_gap', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    inventoryEvidence: inventory(message), sourceAudit: audit, ...fields })
  if (fetchText && !fetchImpl) throw gap('decoded-only transport cannot qualify the current publisher')

  const allowed = new Set([retail ?? TRENT_CORPORATE_HOME])
  const nativeFetch = fetchImpl ?? globalThis.fetch
  const reader = createCurrentDeclaredNativeRead(source, url => allowed.has(url), { signal, sourceTimeoutMs: 115000, maxRequests: 200,
    fetchImpl: async (url, init) => {
      const receipt = { url, method: 'GET' }
      responses.push(receipt)
      const response = await nativeFetch(url, { ...init, credentials: 'omit', headers: { ...init.headers, Accept: 'text/html,application/xhtml+xml' } })
      const location = response.headers.get('location')
      const account = location && URL.canParse(location, url)
        && /\b(?:login|sign[ -]?in|saml|authwall|checkpoint)\b/i.test(new URL(location, url).pathname)
      const challenge = isHttpAccessChallenge(response) || Boolean(account)
      const type = response.headers.get('content-type')
      Object.assign(receipt, { status: response.status, finalUrl: response.url, type, redirectDeclared: Boolean(location), terminal: false })
      if (!challenge && response.status === 200 && response.url === url && /^text\/html\b/i.test(type ?? '')) return response
      void disposeResponseBody(response, { bestEffort: true }).catch(() => {})
      if (challenge || ACCESS.has(response.status)) {
        const cause = buildHttpError(response, url)
        Object.assign(receipt, { terminal: true, accessChallenge: challenge, retryAfter: response.headers.get('retry-after') })
        throw gap(`HTTP ${response.status} held the exact corporate read`, { cause, status: response.status, httpStatus: response.status,
          requestUrl: url, retryDelayMs: cause.retryDelayMs, accessChallenge: challenge, upstreamOutage: true, failureKind: 'blocked_or_access_denied' })
      }
      throw gap(`HTTP ${response.status} or declared corporate response identity changed`, { status: response.status, httpStatus: response.status, requestUrl: url })
    },
  })

  async function read(url) {
    const bodyChallenge = () => {
      const receipt = responses.at(-1)
      Object.assign(receipt, { terminal: true, accessChallenge: true })
      return gap('the exact corporate response was an access challenge', { status: receipt.status, httpStatus: receipt.status,
        requestUrl: url, accessChallenge: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied' })
    }
    let page
    try { page = await reader.read(url) } catch (error) {
      if (error.message !== `${source}: public access challenge`) throw error
      throw bodyChallenge()
    }
    if (activeHead(page.originalText).titles.some(title => /^(?:sign in|log in|request blocked)\b/i.test(title))) throw bodyChallenge()
    Object.assign(responses.at(-1), { bytes: page.bytes, sha256: page.bodySHA256 })
    return page.originalText
  }

  try {
    let retailJobPostingBlocks = 0
    if (retail) {
      const home = inspectCorporate(await read(retail), retail, WESTSIDE_TITLE, 'https://westside.com/')
      nativeContract(declaredLink(home, /^Corporate$/, TRENT_CORPORATE_HOME), 'the active Westside corporate delegation changed')
      observations.push({ kind: 'brand-to-corporate-delegation', url: retail, organizationUrl: TRENT_CORPORATE_HOME })
      retailJobPostingBlocks = home.structuredJobPostings
      firstParty = true
      allowed.add(TRENT_CORPORATE_HOME)
    }
    const parent = inspectCorporate(await read(TRENT_CORPORATE_HOME), TRENT_CORPORATE_HOME, 'Trent Limited', TRENT_CORPORATE_HOME)
    nativeContract(declaredLink(parent, /^Careers$/, TRENT_CORPORATE_CAREERS), 'the active Trent corporate Careers link changed')
    firstParty = true
    allowed.add(TRENT_CORPORATE_CAREERS)
    const careers = inspectCorporate(await read(TRENT_CORPORATE_CAREERS), TRENT_CORPORATE_CAREERS, /^Careers\s+[-–—]\s+Trent Limited$/, TRENT_CORPORATE_CAREERS)
    nativeContract(declaredLink(careers, /^To explore opportunities at Trent, please click here$/, TRENT_SHARED_BOARD),
      'the Trent shared board declaration changed')
    observations.push({ kind: 'shared-parent-recruiting-declaration', url: TRENT_CORPORATE_CAREERS, declaredBoard: TRENT_SHARED_BOARD, advertisedEmployer: 'Trent' })
    audit.corporateJobPostingBlocks = retailJobPostingBlocks + parent.structuredJobPostings + careers.structuredJobPostings
    const observedAt = new Date(typeof now === 'function' ? now() : now).toISOString()
    const board = await collectTrentDivision(TRENT_SHARED_BOARD, url => {
      allowed.add(url)
      return read(url)
    }, source, observedAt, { signal: reader.signal })
    const configuredDivisionMatches = retail
      ? source === 'westside' && board.division === 'Westside'
      : source === 'trent' && board.division === 'Common'
    const configuredIndiaRosterComplete = configuredDivisionMatches && board.divisionTotal > 0
      && board.jobs.length === board.divisionTotal && board.vacancyObservations.length === board.divisionTotal
      && board.vacancyObservations.every(role => role.country === 'India' && role.applyUrl)
    audit.nativeBoard = { reportedRows: board.boardTotal, division: board.division, divisionRows: board.divisionTotal,
      eligibleRoleDetails: board.completeJobCount, verifiedPartialVacancies: board.partialJobCount,
      configuredIndiaRosterComplete, heldRows: board.heldRows }
    audit.vacancyObservations = board.vacancyObservations
    const missingDescriptions = board.jobs.filter(job => !job.sourceDescription).length
    const countryOnlyWorksites = board.jobs.filter(job => job.sourceDetailFailureKind === 'unresolved-worksite').length
    const reason = `The paired Trent board pages reconcile the public ${board.division} division roster.`
      + (missingDescriptions ? ` Role-specific descriptions are unavailable for ${missingDescriptions} retained vacancies.` : '')
      + (countryOnlyWorksites ? ` Verified location is limited to India for ${countryOnlyWorksites} of the retained vacancies.` : '')
    const jobs = board.jobs.slice(0, maxJobs ?? board.jobs.length)
    const listingComplete = configuredIndiaRosterComplete && jobs.length === board.divisionTotal
    for (const job of jobs) job.sourceListingComplete = listingComplete
    attachInventoryEvidence(jobs, inventory(reason, listingComplete ? jobs.length : null))
    attachSourceObservationEvidence(jobs, { source, recordKind: 'mixed', observedRecordCount: observations.length + board.divisionTotal,
      observedVacancyCount: board.vacancyObservations.length,
      sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    Object.defineProperty(jobs, 'sourceAudit', { value: audit })
    if (typeof onAudit === 'function') await onAudit(audit)
    return jobs
  } catch (error) {
    signal?.throwIfAborted()
    if (error?.inventoryEvidence) throw error
    throw gap(error.message, { cause: error })
  }
}
