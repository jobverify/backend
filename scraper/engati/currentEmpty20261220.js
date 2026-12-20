import { isDeepStrictEqual } from 'node:util'
import { readNativeDocument, decodeNativeEntities } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createCurrentReader, need } from './currentRead20261220.js'

const SOURCE = 'engati', HOME = 'https://www.engati.ai/', CAREERS = HOME + 'careers'
const EMAIL = 'mailto:careers@engati.ai', EMPTY = 'No items found.'
const one = (nodes, label) => { need(nodes.length === 1, 'missing/ambiguous native ' + label); return nodes[0] }
const children = node => node.children.filter(child => typeof child !== 'string')
const tree = node => [node, ...children(node).flatMap(tree)]
const hasClass = (node, name) => (node.attrs.class ?? '').split(/\s+/).includes(name)
const noSiblingText = node => node.children.filter(child => typeof child === 'string').every(text => !text.trim())

function identify(html, url) {
  const raw = readNativeDocument(html), visible = readVisibleNativeDocument(html, { strict: true })
  const head = one(raw.nodes(node => node.tag === 'head'), 'HEAD')
  const title = decodeNativeEntities(one(children(head).filter(node => node.tag === 'title'), 'title').raw)
  const canonical = one(children(head).filter(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'canonical')
  need(canonical.attrs.href === url, 'native canonical source changed')
  need(/\bEngati\b/i.test(title) && (url !== CAREERS || /Careers at Engati/i.test(title)), 'native employer identity changed')
  return { raw, visible, title, canonical: canonical.attrs.href }
}

function homepageModel(html) {
  const { visible, title, canonical } = identify(html, HOME)
  const links = visible.nodes(node => node.tag === 'a' && node.attrs.href && /\bCareers\b/i.test(visible.text(node)))
  need(links.some(node => new URL(node.attrs.href, HOME).href === CAREERS), 'visible native careers handoff changed')
  return { title, canonical, declaredCareersURL: CAREERS }
}

function checkStructuredData(raw) {
  for (const node of raw.nodes(node => node.tag === 'script' && /^application\/ld\+json(?:\s*;|\s*$)/i.test((node.attrs.type ?? '').trim()))) {
    need(!Object.hasOwn(node.attrs, 'src') && typeof node.raw === 'string' && node.raw.length <= 256 * 1024, 'unread native structured data')
    let value
    try { value = JSON.parse(node.raw); need(value && typeof value === 'object', 'unqualified native structured data root') } catch { need(false, 'invalid native structured data') }
    const pending = [{ value, depth: 0 }]; let visited = 0
    while (pending.length) {
      const item = pending.pop(); need(++visited <= 10000 && item.depth <= 40, 'native structured data exceeds reviewed bounds')
      if (item.value && typeof item.value === 'object') qualifyStructuredObject(item.value)
      if (item.value && typeof item.value === 'object') for (const child of Object.values(item.value)) pending.push({ value: child, depth: item.depth + 1 })
    }
  }
}

function emptyBoardModel(html) {
  const { raw, visible, title, canonical } = identify(html, CAREERS)
  const section = one(raw.nodes(node => node.attrs.id === 'join-engati'), 'recruitment section')
  one(visible.nodes(node => node.attrs.id === 'join-engati'), 'visible recruitment section')
  const all = tree(section)
  need(all.some(node => node.tag === 'h2' && raw.text(node) === 'Join the ride as an Engatian!'), 'native recruitment heading changed')
  need(visible.nodes(node => node.tag === 'a' && node.attrs.href === EMAIL && visible.text(node) === 'careers@engati.ai').length === 1, 'visible native careers email changed')
  const form = one(raw.nodes(node => node.tag === 'form' && hasClass(node, 'job-search')), 'search form')
  need(all.includes(form) && form.attrs.role === 'search' && Object.keys(form.attrs).every(key => ['class', 'role'].includes(key)), 'native search scope changed')
  const controls = tree(form).filter(node => ['input', 'select', 'textarea', 'button'].includes(node.tag))
  need(controls.length === 2, 'additional native search filters')
  const query = one(controls.filter(node => node.tag === 'input'), 'search input')
  need(query.attrs.type === 'search' && query.attrs['aria-label'] === 'Search openings' && query.attrs.value === '', 'native search is filtered')
  need(!Object.keys(query.attrs).some(key => !['type', 'placeholder', 'aria-label', 'value'].includes(key)), 'unreviewed native search control')
  need(controls.some(node => node.tag === 'button' && node.attrs.type === 'submit'), 'native search submit control changed')
  one(visible.nodes(node => node.tag === 'input' && node.attrs['aria-label'] === 'Search openings'), 'visible search input')
  const listing = one(raw.nodes(node => hasClass(node, 'jobs')), 'jobs listing')
  need(all.includes(listing) && listing.tag === 'div' && Object.keys(listing.attrs).every(key => key === 'class'), 'native empty listing scope changed')
  one(visible.nodes(node => hasClass(node, 'jobs')), 'visible empty listing')
  const empty = one(children(listing), 'empty-state child')
  need(empty.tag === 'p' && hasClass(empty, 'empty') && children(empty).length === 0 && raw.text(empty) === EMPTY && noSiblingText(listing), 'native empty state changed')
  const renderedEmpty = one(visible.nodes(node => node.tag === 'p' && hasClass(node, 'empty')), 'visible empty state')
  need(visible.text(renderedEmpty) === EMPTY, 'visible native empty state differs')
  need(!all.some(node => node.nativeTagUnqualified || ['script', 'iframe', 'object', 'embed', 'select', 'textarea'].includes(node.tag)), 'unread native recruitment channel')
  for (const link of visible.nodes(node => node.tag === 'a' && node.attrs.href)) {
    const href = link.attrs.href, text = visible.text(link)
    if (href.startsWith('#') || href === EMAIL) continue
    if (/job|career|recruit|vacanc|opening|\bapply\b/i.test(href + ' ' + text)) need(new URL(href, CAREERS).href === CAREERS, 'additional native vacancy/recruitment link contradicts zero')
  }
  checkStructuredData(raw)
  return { title, canonical, section: 'join-engati', email: EMAIL, query: '', empty: EMPTY }
}

export async function runCurrentEmpty(captured, entry) {
  const io = createCurrentReader(captured, [[HOME, 'html'], [CAREERS, 'html']], { entry, maxReads: 4 })
  const audit = { source: SOURCE, configuredSurface: CAREERS, rawNativeDocuments: [], sourceListingComplete: false,
    sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false,
    programmesExecuted: false, formsSubmitted: false, closingIdentityMatched: false }
  let ready = false
  try {
    const models = []
    for (const phase of ['opening', 'closing']) {
      const pair = []
      for (const [url, qualify] of [[HOME, homepageModel], [CAREERS, emptyBoardModel]]) {
        const response = await io.read(url), record = { phase, url, ...response }; audit.rawNativeDocuments.push(record)
        record.model = qualify(response.text); io.check(); pair.push(record.model)
      }
      models.push(pair)
    }
    need(isDeepStrictEqual(models[0], models[1]), 'native closing empty-board identity changed')
    const at = captured.now === undefined ? new Date().toISOString() : captured.now()
    io.check(); need(typeof at === 'string' && !Number.isNaN(Date.parse(at)), 'invalid inventory verification time')
    Object.assign(audit, { sourceListingComplete: true, sourceScopeComplete: true, lifecycleCleanupAllowed: true,
      closingIdentityMatched: true, configuredReportedTotal: 0, verifiedAt: at, transport: io.stats() })
    const jobs = []
    attachInventoryEvidence(jobs, { status: 'verified-empty', surface: CAREERS, firstParty: true, listingComplete: true,
      lifecycleCleanupAllowed: true, pagesFetched: 2, reportedTotal: 0, indiaFacetCount: 0, verifiedAt: at,
      reason: 'Current unfiltered visible native openings list and employer handoff reconcile across opening and closing; configured board only' })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    io.check(); ready = true; return jobs
  } catch (error) {
    captured.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.assign(error, { abortRetries: true, source: SOURCE })
      Object.defineProperty(error, 'nativeCollectionEvidence', { value: { ...audit, transport: io.stats() }, configurable: true })
    }
    throw error
  } finally { io.close({ checkCompletion: ready }) }
}

// Native schema types are data. Unknown contexts are not fetched or expanded,
// and a word in prose does not become a vacancy declaration.
function qualifyStructuredObject(value) {
  if (Array.isArray(value)) return
  if (Object.hasOwn(value, '@context')) {
    const contexts = Array.isArray(value['@context']) ? value['@context'] : [value['@context']]
    need(contexts.every(context => typeof context === 'string' && /^https?:\/\/schema\.org\/?$/i.test(context)), 'unread native structured data context')
  }
  if (Object.hasOwn(value, '@type')) {
    const types = Array.isArray(value['@type']) ? value['@type'] : [value['@type']]
    need(types.every(type => typeof type === 'string'), 'unqualified native structured data type')
    need(!types.some(type => /^(?:(?:https?:\/\/schema\.org\/)|schema:)?JobPosting$/i.test(type)), 'conflicting native vacancy structured data')
  }
}
