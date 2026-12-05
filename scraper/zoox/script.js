import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { document, norm } from '../../scraper-support/shared/rmkNativePairHtml.js'
import { nativeCountryName, nativeLocationCountryName, nativeDate } from '../../scraper-support/shared/nativeJobPosting.js'
import { composeAbortSignals } from '../../scraper-support/utils/fetch.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { isIndiaJob } from '../../scraper-support/utils/indiaLocationFilter.js'
import { extractActiveDescription } from '../../scraper-support/utils/activeNativeHtml.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'zoox'
export const COMPANY = 'Zoox'
export const OFFICIAL_CAREERS_URL = 'https://zoox.com/careers'
export const BOARD_URL = 'https://jobs.lever.co/zoox'
// Historical build retained for compatibility; acquisitions use the current declaration.
export const OFFICIAL_CLIENT_URL = 'https://zoox.com/_next/static/chunks/pages/careers-f5d415fc3e2c5db9.js'
export const API_URL = 'https://api.lever.co/v0/postings/zoox'
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const requireInventory = (condition, reason) => { if (!condition) throw new Error(`Zoox native inventory: ${reason}`) }
const text = value => typeof value === 'string' && value.trim() !== ''
const unbounded = /^(?:remote|global|worldwide|anywhere)$/i
const indiaLabel = label => text(label) && !unbounded.test(norm(label)) && isIndiaJob({ location: norm(label) })
const US_STATE_SUFFIX = /,\s*(?:AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)$/
const locationCountryAlternatives = label => [...new Set([
  nativeLocationCountryName(label), nativeCountryName(label),
  nativeCountryName(/,\s*([A-Z]{2})$/.exec(label)?.[1]),
  /,\s*(?:UK|United Kingdom)$/i.test(label) ? 'United Kingdom' : null,
  US_STATE_SUFFIX.test(label) ? 'United States' : null,
].filter(Boolean))].sort()

const declaredCareersClient = homeDoc => {
  requireInventory(homeDoc.nodes(node => node.tag === 'base' && node.attrs.href).length === 0, 'careers client base declaration changed')
  const candidates = homeDoc.nodes(node => node.tag === 'script' && node.attrs.src).flatMap(node => {
    let url
    try { url = new URL(node.attrs.src, OFFICIAL_CAREERS_URL) } catch { return [] }
    if (!/^\/_next\/static\/chunks\/pages\/careers-[a-f0-9]{16}\.js$/.test(url.pathname)) return []
    requireInventory(url.origin === 'https://zoox.com' && !url.username && !url.password && !url.port && !url.search && !url.hash
      && !Object.hasOwn(node.attrs, 'nomodule') && /^(?:|text\/javascript|application\/javascript)$/i.test(node.attrs.type || ''), 'unbound or nonexecuting careers client declaration')
    return [url.href]
  })
  requireInventory(candidates.length === 1, 'current careers client asset binding changed')
  return candidates[0]
}

const sourceResult = (jobs, audit, inventory) => {
  attachSourceObservationEvidence(jobs, audit)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: structuredClone(audit), configurable: true })
  return attachInventoryEvidence(jobs, { ...inventory, lifecycleCleanupAllowed: false })
}
const proseText = node => !node || node.inactive || /^(?:h[1-6]|script|style)$/.test(node.tag) ? ''
  : node.children.map(child => typeof child === 'string' ? child : proseText(child)).join(' ')
const activeProseContent = value => {
  if (typeof value !== 'string') return null
  const doc = document(value)
  return extractActiveDescription(proseText(doc.root)) ? extractActiveDescription(value) : null
}

