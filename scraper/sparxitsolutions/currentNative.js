import { createHash } from 'node:crypto'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { qualifiedFirstPartyHTML, retained, authoredNativeLines, clean } from '../../scraper-support/native-sources/firstPartyNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { SPARX_IT_SOLUTIONS_CATALOG } from './catalog.js'

const SOURCE = SPARX_IT_SOLUTIONS_CATALOG.source
const ROOT = SPARX_IT_SOLUTIONS_CATALOG.companyCareerPage
const HISTORICAL_ROOT = SPARX_IT_SOLUTIONS_CATALOG.historicalCareersUrl
const APPLY = 'mailto:talent@sparxitsolutions.com'
const CLIENT = 'https://www.sparxitsolutions.com/assets-style/js/custom.js'
const HISTORICAL_PROGRAMS = [
  ['https://www.sparxitsolutions.com/assets-style/js/jquery-3.5.1.min.js', '6150a35c0f486c46cadf0e230e2aa159c7c23ecfbb5611b64ee3f25fcbff341f'],
  [CLIENT, '30038101db2d121023cd1e377edd78a22030c8325fe220b403b073e6c69e43e0'],
]
// The canonical page loads these first-party scripts in this order. The
// shared script binds each accordion header to its adjacent criteria panel.
const CURRENT_PROGRAMS = [
  ['https://www.sparxitsolutions.com/_legacy/js/_vendor.js?v=10', 'bf14101743092bb0ed609340a9940d42151bfbcca6d2a520d1a341ce5793b9bc'],
  ['https://www.sparxitsolutions.com/_legacy/shared/jquery.mCustomScrollbar-f8daf73357.js', '9be866938d89b87bc9daccd1d818b11544935c984edabdfbf93c116ccdd04d02'],
  ['https://www.sparxitsolutions.com/_legacy/shared/site-script-bcef98658b.js', '471f19b12c22217b5499c939315774bb1dc68bec3d3efd196ca92eb41b9e7ff8'],
  ['https://www.sparxitsolutions.com/_legacy/js/career.shtml.js?v=10', 'b4b13fe4f426e48b936844c22706f4091bf4fcc1f55f6e44a0d937d4c5b07e91'],
  ['https://www.sparxitsolutions.com/custom/site.js', '4843893f49b437911b0ce2ef0ac48f3f2dbf64f7e79754038685fa62e3e89625'],
]
const CURRENT_STYLE = ['https://www.sparxitsolutions.com/_legacy/css/c09dd3295e10.css', '838d3ac2aa3301a404a2814869bbe76debd7a888a27c32d6cca0560710060d62']
const CURRENT_SCRIPT_DECLARATIONS = [
  'f7e6b187076454fba934b7c83ca6bc6c670a126d8938be5ef1105fcd64823e59',
  '6454a2f9a4ec4c0f9f481de7749f37cd12ef33bc3b4fa0b180813edb74221562',
  '9d34c52b0fe8e99d43e0f38ac3893f3c3ede1e66619e61eb1943d5dc7109904e',
  'https://static.cloudflareinsights.com/beacon.min.js/vce701823e78c4301a35b7e07294d87301792088814092',
]
const MIME_TYPES = {
  html: /^text\/html(?:;|$)/i,
  js: /^(?:text|application)\/(?:java|ecma)script(?:;|$)/i,
  css: /^text\/css(?:;|$)/i,
}
// Exact whole native labels only. The official Noida authority's NIC GIS
// independently identifies this municipality as Uttar Pradesh, India. This
// finite qualification never borrows a company office/footer as a role scope.
const NOIDA_LABELS = new Set(['Noida (Sector 63)', 'Noida (Onsite, 5 days a week)', 'Noida, Sector 63 (Onsite, 5 days a week)'])
const GEOGRAPHY = { authority: 'New Okhla Industrial Development Authority / National Informatics Centre',
  url: 'https://onemapup.nic.in/noida/', country: 'India', state: 'Uttar Pradesh', city: 'Noida',
  checkedAt: '2026-11-19T03:09:14.670Z', sha256: 'b10e41b70df43cd9a4779ea1c4d4fb8d54a0b568418178cdfd1a63274ad1cc80' }
