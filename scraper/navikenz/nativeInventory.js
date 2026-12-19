import { readNativeDocument, extractActiveDescription } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { fetchTextWithRetry, buildHttpError } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const origin = 'https://navikenz.com'
const entryURL = origin + '/careers/'
const listingURL = origin + '/opportunity/'
const indiaCities = new Set(['Bangalore', 'Noida', 'Chennai', 'Hyderabad', 'Mumbai', 'Pune'])
const foreignLocations = new Set(['Uk', 'UK', 'London', 'New Jersey'])
const normalize = value => String(value || '').replace(/\s+/g, ' ').trim()
const locationKey = value => normalize(value).replace(/[,\s]+/g, '').toLowerCase()
const fail = message => { throw Object.assign(new Error('Navikenz current inventory: ' + message), {
  softFailure: true, abortRetries: true, failureKind: 'coverage_gap', lifecycleCleanupAllowed: false,
}) }
const need = (condition, message) => { if (!condition) fail(message) }
const one = (nodes, name) => { need(nodes.length === 1, 'Expected one ' + name); return nodes[0] }
const target = (href, base) => {
  let url
  try { url = new URL(href, base) } catch { fail('Invalid declared URL') }
  need(url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash, 'Unqualified declared URL')
  return url
}
const identityDocument = html => {
  const native = readNativeDocument(html, { sourceRanges: true })
  const visible = readVisibleNativeDocument(html, { strict: true })
  const root = one(visible.nodes(node => node.tag === 'root'), 'visible document')
  // The visible projection shares the native tree structure. Copy ranges so
  // the exact authored markup survives while hidden nodes stay excluded.
  const copyRanges = (node, original) => {
    need(node.tag === original.tag && node.children.length === original.children.length, 'Visible document shape changed')
    for (const key of ['sourceStart', 'sourceOpenEnd', 'sourceCloseStart', 'sourceEnd']) {
      if (Number.isInteger(original[key])) node[key] = original[key]
    }
    node.children.forEach((child, index) => {
      if (typeof child !== 'string') copyRanges(child, original.children[index])
    })
  }
  copyRanges(root, one(native.nodes(node => node.tag === 'root'), 'native document'))
  const find = (node, predicate) => node.inert ? [] : [
    ...(predicate(node) ? [node] : []),
    ...node.children.filter(child => typeof child !== 'string').flatMap(child => find(child, predicate)),
  ]
  const document = { ...visible, nodes: (predicate, within = root) => find(within, predicate) }
  const publishers = document.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:site_name')
  need(publishers.length > 0 && publishers.every(node => node.attrs.content === 'Navikenz'), 'Current publisher identity changed')
  return document
}