const scopeLocations = record => {
  const category = record.categories
  requireInventory(category && typeof category === 'object' && !Array.isArray(category)
    && text(category.location), 'missing primary location')
  requireInventory(record.country == null || typeof record.country === 'string' && /^[A-Z]{2}$/.test(record.country), 'malformed native country')
  const country = nativeCountryName(record.country)
  const primary = norm(category.location)
  const supplied = category.allLocations
  requireInventory(supplied == null || Array.isArray(supplied) && supplied.every(text), 'malformed secondary location inventory')
  requireInventory(!supplied?.length || supplied.map(norm).includes(primary), 'primary location absent from secondary inventory')
  let complete = Boolean(country && supplied?.length)
  const india = [], alternatives = []
  for (const label of [...new Set([primary, ...(supplied || []).map(norm)])]) {
    const countries = locationCountryAlternatives(label)
    const isIndia = indiaLabel(label)
    const explicitIndia = countries.length === 1 && countries[0] === 'India'
    const nativePrimaryIndia = label === primary && country === 'India'
    requireInventory(!(isIndia && countries.length && !countries.includes('India')), 'contradictory native location geography')
    if (label === primary && country) {
      requireInventory(!(isIndia && country !== 'India' && !countries.includes('India'))
        && (!countries.length || countries.includes(country)), 'contradictory primary country/location')
    }
    if (explicitIndia || nativePrimaryIndia) india.push(unbounded.test(label) ? 'Remote, India' : /\bIndia\b/i.test(label) ? label : `${label}, India`)
    if (unbounded.test(label)) complete = false
    else if (label !== primary && !explicitIndia && (!countries.length || countries.includes('India'))) complete = false
    else if (!country && !explicitIndia && (!countries.length || countries.includes('India'))) complete = false
    alternatives.push({ location: label, possibleCountries: countries, nativePrimaryCountry: label === primary ? country : null })
  }
  return { india, complete, alternatives }
}

const validateRecord = (record, identities, checkedAt) => {
  requireInventory(record && UUID.test(record.id) && text(record.text) && !identities.has(record.id), 'invalid or duplicate native identity')
  identities.add(record.id)
  requireInventory(record.hostedUrl === `${BOARD_URL}/${record.id}` && record.applyUrl === `${BOARD_URL}/${record.id}/apply`, 'foreign application identity')
  for (const field of ['status', 'state', 'publicationStatus']) if (Object.hasOwn(record, field)) requireInventory(record[field] === 'published', 'unsupported publication status')
  for (const field of ['isListed', 'isPublished', 'isActive', 'active', 'published']) if (Object.hasOwn(record, field)) requireInventory(record[field] === true, 'unpublished native role')
  if (Object.hasOwn(record, 'closed')) requireInventory(record.closed === false, 'closed native role')
  for (const field of ['publishedAt', 'postedAt', 'firstPublishedAt', 'first_published']) requireInventory(record[field] == null, 'unverified native publication date contract')
  if (record.createdAt != null) requireInventory(Number.isSafeInteger(record.createdAt) && record.createdAt > 0 && record.createdAt <= checkedAt, 'malformed or future native creation date')
  const publication = nativeDate(record.datePosted)
  requireInventory(!publication.iso || Date.parse(publication.iso) <= checkedAt, 'future publication date')
  for (const field of ['description', 'descriptionPlain', 'descriptionBody', 'descriptionBodyPlain', 'opening', 'openingPlain', 'additional', 'additionalPlain', 'salaryDescription', 'salaryDescriptionPlain']) {
    requireInventory(record[field] == null || typeof record[field] === 'string', 'malformed native description field')
  }
  requireInventory(record.lists == null || Array.isArray(record.lists) && record.lists.every(section => section && typeof section === 'object'
    && (section.text == null || typeof section.text === 'string') && (section.content == null || typeof section.content === 'string')), 'malformed native description sections')
  return { record, scope: scopeLocations(record), postingDate: publication.iso }
}

const reconcileBoard = (html, rows) => {
  const doc = document(html)
  for (const tag of ['html', 'body']) {
    const nodes = doc.nodes(node => node.tag === tag)
    requireInventory(nodes.length === 1, 'board page envelope changed'); doc.outer(nodes[0])
  }
  requireInventory(/<title>\s*Zoox\s*<\/title>/.test(html)
    && doc.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:url' && node.attrs.content === BOARD_URL).length === 1,
  'bound Lever board identity changed')
  requireInventory(!doc.nodes(node => node.attrs.rel === 'next' || /pagination|load-more/.test(node.attrs['data-controller'] || '')).length, 'board pagination contract changed')
  const postings = doc.nodes(node => node.tag === 'div' && doc.hasClass(node, 'posting'))
  const ids = new Set()
  for (const node of postings) {
    doc.outer(node)
    const id = node.attrs['data-qa-posting-id'], original = rows.find(row => row.record.id === id)?.record
    requireInventory(UUID.test(id || '') && original && !ids.has(id), 'board and API inventory identities differ')
    ids.add(id)
    const names = doc.nodes(child => child.attrs['data-qa'] === 'posting-name', node)
    const locations = doc.nodes(child => doc.hasClass(child, 'location'), node)
    const links = doc.nodes(child => child.tag === 'a' && doc.hasClass(child, 'posting-title'), node)
    requireInventory(names.length === 1 && doc.text(names[0]) === norm(original.text)
      && locations.length === 1 && doc.text(locations[0]) === (original.categories.allLocations || [original.categories.location]).map(norm).join(' / ')
      && links.length === 1 && links[0].attrs.href === original.hostedUrl, 'board title, location or application identity disagrees with API')
  }
  requireInventory(postings.length === rows.length && ids.size === rows.length, 'board and terminal API inventory counts disagree')
  requireInventory(rows.length > 0, 'empty board needs a verified native empty-state contract')
}

