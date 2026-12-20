import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { readEightfoldDataCarrier } from '../../scraper-support/utils/recruitmentEightfoldData.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { createCurrentReader, need } from './currentRead20261220.js'

const SOURCE = 'firmenich', CAREERS = 'https://careers.dsm-firmenich.com/en/careers.html', BOARD = 'https://jobs.dsm-firmenich.com/careers'
const one = (nodes, label) => { need(nodes.length === 1, 'missing/ambiguous current ' + label); return nodes[0] }
function identity(html, kind) {
  const raw = readNativeDocument(html), title = one(raw.nodes(n => n.tag === 'title'), kind + ' title').raw
  if (/^(?:Checking your browser before redirecting\.?|Just a moment\.{0,3}|Verify you are human)$/i.test(title.trim())) {
    throw Object.assign(new Error('Firmenich public page access challenge (HTTP 200): ' + title), { status: 200, httpStatus: 200, accessChallenge: true, abortRetries: true, softFailure: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied' })
  }
  const canonical = one(raw.nodes(n => n.tag === 'link' && n.attrs.rel === 'canonical'), kind + ' canonical').attrs.href
  need(!raw.nodes(n => n.tag === 'base').length, 'current ' + kind + ' base authority changed')
  need(title === (kind === 'careers' ? 'Careers' : 'Careers at dsm-firmenich') && canonical === (kind === 'careers' ? CAREERS : BOARD), 'current ' + kind + ' identity/canonical changed')
  return { raw, title, canonical }
}
function careersModel(html) {
  const { raw, title, canonical } = identity(html, 'careers'), visible = readVisibleNativeDocument(html, { strict: true })
  const headings = visible.nodes(n => /^h[1-6]$/.test(n.tag)).map(n => ({ tag: n.tag, text: visible.text(n) }))
  need(headings.some(h => h.text === 'Why dsm-firmenich?') && headings.some(h => h.text === 'Discover roles at dsm-firmenich per function'), 'current group employer identity changed')
  const links = visible.nodes(n => n.tag === 'a' && n.attrs.href)
  const handoffLinks = links.filter(n => n.attrs.href === BOARD && /roles|vacancies/i.test(visible.text(n))).map(n => ({ url: n.attrs.href, text: visible.text(n) }))
  need(handoffLinks.length > 0, 'current literal group recruitment handoff missing')
  const recruitingLinks = links.filter(n => /careers?|\bjobs?\b|recruit|vacanc|opening|hiring|roles/i.test(n.attrs.href + ' ' + visible.text(n)))
    .map(n => ({ url: new URL(n.attrs.href, CAREERS).href, text: visible.text(n), legacyEmployerInventoryQualified: false }))
  return { title, canonical, groupName: 'dsm-firmenich', boardURL: BOARD, handoffLinks, headings, recruitingLinks,
    nativeSchemas: raw.nodes(n => n.tag === 'script' && /ld\+json/i.test(n.attrs.type ?? '')).map(n => n.raw),
    embeds: visible.nodes(n => ['iframe', 'object', 'embed'].includes(n.tag)).map(n => ({ tag: n.tag, attrs: { ...n.attrs } })) }
}
function boardModel(html) {
  const { raw, title, canonical } = identity(html, 'board')
  const pcsx = readEightfoldDataCarrier(html, { id: 'pcsx-data', mountId: 'pcsx' }), branding = readEightfoldDataCarrier(html, { id: 'branding-data' })
  need(pcsx.value.domain === 'dsm.com' && branding.value.domain === 'dsm.com', 'current group native tenant identity changed')
  return { title, canonical, groupName: 'dsm-firmenich', domain: 'dsm.com', pcsx, branding,
    nativeSchemas: raw.nodes(n => n.tag === 'script' && /ld\+json/i.test(n.attrs.type ?? '')).map(n => n.raw),
    declaredScripts: raw.nodes(n => n.tag === 'script' && n.attrs.src).map(n => ({ ...n.attrs })) }
}

export async function runCurrentHandoff(options, entry) {
  const io = createCurrentReader(options, [[CAREERS, 'html'], [BOARD, 'html']], { entry, maxReads: 4 })
  const audit = { source: SOURCE, configuredSurface: CAREERS, originalDocuments: [], groupName: null, groupTenant: null,
    recordKind: 'hiring-signals', observedRecordCount: 0, observedVacancyCount: 0, qualifiedIndiaJobs: 0,
    groupIdentityQualified: false, legacyEmployerInventoryQualified: false, sourceListingComplete: false, sourceScopeComplete: false,
    companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false, programmesExecuted: false, formsSubmitted: false, closingIdentityMatched: false,
    qualificationHold: 'The configured careers page declares the dsm-firmenich group recruitment board. The source catalog explicitly distinguishes legacy Firmenich from the combined group and prohibits aliasing, legal-employer equivalence or inventory merging. These native handoff documents do not establish a legacy Firmenich vacancy inventory or India/company totals. All original group declarations are retained; no vacancy-zero or lifecycle cleanup authorization follows.' }
  let ready = false
  try {
    for (const phase of ['opening', 'closing']) {
      const careers = await io.read(CAREERS), careersRecord = { url: CAREERS, phase, kind: 'careers', originalHTML: careers.text, bodySHA256: careers.sha256, status: careers.status }
      audit.originalDocuments.push(careersRecord); careersRecord.model = careersModel(careers.text); io.check()
      const board = await io.read(careersRecord.model.boardURL), boardRecord = { url: BOARD, phase, kind: 'board', originalHTML: board.text, bodySHA256: board.sha256, status: board.status }
      audit.originalDocuments.push(boardRecord); boardRecord.model = boardModel(board.text); io.check()
      Object.assign(audit, { groupName: 'dsm-firmenich', groupTenant: 'dsm.com', observedRecordCount: 1 })
    }
    Object.assign(audit, { groupIdentityQualified: true, closingIdentityMatched: true, transport: io.stats() })
    const jobs = []
    attachSourceObservationEvidence(jobs, audit)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: CAREERS, firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: io.stats().requests, reportedTotal: null, indiaFacetCount: null, verifiedAt: null, reason: audit.qualificationHold })
    io.check(); ready = true; return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.assign(error, { softFailure: error.softFailure ?? true, abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false })
      Object.defineProperty(error, 'nativeCollectionEvidence', { value: { ...audit, transport: io.stats() }, configurable: true })
    }
    throw error
  } finally { io.close({ checkCompletion: ready }) }
}