export async function runNavikenzInventory(options = {}) {
  options.signal?.throwIfAborted()
  const signal = AbortSignal.any([...(options.signal ? [options.signal] : []), AbortSignal.timeout(120000)])
  const boundedRead = async operation => {
    signal.throwIfAborted()
    let abort
    const cancelled = new Promise((resolve, reject) => {
      abort = () => reject(signal.reason)
      signal.addEventListener('abort', abort, { once: true })
    })
    try { return await Promise.race([Promise.resolve().then(operation), cancelled]) }
    finally { signal.removeEventListener('abort', abort) }
  }
  const read = async url => {
    signal.throwIfAborted()
    const pageNumber = url.startsWith(listingURL) ? new URL(url).searchParams.get('paged') : null
    const canonicalPage = pageNumber && /^[1-9]\d*$/.test(pageNumber) ? listingURL + `page/${pageNumber}/` : url
    const currentFetch = async (requested, init) => {
      const fetcher = options.fetchImpl || fetch
      const response = await fetcher(requested, { ...init, redirect: 'manual' })
      if (![301, 302, 307, 308].includes(response.status)) return response
      const redirected = response.headers.get('location')
      await response.body?.cancel()
      need(canonicalPage !== requested && target(redirected, requested).href === canonicalPage, 'Unqualified pagination redirect')
      return fetcher(canonicalPage, { ...init, redirect: 'manual' })
    }
    const response = await boundedRead(() => options.fetchPage ? options.fetchPage(url, { signal })
      : fetchTextWithRetry(url, { fetchImpl: currentFetch, signal, attempts: 1,
        timeoutMs: 15000, includeResponseMetadata: true, redirect: 'error', label: 'Navikenz public careers' }))
    signal.throwIfAborted()
    if (response?.status !== 200) throw buildHttpError({ status: response?.status, headers: new Headers() }, url)
    need([url, canonicalPage].includes(response.url) && typeof response.html === 'string', 'Public response URL or document changed')
    return { html: response.html, document: identityDocument(response.html) }
  }
  const entry = await read(entryURL)
  need(entry.document.nodes(node => {
    if (node.tag !== 'a' || !node.attrs.href) return false
    try { return new URL(node.attrs.href, entryURL).href === listingURL } catch { return false }
  }).length > 0, 'Current careers page does not declare the job inventory')
  const collectInventory = async () => {
    const pending = [listingURL], visited = new Set(), cards = new Map(), pages = []
    let reportedTotal = null
    while (pending.length) {
      const pageURL = pending.shift()
      if (visited.has(pageURL)) continue
      need(visited.size < 12, 'Declared pagination exceeds the request budget')
      visited.add(pageURL)
      const { html, document } = await read(pageURL)
      pages.push({ url: pageURL, html })
      const heading = one(document.nodes(node => node.attrs.id === 'jobs-head'), 'inventory count')
      const count = document.text(heading).match(/^(\d+) job\(s\) displayed\.$/)
      need(count, 'Inventory count changed')
      const total = Number(count[1])
      need(total <= 100 && (reportedTotal === null || reportedTotal === total), 'Inventory total changed during pagination')
      reportedTotal = total
      const container = one(document.nodes(node => node.attrs.id === 'jobs-render-all'), 'current job card list')
      for (const card of document.nodes(node => document.hasClass(node, 'job-card__item'), container)) {
        const title = document.text(one(document.nodes(node => node.tag === 'h4', card), 'listed role title'))
        const meta = document.text(one(document.nodes(node => document.hasClass(node, 's-text'), card), 'listed role metadata'))
        const locations = meta.split('/').map(normalize).filter(value => value.endsWith(','))
        need(title && locations.length === 1, 'Listed role location contract changed')
        const location = locations[0].split(',').map(normalize).filter(Boolean)
        const link = one(document.nodes(node => node.tag === 'a' && node.attrs.href, card), 'role detail link')
        const url = target(link.attrs.href, pageURL)
        need(url.origin === origin && /^\/opportunities\/[^/]+\/$/.test(url.pathname) && !url.search, 'Unbound role identity')
        need(!cards.has(url.href), 'Duplicate role across declared pagination')
        need(Number.isInteger(card.sourceEnd), 'Unclosed native role card')
        cards.set(url.href, { title, location, meta, url: url.href, rawHtml: html.slice(card.sourceStart, card.sourceEnd) })
      }
      const pagination = one(document.nodes(node => document.hasClass(node, 'pagination')), 'pagination control')
      for (const link of document.nodes(node => node.tag === 'a' && node.attrs.href, pagination)) {
        const url = target(link.attrs.href, pageURL)
        need(url.origin === origin && url.pathname === '/opportunity/'
          && (!url.search || /^\?paged=[1-9]\d*$/.test(url.search)), 'Unbound pagination URL')
        if (!visited.has(url.href)) pending.push(url.href)
      }
    }
    need(cards.size === reportedTotal, 'Inventory count does not reconcile with pagination')
    return { cards, reportedTotal, pages }
  }
  const opening = await collectInventory()
  const { cards, reportedTotal } = opening
  const jobs = [], unresolved = [], nativeIds = new Set()
  for (const card of cards.values()) {
    if (card.location.length && card.location.every(value => foreignLocations.has(value))) continue
    if (!card.location.length || !card.location.every(value => indiaCities.has(value))) {
      unresolved.push('native-location-scope-unresolved'); continue
    }
    const { html, document } = await read(card.url)
    const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
    need(canonicals.every(node => node.attrs.href === card.url), 'Role canonical identity changed')
    const banner = one(document.nodes(node => document.hasClass(node, 'op-banner')), 'role banner')
    const title = document.text(one(document.nodes(node => node.tag === 'h1', banner), 'role title'))
    need(title === card.title, 'Role title no longer matches the current listing')
    const metadata = document.text(one(document.nodes(node => node.tag === 'p', banner), 'role location metadata'))
    need(metadata.split('/').some(value => locationKey(value) === locationKey(card.location.join(' '))), 'Role location differs from its listing')
    const application = one(document.nodes(node => node.tag === 'a' && /^apply$/i.test(document.text(node)), banner), 'application link')
    const applyURL = target(application.attrs.href, card.url)
    let nativeQueryTitle = null
    try { nativeQueryTitle = decodeURIComponent(applyURL.search.slice('?role='.length)) } catch { /* unqualified encoding */ }
    need(applyURL.origin === 'https://mydreamjob.navikenz.ai' && applyURL.pathname === '/'
      && applyURL.search.startsWith('?role=')
      && (([...applyURL.searchParams.keys()].length === 1 && applyURL.searchParams.get('role') === title)
        || nativeQueryTitle === title), 'Unqualified role application destination')
    // The native React form reads URLSearchParams. Encode the exact listed and
    // detail-matched title when the publisher's href contains an unescaped &.
    applyURL.search = ''
    applyURL.searchParams.set('role', title)
    const body = one(document.nodes(node => node.tag === 'body'), 'role body')
    const id = (body.attrs.class || '').match(/(?:^|\s)postid-(\d+)(?:\s|$)/)?.[1]
    need(id, 'Native role identity is missing')
    need(!nativeIds.has(id), 'Duplicate native role identity across current detail URLs')
    nativeIds.add(id)
    const content = one(document.nodes(node => document.hasClass(node, 'job-content')), 'full job description')
    need(Number.isInteger(content.sourceCloseStart), 'Unclosed role description')
    const description = html.slice(content.sourceOpenEnd, content.sourceCloseStart)
    need(extractActiveDescription(description), 'Full job description is empty')
    jobs.push({ jobId: id, title, company: 'Navikenz', companyName: 'Navikenz', source: 'navikenz',
      location: card.location.join(', '), city: card.location[0], country: null,
      sourceCountryInferred: true, inferredCountry: 'India',
      nativeCountryEvidence: { inferred: true, nativeCountry: null, basis: 'matching-listed-and-detail-city-only', locations: card.location },
      jobUrl: card.url, detailUrl: card.url, url: card.url, applyUrl: applyURL.href,
      description, sourceDescription: description, sourceDetailComplete: true,
      sourceScopeComplete: false, sourceListingComplete: true, lifecycleCleanupAllowed: false,
      nativeSourceRecord: { id, title, location: card.location, listingMetadata: card.meta, detailMetadata: metadata,
        url: card.url, application: applyURL.href, authoredApplication: application.attrs.href, description },
    })
  }
  const closing = await collectInventory()
  const signature = inventory => JSON.stringify([...inventory.cards.values()]
    .map(({ title, location, meta, url }) => ({ title, location, meta, url }))
    .sort((left, right) => left.url.localeCompare(right.url)))
  need(closing.reportedTotal === reportedTotal && signature(opening) === signature(closing), 'The closing inventory changed during collection')
  attachSourceObservationEvidence(jobs, { source: 'navikenz', recordKind: 'vacancy-rows',
    observedRecordCount: cards.size, observedVacancyCount: cards.size, sourceScopeComplete: false })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    ...jobs.nativeCollectionEvidence, lifecycleCleanupAllowed: false,
    records: [...cards.values()], openingPages: opening.pages, closingPages: closing.pages,
  } })
  const complete = unresolved.length === 0 && reportedTotal > 0
  return attachInventoryEvidence(jobs, { status: complete ? 'complete-inventory' : 'coverage-gap',
    surface: listingURL, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false,
    pagesFetched: opening.pages.length + closing.pages.length, reportedTotal, indiaFacetCount: null,
    verifiedAt: options.now ? options.now() : new Date().toISOString(),
    reason: complete ? 'current-navikenz-advertised-pagination-and-role-details;whole-employer-cleanup-held'
      : [...new Set(unresolved.length ? unresolved : ['empty-inventory-not-qualified'])].join(';'),
  })
}