const mapJob = ({ record, scope, postingDate }) => {
  const activeFirst = (...values) => values.map(activeProseContent).find(Boolean) || null
  const body = activeFirst(record.descriptionBodyPlain, record.descriptionBody)
  const combined = activeFirst(record.descriptionPlain, record.description)
  const sections = (record.lists || []).map(section => {
      const content = activeProseContent(section.content)
      return content ? [extractActiveDescription(section.text), content].filter(Boolean).join('\n') : null
    }).filter(Boolean)
  const hasRoleContent = Boolean(body || combined || sections.length)
  const description = hasRoleContent ? [body ? activeFirst(record.openingPlain, record.opening) : null,
    body || combined, ...sections,
    activeFirst(record.additionalPlain, record.additional), activeFirst(record.salaryDescriptionPlain, record.salaryDescription)]
    .filter(Boolean).join('\n\n') || null : null
  const cities = scope.india.map(label => label.replace(/, India$/i, '')).filter(label => !/^(?:India|Remote)$/i.test(label))
  return { title: norm(record.text), company: COMPANY, source: SOURCE, jobId: record.id, sourceNativePostingId: record.id, requisitionId: null,
    sourceUrl: record.hostedUrl, applyUrl: record.applyUrl, link: record.applyUrl,
    country: 'India', location: scope.india.join('; '), locations: scope.india, city: cities.length === 1 ? cities[0] : null,
    department: record.categories.department || record.categories.team || null, employmentType: record.categories.commitment || null,
    remoteStatus: ({ onsite: 'On-site', hybrid: 'Hybrid', remote: 'Remote' })[record.workplaceType] || null,
    postingDate, nativeCreatedAt: record.createdAt ?? null, closingDate: null,
    jobDescription: description, sourceDescription: description, requiredSkills: [],
    experienceRequired: null, minimumQualification: null, preferredQualification: null,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  }
}

