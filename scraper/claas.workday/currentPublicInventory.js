import { createHash } from 'node:crypto'
import { readNativeDocument, activeHead, activeRecruitmentNavigationDeclarations } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const source = 'claas', career = 'https://www.claas.com/en-in/about-claas/career-light', board = 'https://recruiting.claas.com/'
const foreignCodes = new Set(['FR', 'DE', 'US', 'CA', 'HU', 'AR', 'AT', 'CN'])
const check = (ok, message) => { if (!ok) throw Error('[claas] ' + message) }
const one = (nodes, label) => { check(nodes.length === 1, 'one active ' + label + ' required'); return nodes[0] }
const digest = html => createHash('sha256').update(html).digest('hex')
const activeFrame = node => node.activeFrame || !node.inert && node.children.some(child => typeof child !== 'string' && activeFrame(child))
const document = (html, title) => {
 if (title) check(JSON.stringify(activeHead(html).titles) === JSON.stringify([title]), 'current native employer title changed')
 const doc = readNativeDocument(html)
 check(!activeFrame(doc.nodes(node => node.tag === 'root')[0]), 'additional active public inventory frame unresolved')
 check(activeRecruitmentNavigationDeclarations(html).length === 0, 'additional active recruitment navigation handoff unresolved')
 return doc
}
const links = doc => doc.nodes(node => node.tag === 'a' && node.attrs.href)
const isNativeSearch = url => url.origin === new URL(board).origin && ['/', '/home', '/search/'].includes(url.pathname)
const checkHandoffs = (doc, base, nativeRoles = new Set()) => {
 for (const anchor of links(doc)) {
  let url; try { url = new URL(anchor.attrs.href, base) } catch { continue }
  if (!['http:', 'https:'].includes(url.protocol)) continue
  url.hash = ''
  const label = doc.text(anchor)
  const openings = /\/(?:jobs?|careers?|vacancies|openings?)(?:\/|$)/i.test(url.pathname)
   || /\b(?:other openings|open positions|open roles|job portal|job offers|view (?:all )?jobs)\b/i.test(label)
  check(!openings || url.href === career || isNativeSearch(url) || nativeRoles.has(url.href), 'additional public recruitment handoff or unaccounted vacancy')
 }
}
export const readCurrentClaasBinding = html => {
 const doc = document(html, 'Careers | CLAAS')
 checkHandoffs(doc, career)
 const binding = one(links(doc).filter(node => doc.text(node) === 'CLAAS Job Portal Our global vacancies are listed here. To the Job Portal'), 'global vacancies handoff')
 const url = new URL(binding.attrs.href, career)
 check(url.origin === new URL(board).origin && url.pathname === '/' && url.searchParams.get('locale') === 'en_US'
  && [...url.searchParams.keys()].every(key => ['utm_source', 'locale'].includes(key)), 'official global native inventory binding changed')
 check(links(doc).some(node => new URL(node.attrs.href, career).href === board), 'official root board handoff missing')
 return { officialURL: career, nativeURL: board, label: doc.text(binding), scope: 'Our global vacancies are listed here.' }
}
const readSearchForm = doc => {
 const form = one(doc.nodes(node => node.tag === 'form' && node.attrs.name === 'keywordsearch'), 'native unfiltered search form')
 check(form.attrs.action === '/search/' && form.attrs.method === 'get', 'native unfiltered GET form changed')
 const controls = doc.nodes(node => node.tag === 'input' && node.attrs.name, form)
 check(controls.length === 2 && controls.some(node => node.attrs.name === 'createNewAlert' && node.attrs.value === 'false')
  && controls.some(node => node.attrs.name === 'q' && !node.attrs.value), 'filtered query cannot qualify the global inventory')
 check(doc.nodes(node => node.tag === 'option' && Object.hasOwn(node.attrs, 'selected') && node.attrs.value).length === 0, 'selected country or department filter unresolved')
 const url = new URL(form.attrs.action, board)
 for (const input of controls) url.searchParams.append(input.attrs.name, input.attrs.value || '')
 return url.href
}
export const readCurrentClaasSearch = html => {
 const doc = document(html, 'Jobs at CLAAS')
 checkHandoffs(doc, board)
 check(links(doc).some(node => node.attrs.href === 'https://www.claas.com' && doc.text(node) === 'About Us'), 'native reciprocal CLAAS identity missing')
 return readSearchForm(doc)
}
const locationCountry = location => {
 const parts = location.split(',').map(value => value.trim())
 check(parts.every(Boolean), 'native location country fields incomplete')
 let country = null
 if (parts.length === 3 && /^[A-Z]{2}$/.test(parts[1])) country = parts[1]
 else if (parts.length === 4 && /^[A-Z]{2}$/.test(parts[1]) && /^[A-Z]{2}$/.test(parts[2])) country = parts[2]
 if (country === 'IN') throw Error('[claas] current India role requires a complete native detail extraction before zero qualification')
 if (country) check(foreignCodes.has(country), 'unreviewed native location country code')
 if (!country) check(parts.length === 4 && parts[1] === 'AR' && !/^[A-Z]{2}$/.test(parts[2]), 'native location country unresolved')
 return country
}
export const readCurrentClaasPage = (html, url) => {
 const doc = document(html, 'CLAAS Jobs')
 readSearchForm(doc)
 const labels = [...new Set(doc.nodes(node => doc.hasClass(node, 'paginationLabel')).map(node => doc.text(node)))]
 const match = one(labels, 'pagination total').match(/^Results (\d+) – (\d+) of (\d+)$/)
 check(match, 'native pagination range changed')
 const [start, end, total] = match.slice(1).map(Number), offset = Number(new URL(url).searchParams.get('startrow') || 0)
 check(total > 0 && total <= 800 && start === offset + 1 && end === Math.min(offset + 100, total), 'native page range or total inconsistent')
 const rows = doc.nodes(node => node.tag === 'tr' && doc.hasClass(node, 'data-row'))
 check(rows.length === end - start + 1, 'native row count does not match publisher range')
 const records = rows.map(row => {
  const anchors = doc.nodes(node => node.tag === 'a' && doc.hasClass(node, 'jobTitle-link'), row)
  const identities = [...new Set(anchors.map(node => JSON.stringify({ url: new URL(node.attrs.href, board).href, title: doc.text(node) })))]
  const item = JSON.parse(one(identities, 'row job identity'))
  const parsed = new URL(item.url), id = parsed.pathname.match(/^\/job\/[^/]+\/(\d+)\/$/)?.[1]
  check(parsed.origin === new URL(board).origin && id && !parsed.search && item.title, 'native job identity outside bound employer inventory')
  const location = doc.text(one(doc.nodes(node => node.tag === 'td' && doc.hasClass(node, 'colLocation'), row), 'native role location'))
  const country = locationCountry(location)
  return { id, title: item.title, url: item.url, nativeLocation: location, sourceNativeCountryCode: country,
   countryEvidence: country ? 'native-location-display-country-code' : null }
 })
 check(new Set(records.map(record => record.id)).size === records.length, 'duplicate native row identity')
 checkHandoffs(doc, url, new Set(records.map(record => record.url)))
 const pages = new Map()
 for (const anchor of links(doc)) {
  const target = new URL(anchor.attrs.href, url)
  if (target.origin !== new URL(board).origin || target.pathname !== '/search/' || !/^\d+$/.test(doc.text(anchor))) continue
  check(target.searchParams.get('q') === '' && target.searchParams.get('sortColumn') === 'referencedate'
   && target.searchParams.get('sortDirection') === 'desc' && [...target.searchParams.keys()].every(key => ['q', 'sortColumn', 'sortDirection', 'startrow'].includes(key)), 'filtered or unknown pagination contract')
  const position = Number(target.searchParams.get('startrow') || 0)
  check(Number.isSafeInteger(position) && position >= 0 && position < total && position % 100 === 0, 'invalid native pagination offset')
  check(!pages.has(position) || pages.get(position) === target.href, 'conflicting native pagination handoff')
  pages.set(position, target.href)
 }
 const positions = [...pages.keys()].sort((a, b) => a - b)
 check(positions.length === Math.ceil(total / 100) && positions.every((position, index) => position === index * 100), 'declared pagination does not cover total')
 return { start, end, total, records, pages: [...pages].sort(([a], [b]) => a - b).map(([offset, href]) => ({ offset, url: href })) }
}
export const corroborateCurrentClaasCountry = (html, record) => {
 const doc = document(html)
 const title = doc.text(one(doc.nodes(node => node.attrs.itemprop === 'title'), 'current role detail title'))
 const address = one(doc.nodes(node => node.tag === 'meta' && node.attrs.itemprop === 'streetAddress'), 'native detail address').attrs.content
 const organization = one(doc.nodes(node => node.tag === 'meta' && node.attrs.itemprop === 'hiringOrganization'), 'native detail employer').attrs.content
 const description = doc.text(one(doc.nodes(node => node.attrs.itemprop === 'description'), 'active role country description'))
 const locality = record.nativeLocation.split(',')[0]
 check(title === record.title && address === record.nativeLocation && organization === 'CLAAS', 'role detail identity, address or employer mismatch')
 check(record.nativeLocation.startsWith(locality + ', AR, ') && description.includes('Empresa: CLAAS Argentina S.A. Localidad: ' + locality + ' ')
  && description.includes('En Argentina estamos hace más de 20 años'), 'native role country corroboration missing')
 return { ...record, sourceNativeCountryCode: 'AR', countryEvidence: 'native-location-and-current-role-detail-corroboration',
  roleCountryCorroboration: { employer: 'CLAAS Argentina S.A.', locality, nativeAddress: address, activeCountryContext: 'En Argentina estamos hace más de 20 años' } }
}
export const runCurrentClaasInventory = async (options = {}) => {
 const observedAt = new Date(typeof options.now === 'function' ? options.now() : new Date()).toISOString(), receipts = [], allowed = new Set([career, board])
 const transport = createBoundedPublicCareerTransport({ ...options, source, timeoutMs: options.sourceTimeoutMs ?? 90000, allowedURL: (url, method) => method === 'GET' && allowed.has(url) })
 const read = async url => {
  check(receipts.length < 36, 'bounded public read limit reached')
  const html = await transport.fetchText(url)
  receipts.push({ requestedURL: url, status: 200, bodyBytes: Buffer.byteLength(html), bodySHA256: digest(html) }); return html
 }
 const collect = async firstURL => {
  const first = readCurrentClaasPage(await read(firstURL), firstURL), pages = [first]
  for (const next of first.pages.filter(page => page.offset > 0)) {
   allowed.add(next.url)
   const page = readCurrentClaasPage(await read(next.url), next.url)
   check(page.total === first.total && JSON.stringify(page.pages) === JSON.stringify(first.pages), 'native page totals or pagination changed')
   pages.push(page)
  }
  const rows = pages.flatMap(page => page.records)
  check(rows.length === first.total && new Set(rows.map(row => row.id)).size === first.total, 'native total count or duplicate identity conflict')
  const records = []
  for (const row of rows) {
   if (row.sourceNativeCountryCode) records.push(row)
   else { allowed.add(row.url); records.push(corroborateCurrentClaasCountry(await read(row.url), row)) }
  }
  return { reportedTotal: first.total, pages: first.pages, records }
 }
 try {
  const binding = readCurrentClaasBinding(await read(career)), firstURL = readCurrentClaasSearch(await read(board))
  allowed.add(firstURL)
  const inventory = await collect(firstURL), closing = await collect(firstURL)
  check(JSON.stringify(inventory) === JSON.stringify(closing), 'closing public inventory or role country changed')
  check(JSON.stringify(readCurrentClaasBinding(await read(career))) === JSON.stringify(binding)
   && readCurrentClaasSearch(await read(board)) === firstURL, 'closing official public binding changed')
  const jobs = []
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { source, observedAt, ...inventory,
   nativePublicRecordCount: inventory.records.length, nativeExtractedRecordCount: inventory.records.length, currentIndiaRecordCount: 0,
   publicInventoryComplete: true, sourceScopeComplete: true, countryScopeComplete: true, lifecycleCleanupAllowed: true, binding, receipts } })
  return attachInventoryEvidence(jobs, { status: 'complete-inventory', surface: firstURL, firstParty: true, listingComplete: true,
   lifecycleCleanupAllowed: true, pagesFetched: receipts.length, reportedTotal: inventory.reportedTotal, indiaFacetCount: 0, verifiedAt: observedAt,
   reason: 'current-official-global-handoff-complete-native-pagination-all-country-evidence-and-stable-closing' })
 } finally { transport.close() }
}