const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'
const failure = message => firstPartyFailure(SOURCE, message, { failureKind: 'coverage_gap', nativeAuthorityFailure: true })
const need = (ok, message) => { if (!ok) throw failure(message) }
const sha = value => createHash('sha256').update(value).digest('hex')
const cls = (node, value) => (node.attrs.class || '').split(/\s+/).includes(value)
const children = node => node.children.filter(child => typeof child !== 'string')
const label = node => clean(authoredNativeLines(node).join(' '))
const unsafe = node => Object.hasOwn(node.attrs, 'hidden') || Object.hasOwn(node.attrs, 'inert') || Object.hasOwn(node.attrs, 'disabled')
  || ['true', '1'].includes(String(node.attrs['aria-disabled'] || '').trim().toLowerCase())
  || String(node.attrs['aria-hidden'] || '').trim().toLowerCase() === 'true'
const unreviewedHidden = node => unsafe(node)
  || /(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse)|content-visibility\s*:\s*hidden)/i.test((node.attrs.style || '').replace(/\/\*[\s\S]*?\*\//g, ''))
  || children(node).some(unreviewedHidden)
const allNodes = node => [node, ...children(node).flatMap(allNodes)]

export const hasCurrentSparxClient = html => String(html).includes(CLIENT)

function verifyPrograms(page, historical) {
  const executable = page.raw.nodes(node => node.tag === 'script' && !Object.hasOwn(node.attrs, 'nomodule')
    && /^(?:|module|(?:text|application)\/(?:java|ecma)script)$/i.test(node.attrs.type || ''))
  if (!historical) {
    const declared = executable.map(node => node.attrs.src || sha(node.raw ?? ''))
    need(declared.length === CURRENT_SCRIPT_DECLARATIONS.length
      && declared.every((signature, index) => signature === CURRENT_SCRIPT_DECLARATIONS[index]),
    'Canonical careers renderer declaration changed')
    const style = page.raw.nodes(node => node.tag === 'link' && node.attrs.rel === 'stylesheet')
    need(style.length === 1 && style[0].attrs.href === new URL(CURRENT_STYLE[0]).pathname
      && !style[0].attrs.media, 'Canonical careers stylesheet declaration changed')
    return
  }
  const indices = HISTORICAL_PROGRAMS.map(([url]) => {
    const matches = executable.filter(node => node.attrs.src === url)
    need(matches.length === 1, 'Current native renderer program declaration changed')
    return executable.indexOf(matches[0])
  })
  need(indices[0] < indices[1], 'Native renderer dependency order changed')
}

function inspect(html, root, historical) {
  const page = qualifiedFirstPartyHTML(html, root, failure)
  need(page.title === 'Job Openings with Sparx IT Solutions', 'Native publisher employer changed')
  verifyPrograms(page, historical)
  const wrappers = page.raw.nodes(node => cls(node, 'accordion-wrapper'))
  need(wrappers.length === 1, 'Missing or ambiguous native accordion owner')
  const blocks = children(wrappers[0]).filter(node => cls(node, 'accordion'))
  need(blocks.length > 0 && blocks.length <= 100, 'No qualified positive native listing; empty scope unverified')
  const ids = new Set()
  const records = blocks.map(block => {
    const direct = children(block), header = direct[0], panel = direct[1]
    need(header?.tag === 'div' && cls(header, 'acc-question') && !header.inert && !unsafe(header)
      && panel?.tag === 'div' && cls(panel, 'accordion-content') && !unsafe(block), 'Native role header/detail adjacency changed')
    const titles = page.raw.nodes(node => cls(node, 'que'), header)
    need(titles.length === 1 && /^Profile:\s*\S/.test(label(titles[0])), 'Native role identity missing')
    const title = label(titles[0]).replace(/^Profile:\s*/, ''), id = title.toLowerCase().replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    need(id && !ids.has(id), 'Duplicate native role identity')
    ids.add(id)
    const field = name => { const values = page.raw.nodes(node => cls(node, name), header)
      return values.length === 1 ? label(values[0]) : null }
    return { id, title, originalHeader: structuredClone(header), originalCriteria: structuredClone(panel),
      originalBlock: structuredClone(block), location: field('job-loaction')?.replace(/^Location:\s*/, '') ?? null,
      positions: field('post-pos'), experience: field('post-exp'), education: field('certification') }
  })
  return { html, records }
}

function qualify(row) {
  need(NOIDA_LABELS.has(row.location), 'Unknown, missing, remote or mixed native country/locality')
  need(/^Positions?\s*:\s*0*[1-9]\d*$/i.test(row.positions || '') && /^Experience:\s*\S/.test(row.experience || '')
    && /^Eligibility Criteria \(Educational\):\s*\S/.test(row.education || ''), 'Native role eligibility or active opening count missing')
  const panel = row.originalCriteria
  // Only this adjacent panel's reviewed initial display state may be opened by
  // the exact current click handler. Other dormant/inert content stays held.
  need(/^\s*display\s*:\s*none\s*;?\s*$/i.test(panel.attrs.style || '') && !unsafe(panel)
    && children(panel).every(node => !unreviewedHidden(node)), 'Native criteria contains unreviewed hidden content')
  const lines = authoredNativeLines(panel), criteria = lines.join('\n')
  need(criteria.length >= 100 && /summary|responsibilit|skills|requirements/i.test(criteria), 'Native full criteria unavailable')
  need(!/no longer (?:available|accepting)|(?:position|vacancy|job|role) (?:is |has been )?(?:filled|closed|expired)/i.test(criteria), 'Native role closed')
  for (const location of lines.flatMap(line => [...line.matchAll(/(?:^|\b)(?:(?:job|work)\s+)?location\s*:\s*(.+)$/gi)].map(match => clean(match[1])))) {
    need(NOIDA_LABELS.has(location), 'Native detail geography conflicts with the header')
  }
  need(!/(?:this (?:role|position)|work (?:mode|arrangement))[^\n.]{0,70}\bremote\b/i.test(criteria), 'Native detail remote scope is unqualified')
  const actions = retained(panel, node => node.tag === 'a' && cls(node, 'btn-apply'))
  need(actions.length === 1 && actions[0].attrs.href === APPLY && label(actions[0]) === 'Apply' && !unsafe(actions[0]),
    'Native own role application binding changed')
  need(allNodes(panel).filter(node => node.tag === 'a' && cls(node, 'btn-apply')).length === 1, 'Native application binding ambiguous')
  return [...authoredNativeLines(row.originalHeader), ...lines].join('\n')
}

async function runSparxProfile(options, historical) {
  const root = historical ? HISTORICAL_ROOT : ROOT
  const programs = historical ? HISTORICAL_PROGRAMS : CURRENT_PROGRAMS
  options.signal?.throwIfAborted()
  const signal = AbortSignal.any([AbortSignal.timeout(120000), ...(options.signal ? [options.signal] : [])])
  const audit = { source: SOURCE, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    receipts: [], failures: [], unqualifiedRoleIds: [], geography: GEOGRAPHY }
  const allowed = new Set([root, ...programs.map(([url]) => url), ...(!historical ? [CURRENT_STYLE[0]] : [])])
  let requests = 0, aggregate = 0
  const read = async (url, type) => {
    signal.throwIfAborted(); need(allowed.has(url) && ++requests <= 8, 'Unbound native public read or request budget')
    const response = await boundedDeclaredPublicGet(url, { signal, overflowError: failure('Native entity exceeds byte limit'),
      fetchImpl: (requested, init) => (options.fetchImpl || globalThis.fetch)(requested, { ...init, credentials: 'omit', cache: 'no-store',
        headers: { ...init.headers, 'User-Agent': chrome } }) })
    const bytes = Buffer.from(response.bodyBase64, 'base64'); aggregate += bytes.length
    const digest = sha(bytes)
    audit.receipts.push({ requestedURL: url, finalURL: response.url, status: response.status, bytes: bytes.length, sha256: digest })
    const challenge = ['cf-mitigated', 'x-amzn-waf-action', 'x-vercel-mitigated']
      .some(header => response.headers[header]?.trim().toLowerCase() === 'challenge')
      || /<title[^>]*>\s*(?:Just a moment|Vercel Security Checkpoint|Access denied|Attention required|Verify you are human)/i
        .test(bytes.subarray(0, 16384).toString('utf8'))
    const loginRedirect = response.status >= 300 && response.status < 400
      && /\/(?:authwall|checkpoint|login|signin|sso)(?:[/?#]|$)/i.test(response.headers.location ?? '')
    if (challenge || loginRedirect || [401, 403, 429, 451].includes(response.status)) {
      throw firstPartyFailure(SOURCE, 'Official Sparx careers surface refused public access', {
        status: response.status, failureKind: 'blocked_or_access_denied', sourceScopeComplete: false,
      })
    }
    need(aggregate <= 8e6 && response.status === 200 && response.url === url, 'Native response authority, status or byte budget changed')
    need(MIME_TYPES[type].test(response.headers['content-type'] || ''), 'Native MIME changed')
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), digest }
  }
  const collect = async () => inspect((await read(root, 'html')).text, root, historical)
  const verifyAssets = async () => {
    if (!historical) {
      const [url, hash] = CURRENT_STYLE
      need((await read(url, 'css')).digest === hash, 'Canonical careers stylesheet requires review')
    }
    for (const [url, hash] of programs) {
      need((await read(url, 'js')).digest === hash, 'Current native executable program requires review')
    }
  }
  try {
    const opening = await collect(), jobs = []
    await verifyAssets()
    Object.assign(audit, { originalPublisherHTML: opening.html, originalRecords: opening.records })
    const scrapedAt = typeof options.now === 'function' ? options.now() : new Date().toISOString()
    for (const row of opening.records) {
      try {
        const description = qualify(row)
        jobs.push({ source: SOURCE, company: 'SPARX IT Solutions', title: row.title, jobId: row.id,
          requisitionId: null, sourceNativeJobId: null, location: row.location + ', Uttar Pradesh, India',
          sourceLocation: row.location, country: 'India', city: 'Noida', state: 'Uttar Pradesh',
          countryEvidence: { ...GEOGRAPHY, nativeLabel: row.location, method: 'finite-exact-native-locality' },
          sourceUrl: root, applyUrl: APPLY, link: APPLY, experienceRequired: row.experience.replace(/^Experience:\s*/, ''),
          minimumQualification: row.education.replace(/^Eligibility Criteria \(Educational\):\s*/, ''),
          jobDescription: description, sourceDescription: description, sourceNativeJobRecord: row,
          sourceDetailComplete: true, sourceDetailStatus: 'complete-current-native-criteria-and-bound-mail-application',
          sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false, scrapedAt })
      } catch (error) { signal.throwIfAborted(); audit.unqualifiedRoleIds.push(row.id); audit.failures.push({ id: row.id, message: error.message }) }
    }
    const closing = await collect()
    if (historical) await verifyAssets()
    need(JSON.stringify(opening.records) === JSON.stringify(closing.records), 'Closing native inventory or full criteria changed')
    audit.closingPublisherHTML = closing.html; audit.closingReconciled = true
    const limit = options.maxJobs ?? null
    need(limit === null || limit === Infinity || Number.isSafeInteger(limit) && limit >= 0, 'Invalid caller output cap')
    const selected = limit === null || limit === Infinity ? jobs : jobs.slice(0, limit)
    attachSourceObservationEvidence(selected, { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: opening.records.length,
      observedVacancyCount: opening.records.length, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null })
    Object.defineProperty(selected, 'nativeCollectionEvidence', { value: audit, configurable: true })
    options.signal?.throwIfAborted()
    return attachInventoryEvidence(selected, { status: selected.length ? 'discovery-only' : 'coverage-gap', surface: root,
      firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: requests,
      reportedTotal: opening.records.length, indiaFacetCount: null, verifiedAt: scrapedAt,
      reason: 'current-native-accordion-full-criteria-and-bound-applications-reconciled-at-closing;finite-government-qualified-native-localities;whole-company-scope-unqualified;cleanup-forbidden' })
  } catch (error) { options.signal?.throwIfAborted(); error.sourceAudit = audit; throw error }
}

export const runCurrentSparx = (options = {}) => runSparxProfile(options, false)
export const runHistoricalSparx = (options = {}) => runSparxProfile(options, true)
