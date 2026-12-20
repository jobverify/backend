import { isDeepStrictEqual } from 'node:util'
import { readNativeDocument, decodeNativeEntities } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createCurrentReader, need } from './currentRead20261220.js'

const SOURCE = 'enoahisolution', CAREERS = 'https://enoahisolution.com/careers/', JOBS = CAREERS + 'jobs/'
const AJAX = CAREERS + 'wp-admin/admin-ajax.php'
const CLIENT = CAREERS + 'wp-content/plugins/wp-job-openings/assets/js/script.min.js?ver=4.3.3'
const EMPTY = 'We currently have no job openings'
const one = (nodes, label) => { need(nodes.length === 1, 'missing/ambiguous native ' + label); return nodes[0] }
const tree = node => [node, ...node.children.filter(child => typeof child !== 'string').flatMap(tree)]
const elements = node => node.children.filter(child => typeof child !== 'string')
const hasClass = (node, name) => (node.attrs.class ?? '').split(/\s+/).includes(name)

function identify(html, url) {
  const raw = readNativeDocument(html), visible = readVisibleNativeDocument(html, { strict: true })
  const head = one(raw.nodes(node => node.tag === 'head'), 'HEAD')
  const title = decodeNativeEntities(one(elements(head).filter(node => node.tag === 'title'), 'title').raw)
  const canonical = one(elements(head).filter(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'canonical')
  need(canonical.attrs.href === url, 'canonical source changed')
  need(/\beNoah\b/i.test(title) && (url === CAREERS ? /\bCareers\b/i.test(title)
    : /Current Job Opportunities/i.test(title)), 'eNoah employer identity changed')
  return { raw, visible, title, canonical: canonical.attrs.href }
}

function careersModel(html) {
  const { visible, title, canonical } = identify(html, CAREERS)
  need(visible.nodes(node => node.tag === 'h1' && visible.text(node) === 'Careers').length === 1, 'visible careers heading changed')
  need(visible.nodes(node => node.tag === 'a' && node.attrs.href === JOBS && visible.text(node)).length > 0, 'visible configured job-board declaration changed')
  return { title, canonical, declaredJobsURL: JOBS }
}

function emptyBoardModel(html) {
  const { raw, visible, title, canonical } = identify(html, JOBS)
  need(visible.nodes(node => node.tag === 'h1' && visible.text(node) === 'Current Job Opportunities').length === 1, 'visible board heading changed')
  need(!visible.nodes(node => node.tag === 'a' && node.attrs.href).some(node => /\bapply\s+now\b/i.test(visible.text(node))
    || node.attrs.href.startsWith(JOBS) && node.attrs.href !== JOBS), 'additional native vacancy/apply link contradicts zero')
  const wrap = one(raw.nodes(node => hasClass(node, 'awsm-job-wrap')), 'job wrapper')
  one(visible.nodes(node => hasClass(node, 'awsm-job-wrap')), 'visible job wrapper')
  const listing = one(raw.nodes(node => hasClass(node, 'awsm-job-listings')), 'zero listing')
  need(tree(wrap).includes(listing), 'zero listing is outside the native board')
  one(visible.nodes(node => hasClass(node, 'awsm-job-listings')), 'visible zero listing')
  need(Object.keys(listing.attrs).every(key => ['class', 'data-listings'].includes(key)), 'unreviewed native listing filter')
  need(Object.keys(wrap.attrs).every(key => key === 'class'), 'unreviewed native wrapper filter')
  const pageSize = Number(listing.attrs['data-listings'])
  // The declared WP Job Openings client sends data-listings as listings_per_page.
  // It is a page-size setting, never a total-count assertion.
  need(Number.isSafeInteger(pageSize) && pageSize > 0 && pageSize <= 1000, 'invalid native page size')
  const empty = one(elements(listing), 'empty-state child')
  need(empty.tag === 'div' && hasClass(empty, 'awsm-jobs-none-container'), 'native zero state replaced by vacancies')
  const paragraph = one(elements(empty), 'empty-state paragraph')
  need(paragraph.tag === 'p' && elements(paragraph).length === 0 && raw.text(paragraph) === EMPTY, 'native zero text changed')
  need([listing, empty].every(node => node.children.filter(child => typeof child === 'string').every(text => !text.trim())), 'additional native vacancy text beside zero')
  const renderedEmpty = one(visible.nodes(node => hasClass(node, 'awsm-jobs-none-container')), 'visible empty state')
  need(visible.text(renderedEmpty) === EMPTY, 'visible native empty result differs')
  need(!tree(wrap).some(node => node.nativeTagUnqualified || ['iframe', 'object', 'embed', 'script'].includes(node.tag)
    || /(?:^|\s)(?:awsm-jobs-pagination|awsm-load-more-btn|awsm-job-no-more-jobs-get)(?:\s|$)/.test(node.attrs.class ?? '')), 'unread native vacancy/pagination channel')

  const form = one(tree(wrap).filter(node => node.tag === 'form'), 'unfiltered search form')
  need(form.attrs.action === AJAX && form.attrs.method?.toUpperCase() === 'POST', 'native search form changed')
  const controls = tree(form).filter(node => ['input', 'select', 'textarea', 'button'].includes(node.tag))
  need(controls.length === 2 && controls.every(node => node.tag === 'input'), 'additional native search filters')
  const search = one(controls.filter(node => node.attrs.name === 'jq'), 'native search query')
  const action = one(controls.filter(node => node.attrs.name === 'action'), 'native search action')
  need(search.attrs.type === 'text' && search.attrs.value === '' && action.attrs.type === 'hidden' && action.attrs.value === 'jobfilter', 'native search is not unfiltered')
  const declaration = one(raw.nodes(node => node.tag === 'script' && node.attrs.id === 'awsm-job-scripts-js-extra'), 'native query declaration')
  const match = declaration.raw.match(/^\s*var awsmJobsPublic = (\{[^]*\});\s*(?:\/\/# sourceURL=awsm-job-scripts-js-extra)?\s*$/)
  need(match, 'native query declaration changed')
  const config = JSON.parse(match[1])
  need(config.ajaxurl === AJAX && config.is_tax_archive === '' && config.is_search === '' && config.job_id === '0' && config.is_homepage === '', 'native query is filtered or outside the configured listing')
  const client = one(raw.nodes(node => node.tag === 'script' && node.attrs.id === 'awsm-job-scripts-js'), 'declared listing client')
  need(client.attrs.src === CLIENT, 'native listing client declaration changed')
  qualifyNativeStructuredData(raw)
  return { title, canonical, empty: EMPTY, pageSize, query: '', action: action.attrs.value, client: client.attrs.src,
    isTaxArchive: config.is_tax_archive, isSearch: config.is_search, jobId: config.job_id }
}

export async function runCurrentEmpty(captured, entry) {
  const io = createCurrentReader(captured, [[CAREERS, 'html'], [JOBS, 'html']], { entry, maxReads: 4 })
  const audit = { source: SOURCE, configuredSurface: JOBS, rawNativeDocuments: [], sourceListingComplete: false,
    sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false,
    programmesExecuted: false, formsSubmitted: false, closingIdentityMatched: false }
  let ready = false
  try {
    const models = []
    for (const phase of ['opening', 'closing']) {
      const pair = []
      for (const [url, qualify] of [[CAREERS, careersModel], [JOBS, emptyBoardModel]]) {
        const response = await io.read(url), record = { phase, url, ...response }
        audit.rawNativeDocuments.push(record)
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
    attachInventoryEvidence(jobs, { status: 'verified-empty', surface: JOBS, firstParty: true, listingComplete: true,
      lifecycleCleanupAllowed: true, pagesFetched: 2, reportedTotal: 0, indiaFacetCount: 0, verifiedAt: at,
      reason: 'Current unfiltered native zero-openings listing and careers declaration reconcile across opening and closing; configured board only' })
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

// JSON-LD is data: type arrays, graph containers and escaped strings retain
// their meaning without executing publisher code or fetching linked contexts.
function qualifyNativeStructuredData(document) {
  const scripts = document.nodes(node => node.tag === 'script' && (node.attrs.type ?? '').split(';')[0].trim().toLowerCase() === 'application/ld+json')
  need(scripts.length <= 64, 'unbounded native structured data')
  let bytes = 0, visited = 0
  for (const node of scripts) {
    need(!Object.hasOwn(node.attrs, 'src') && typeof node.raw === 'string', 'unread native structured data')
    bytes += Buffer.byteLength(node.raw)
    need(bytes <= 262144, 'unbounded native structured data')
    let value
    try { value = JSON.parse(node.raw) } catch { need(false, 'malformed native structured data') }
    need(value !== null && typeof value === 'object', 'unqualified native structured data root')
    const pending = [[value, 0]]
    while (pending.length) {
      const [current, depth] = pending.pop()
      need(++visited <= 10000 && depth <= 64, 'unbounded native structured data')
      if (current === null || typeof current !== 'object') continue
      if (!Array.isArray(current) && Object.hasOwn(current, '@context')) {
        const contexts = Array.isArray(current['@context']) ? current['@context'] : [current['@context']]
        need(contexts.every(context => typeof context === 'string' && /^https?:\/\/schema\.org\/?$/i.test(context)), 'unread native structured data context')
      }
      if (!Array.isArray(current) && Object.hasOwn(current, '@type')) {
        const types = Array.isArray(current['@type']) ? current['@type'] : [current['@type']]
        need(types.every(type => typeof type === 'string'), 'unqualified native structured data type')
        need(!types.some(type => /^(?:(?:https?:\/\/schema\.org\/)|schema:)?JobPosting$/i.test(type)), 'conflicting native vacancy declaration')
      }
      for (const child of Object.values(current)) pending.push([child, depth + 1])
    }
  }
}