export const createZooxScraper = () => ({
  async run({ fetchText, fetchJson, fetchImpl, signal, timeoutMs = 120000, maxPages = 20, maxJobs = Infinity, requestIntervalMs = 1000, onAudit } = {}) {
    requireInventory(Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 300000 && Number.isSafeInteger(maxPages) && maxPages >= 0 && maxPages <= 100
      && (maxJobs === Infinity || Number.isSafeInteger(maxJobs) && maxJobs >= 0) && (onAudit == null || typeof onAudit === 'function'), 'invalid source request budget')
    signal?.throwIfAborted()
    if (maxJobs === 0 || maxPages === 0) return sourceResult([], { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: null, observedVacancyCount: null,
      records: [], sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false },
    { status: 'coverage-gap', surface: OFFICIAL_CAREERS_URL, firstParty: true, listingComplete: false, pagesFetched: 0, reportedTotal: null, indiaFacetCount: null, reason: 'caller-zero-cap;native-inventory-unobserved' })
    const deadline = new AbortController(), combined = composeAbortSignals(signal, deadline.signal)
    const allowed = new Set([OFFICIAL_CAREERS_URL, BOARD_URL, ...Array.from({ length: maxPages }, (_, page) => `${API_URL}?mode=json&skip=${page * 100}&limit=100`)])
    const transport = createBoundedPublicCareerTransport({ source: 'Zoox', allowedURL: (url, method, body) => method === 'GET' && body === undefined && allowed.has(url),
      fetchImpl, fetchText, fetchJson, signal: combined, timeoutMs: Math.min(timeoutMs, 180000), requestIntervalMs })
    const timer = setTimeout(() => deadline.abort(new Error('Zoox source timed out')), timeoutMs)
    let onAbort
    const aborted = new Promise((_, reject) => { onAbort = () => reject(combined.reason); combined.addEventListener('abort', onAbort, { once: true }) })
    try {
      const collect = async () => {
        const getText = async (url, program = false) => { combined.throwIfAborted(); const result = await (program ? transport.fetchScript : transport.fetchText)(url, { signal: combined }); combined.throwIfAborted(); requireInventory(typeof result === 'string', 'source text unavailable'); return result }
        const home = await getText(OFFICIAL_CAREERS_URL)
        requireInventory(/<title[^>]*>Careers at Zoox<\/title>/i.test(home), 'official homepage identity changed')
        const homeDoc = document(home)
        for (const tag of ['html', 'body']) {
          const nodes = homeDoc.nodes(node => node.tag === tag)
          requireInventory(nodes.length === 1, 'current careers envelope changed')
          homeDoc.outer(nodes[0])
        }
        const clientURL = declaredCareersClient(homeDoc)
        allowed.add(clientURL)
        const client = await getText(clientURL, true)
        requireInventory(client.includes('"https://api.lever.co/v0/postings/zoox?limit=999"'), 'official client Lever API binding changed')
        const rows = [], identities = new Set(), checkedAt = Date.now()
        let pagesFetched = 0, terminal = false
        for (let page = 0; page < maxPages; page++) {
          combined.throwIfAborted()
          const response = await transport.fetchJson(`${API_URL}?mode=json&skip=${page * 100}&limit=100`, { signal: combined })
          combined.throwIfAborted()
          requireInventory(Array.isArray(response) && response.length <= 100, 'invalid Lever inventory envelope or pagination')
          pagesFetched++
          rows.push(...response.map(record => validateRecord(record, identities, checkedAt)))
          if (response.length < 100) { terminal = true; break }
        }
        requireInventory(terminal, 'pagination limit leaves incomplete inventory')
        reconcileBoard(await getText(BOARD_URL), rows)
        const indiaRows = rows.filter(row => row.scope.india.length)
        const jobs = indiaRows.slice(0, maxJobs).map(mapJob)
        const scopeComplete = rows.every(row => row.scope.complete), contentComplete = jobs.every(job => job.jobDescription)
        const complete = scopeComplete && contentComplete && jobs.length === indiaRows.length
        for (const job of jobs) job.sourceListingComplete = complete
        const audit = { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: rows.length, observedVacancyCount: rows.length,
          records: structuredClone(rows.map(row => row.record)), countryEvidence: rows.map(({ record, scope }) => ({ sourceNativePostingId: record.id, nativePrimaryCountry: record.country ?? null, locations: scope.alternatives })),
          currentClientURL: clientURL, configuredBoardComplete: complete, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false,
          publisherProgramsExecuted: false, applicationActions: 0 }
        if (onAudit) await onAudit(structuredClone(audit))
        return sourceResult(jobs, audit, { status: complete ? 'complete-inventory' : 'coverage-gap', surface: API_URL,
          firstParty: true, listingComplete: complete, pagesFetched, reportedTotal: rows.length,
          indiaFacetCount: scopeComplete ? indiaRows.length : null, verifiedAt: new Date().toISOString(),
          reason: complete ? 'official-current-declared-client-terminal-lever-pages-and-public-board-reconciled;configured-board-only;company-scope-and-cleanup-held' : !scopeComplete ? 'native-secondary-location-scope-unresolved' : jobs.length !== indiaRows.length ? 'caller-job-cap;native-models-retained' : 'selected-role-description-unavailable',
        })
      }
      return await Promise.race([collect(), aborted])
    } finally { clearTimeout(timer); combined.removeEventListener('abort', onAbort); transport.close() }
  },
})

export const run = async (options = {}) => createZooxScraper().run(options)

const isDirectExecution = process.argv[1]
  ?.replaceAll('\\', '/')
  .endsWith('/scraper/zoox/script.js')

if (isDirectExecution) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
