import { isDeepStrictEqual as same } from 'node:util'
import { parse } from 'acorn'
import { readNativeDocument, decodeNativeEntities } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { nativeCountryName, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { beginCurrentDeadline, captureEntryOptions, checkCurrentEntry, createCurrentReader, need } from './currentRead20261220.js'
import { waitCurrentValue } from './currentAwait20261220.js'
import catalog from './catalog.js'

const SOURCE = 'exa', CAREERS = catalog.companyCareerPage, BOARD = catalog.ashbyJobBoardUrl
const norm = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const one = (items, name) => { need(items.length === 1, 'missing/ambiguous ' + name); return items[0] }
const roleURL = url => /^https:\/\/jobs\.ashbyhq\.com\/exa\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(url)
const tree = (node, path = []) => [{ node, path: [...path, node] }, ...(node.children ?? []).filter(n => typeof n !== 'string').flatMap(n => tree(n, [...path, node]))]
function careers(html) {
  const raw = readNativeDocument(html), visible = readVisibleNativeDocument(html, { strict: true })
  need(decodeNativeEntities(one(raw.nodes(n => n.tag === 'title'), 'careers title').raw) === 'Careers', 'native careers identity differs')
  need(one(raw.nodes(n => n.tag === 'link' && n.attrs.rel === 'canonical'), 'careers canonical').attrs.href === CAREERS, 'native careers canonical differs')
  need(visible.nodes(n => n.tag === 'h1' && /come build the best search engine in the world/i.test(visible.text(n))).length === 1, 'native careers heading differs')
  const urls = [...new Set(visible.nodes(n => n.tag === 'a' && roleURL(n.attrs.href ?? '')).map(n => n.attrs.href))].sort()
  need(urls.length > 0, 'native live Exa tenant handoff absent')
  return { title: 'Careers', canonical: CAREERS, roleURLs: urls }
}
function location(label, address) {
  need(typeof label === 'string' && norm(label), 'invalid native location label')
  need(address == null || typeof address === 'object' && !Array.isArray(address), 'invalid native address')
  const postal = address?.postalAddress ?? address ?? {}, fromAddress = nativeCountryName(postal.addressCountry), fromLabel = nativeLocationCountryName(label)
  const conflict = Boolean(fromAddress && fromLabel && fromAddress !== fromLabel)
  return { label, address: structuredClone(address ?? null), country: conflict ? null : fromAddress ?? fromLabel, conflict }
}
function board(text) {
  const data = JSON.parse(text); need(data?.apiVersion === '1' && Array.isArray(data.jobs) && data.jobs.length <= 10000, 'native public jobs array/version differs')
  const ids = new Set(), rows = []
  for (const row of data.jobs) {
    need(row && typeof row.id === 'string' && !ids.has(row.id) && norm(row.title) && row.jobUrl === 'https://jobs.ashbyhq.com/exa/' + row.id && roleURL(row.jobUrl), 'invalid/duplicate/foreign native role identity')
    need(row.applyUrl === row.jobUrl + '/application' && typeof row.isListed === 'boolean' && Array.isArray(row.secondaryLocations), 'invalid native apply/listing/location fields')
    ids.add(row.id)
    const locations = [location(row.location, row.address), ...row.secondaryLocations.map(l => location(l.location, l.address))]
    rows.push({ raw: row, locations, india: locations.find(l => l.country === 'India' && !l.conflict) ?? null, unknown: locations.some(l => !l.country) })
  }
  return { data, rows: rows.filter(r => r.raw.isListed) }
}
function nativeApp(doc) {
  const scripts = doc.nodes(n => n.tag === 'script' && !n.attrs.src && /window\.__appData\s*=/.test(n.raw ?? ''))
  const raw = one(scripts, 'native application data carrier').raw, ast = parse(raw, { ecmaVersion: 'latest' })
  const assignments = ast.body.filter(n => n.type === 'ExpressionStatement').map(n => n.expression).filter(n => n.type === 'AssignmentExpression' && n.operator === '=' && n.left.type === 'MemberExpression' && !n.left.computed && n.left.object.name === 'window' && n.left.property.name === '__appData')
  const value = one(assignments, 'native data assignment').right
  need(value.type === 'ObjectExpression', 'native application data is not JSON')
  return JSON.parse(raw.slice(value.start, value.end))
}
function jobSchema(doc) {
  const postings = []; let count = 0
  const visit = (value, depth = 0) => {
    need(++count <= 10000 && depth < 64, 'unbounded native structured data')
    if (value == null || typeof value !== 'object') return
    if (Array.isArray(value)) { value.forEach(v => visit(v, depth + 1)); return }
    const types = Array.isArray(value['@type']) ? value['@type'] : [value['@type']]
    if (types.some(t => ['JobPosting', 'https://schema.org/JobPosting', 'http://schema.org/JobPosting'].includes(t))) postings.push(value)
    for (const [key, v] of Object.entries(value)) if (key !== '@context') visit(v, depth + 1)
  }
  for (const script of doc.nodes(n => n.tag === 'script' && n.attrs.type === 'application/ld+json')) visit(JSON.parse(script.raw))
  return one(postings, 'native JobPosting')
}
function requiredDocument(doc, anchor, path, base) {
  if (!anchor.attrs.href) return false
  let target; try { target = new URL(anchor.attrs.href, base) } catch { return false }
  const current = new URL(base)
  if (target.origin === current.origin && target.pathname === current.pathname && target.search === current.search && target.hash) return false
  const block = [...path].reverse().find(n => ['p', 'li', 'div', 'section', 'article', 'td'].includes(n.tag)) ?? anchor, context = doc.text(block)
  return /\b(?:mandatory|required|compulsory|essential|must)\b/i.test(context)
    && /\b(?:requirements?|qualifications?|eligibility|criteria|responsibilities|skills?|job description)\b/i.test(context)
    && (/\.(?:pdf|docx?|rtf|odt|xlsx?|pptx?)$/i.test(documentPathname(target.pathname)) || /\b(?:pdf|attached|attachment|document|requirements?|qualifications?|eligibility|criteria)\b/i.test(doc.text(anchor) + ' ' + documentPathname(target.pathname).replace(/[-_/]/g, ' ')))
}
function criteria(html, url) {
  need(typeof html === 'string', 'missing full native criteria')
  const doc = readNativeDocument(html), root = one(doc.nodes(n => n.tag === 'root'), 'criteria root')
  const allowed = new Set(['root', 'p', 'div', 'span', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'br', 'a'])
  for (const { node, path } of tree(root)) {
    need(allowed.has(node.tag), 'unread native criteria media/element')
    for (const [key, value] of Object.entries(node.attrs)) need(!/^on/i.test(key) && !['src', 'srcset', 'background', 'hidden', 'inert'].includes(key) && !(key === 'aria-hidden' && value === 'true') && !/(?:url\s*\(|@import|display\s*:|visibility\s*:|content\s*:)/i.test(key === 'style' ? value : ''), 'unread native criteria attribute/media')
    if (node.tag === 'a') need(!requiredDocument(doc, node, path, url), 'unread mandatory native criteria document')
  }
  const text = doc.text(root); need(text.length >= 200, 'missing full native criteria'); return text
}
function detail(html, record) {
  const doc = readNativeDocument(html), app = nativeApp(doc), schema = jobSchema(doc), row = record.raw, org = app.organization, post = app.posting
  need(org?.name === 'Exa' && org.publicWebsite === 'https://exa.ai/' && org.hostedJobsPageSlug === 'exa' && org.isDemoOrg === false, 'native role employer differs')
  need(post?.id === row.id && post.title === row.title && post.isListed === true && post.isConfidential === false && post.locationName === row.location && same(post.secondaryLocationNames, row.secondaryLocations.map(l => l.location)), 'native role identity/location differs')
  const postLocation = location(post.locationName, post.locationAddress)
  need(!postLocation.conflict && (!postLocation.country || !record.locations[0].country || postLocation.country === record.locations[0].country) && record.locations.every(l => writtenAddressMatches(l.address, l.country)) && writtenAddressMatches(post.locationAddress, postLocation.country), 'native role address contradicts listing')
  need(post.employmentType === row.employmentType && post.descriptionHtml === row.descriptionHtml && typeof row.descriptionPlain === 'string', 'native full criteria/employment differs')
  need(schema.identifier?.name === 'Exa' && schema.identifier.value === row.id && schema.hiringOrganization?.name === 'Exa' && schema.hiringOrganization.sameAs === 'https://exa.ai/' && schema.title === row.title && schema.description === row.descriptionHtml, 'native structured role criteria/identity differs')
  need(typeof row.publishedAt === 'string' && Number.isFinite(Date.parse(row.publishedAt)) && schema.datePosted === row.publishedAt.slice(0, 10), 'native posting date differs')
  const schemaLocations = Array.isArray(schema.jobLocation) ? schema.jobLocation : [schema.jobLocation], evidencedCountries = [...record.locations.map(l => l.country), postLocation.country].filter(Boolean)
  for (const place of schemaLocations) { const countries = [place?.address?.addressCountry, place?.address?.postalAddress?.addressCountry].map(nativeCountryName).filter(Boolean), country = countries[0] ?? null; need(countries.every(c => c === country && evidencedCountries.includes(c)) && writtenAddressMatches(place?.address, country, evidencedCountries), 'native structured country contradicts listing') }
  const text = criteria(row.descriptionHtml, row.jobUrl)
  return { app, schema, post, text, stable: { organization: { name: org.name, publicWebsite: org.publicWebsite, hostedJobsPageSlug: org.hostedJobsPageSlug, organizationId: org.organizationId }, post, schema } }
}
export async function runCurrentPublication(options = {}, entry = beginCurrentDeadline()) {
  const captured = captureEntryOptions(options, entry), caller = captured.signal, check = () => checkCurrentEntry(entry, captured.sourceTimeoutMs ?? 120000, caller)
  const audit = { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: 0, observedVacancyCount: 0, publicInventoryComplete: false, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false, holds: [], opening: { careers: null, board: null, details: [] }, closing: { careers: null, board: null, details: [] } }
  let io, ready = false, physicalFailure
  const decorate = error => { if (error && typeof error === 'object' && Object.isExtensible(error)) Object.defineProperty(error, 'nativeCollectionEvidence', { value: audit, configurable: true }) }
  try {
    io = createCurrentReader(captured, [[CAREERS, 'html'], [BOARD, 'json']], { entry, maxReads: 52, roleURL }); io.check()
    const clock = captured.now ? await waitCurrentValue(() => captured.now(), { check: io.check, signal: io.signal }) : { value: new Date().toISOString() }
    const scrapedAt = clock.value; io.check(); need(typeof scrapedAt === 'string' && Number.isFinite(Date.parse(scrapedAt)), 'invalid observation clock')
    const opening = await cohort(audit.opening), closing = await cohort(audit.closing)
    const listingStable = same(opening.board.data, closing.board.data) && same(opening.careers, closing.careers)
    audit.publicInventoryComplete = listingStable; audit.observedRecordCount = opening.board.rows.length; audit.observedVacancyCount = opening.board.rows.length
    const jobs = []
    for (const record of opening.board.rows) {
      const row = record.raw
      if (record.unknown) audit.holds.push({ jobId: row.id, reason: 'country-unknown', locations: record.locations })
      if (!record.india) continue
      const first = opening.details.get(row.id), last = closing.details.get(row.id), closingRow = closing.board.rows.find(r => r.raw.id === row.id)
      if (!first || !last || !same(row, closingRow?.raw) || !same(first.stable, last.stable)) { audit.holds.push({ jobId: row.id, reason: 'native role missing, unqualified or changed across closing' }); continue }
      jobs.push({ title: row.title, company: 'Exa', source: SOURCE, location: record.india.label, city: null, state: null, country: 'India', jobId: row.id, requisitionId: row.id, sourceUrl: row.jobUrl, applyUrl: row.applyUrl, link: row.applyUrl, department: row.department ?? null, employmentType: row.employmentType?.replace(/([a-z])([A-Z])/g, '$1 $2') ?? null, experienceRequired: null, minimumQualification: null, preferredQualification: null, requiredSkills: [], jobDescription: row.descriptionHtml, postingDate: row.publishedAt, closingDate: first.post.applicationDeadline ?? null, scrapedAt, sourceDetailComplete: true, sourceListingComplete: listingStable, sourceScopeComplete: false, lifecycleCleanupAllowed: false, nativeSourceRecord: { api: structuredClone(row), application: structuredClone(first.app), schema: structuredClone(first.schema), countries: structuredClone(record.locations) } })
    }
    audit.transport = io.stats()
    attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: BOARD, firstParty: true, listingComplete: listingStable, lifecycleCleanupAllowed: false, pagesFetched: 2, reportedTotal: opening.board.rows.length, indiaFacetCount: null, verifiedAt: scrapedAt, reason: 'Configured public board and full India criteria reconciled; original country-unknown rows retained separately. No company-wide totals or lifecycle cleanup.' })
    attachSourceObservationEvidence(jobs, audit); Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true }); io.check(); ready = true; return jobs
    async function read(url) { try { const value = await io.read(url); io.check(); return value } catch (error) { physicalFailure = error; throw error } }
    async function cohort(target) {
      const page = await read(CAREERS); target.careers = { url: CAREERS, ...page }; const identity = careers(page.text); target.careers.model = identity
      const api = await read(BOARD); target.board = { url: BOARD, ...api }; const parsed = board(api.text); target.board.model = parsed.data
      target.careers.unlistedCorporateRoleURLs = identity.roleURLs.filter(url => !parsed.rows.some(r => r.raw.jobUrl === url))
      const details = new Map(), india = parsed.rows.filter(r => r.india)
      for (const record of india.slice(0, 24)) {
        io.allowNativeDetail(record.raw.jobUrl); const response = await read(record.raw.jobUrl), packet = { url: record.raw.jobUrl, jobId: record.raw.id, ...response }; target.details.push(packet)
        try { const model = detail(response.text, record); io.check(); packet.model = { application: model.app, schema: model.schema }; details.set(record.raw.id, model) }
        catch (error) { io.check(); packet.qualificationError = String(error?.message ?? error) }
      }
      if (india.length > 24) audit.holds.push({ reason: 'bounded India detail cohort', observed: india.length, inspected: 24 })
      io.check(); return { careers: identity, board: parsed, details }
    }
  } catch (error) {
    caller?.throwIfAborted(); if (!physicalFailure) { check(); io?.check() }
    audit.transport = io?.stats() ?? null; decorate(error); throw error
  } finally {
    closeOwned(io, ready || !physicalFailure, caller, decorate)
  }
}
function closeOwned(io, checkCompletion, caller, decorate) {
  try { io?.close({ checkCompletion }) } catch (error) { caller?.throwIfAborted(); decorate(error); throw error } finally { caller?.throwIfAborted() }
}
function documentPathname(pathname) {
  // Classification only: never navigate to, fetch, or execute the attachment.
  let current = pathname
  for (let count = 0; count < 4 && /%[a-f\d]{2}/i.test(current); count++) {
    try { const decoded = decodeURIComponent(current); if (decoded === current) break; current = decoded } catch { break }
  }
  return current
}
function writtenAddressMatches(address, expected, evidencedCountries = []) {
  const allowed = new Set(expected ? [expected] : evidencedCountries)
  if (!address || !allowed.size) return true
  for (const postal of address.postalAddress ? [address, address.postalAddress] : [address]) {
    for (const field of ['addressLocality', 'addressRegion', 'streetAddress']) {
      const value = postal[field]
      if (typeof value !== 'string') continue
      // A separate written address component can state a country. City words,
      // ordinary names such as Japan Nagar, and two-letter state codes cannot.
      const components = writtenCountryComponents(value)
      for (const component of components.slice(1)) {
        const country = component.length > 3 ? nativeCountryName(component) : null
        if (country && !allowed.has(country)) return false
      }
    }
  }
  return true
}
let addressCountryNames
function countryAddressText(value) {
  return value.normalize('NFKC').replace(/[\u2018\u2019\u02bc]/gu, "'").replace(/\p{Dash_Punctuation}/gu, '-')
    .replace(/[^\S\r\n\u2028\u2029]+/gu, ' ').replace(/[^\S\r\n\u2028\u2029]*([\p{P}\p{S}])[^\S\r\n\u2028\u2029]*/gu, '$1').toLowerCase()
}
function supportedAddressCountries() {
  if (!addressCountryNames) {
    const names = new Map()
    for (let first = 65; first <= 90; first++) for (let last = 65; last <= 90; last++) {
      const country = nativeCountryName(String.fromCharCode(first, last))
      if (country) names.set(countryAddressText(country), country)
    }
    const alternatives = [...names.keys()].sort((a, b) => b.length - a.length).map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    addressCountryNames = { names, pattern: new RegExp(alternatives.join('|'), 'gu') }
  }
  return addressCountryNames
}
function writtenCountryComponents(value) {
  // Match whole supported names before considering punctuation boundaries.
  // Internal apostrophes/hyphens stay in the name, and longer names own their
  // spans (Georgia inside South Georgia is not a second country assertion).
  const text = countryAddressText(value), supported = supportedAddressCountries(), components = [''], seen = new Set()
  for (const match of text.matchAll(supported.pattern)) {
    const start = match.index, end = start + match[0].length, country = supported.names.get(match[0])
    const before = text.slice(Math.max(0, start - 2), start), after = text.slice(end, end + 4)
    const left = start === 0 || /[\p{P}\p{S}\s]$/u.test(before)
    const right = /^[^\S\r\n\u2028\u2029]*(?:$|[\p{P}\p{S}\r\n\u2028\u2029])/u.test(after)
    // Japan-Nagar and Japan's ... remain ordinary joined place/name words.
    if (!left || !right || /^[-']\p{L}/u.test(after) || seen.has(country)) continue
    seen.add(country); components.push(country)
  }
  return components
}
