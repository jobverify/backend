import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual as equal } from 'node:util'
import { parse } from 'acorn'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { readLiteralFlightRecords } from '../../scraper-support/utils/kulaFlight.js'
import { nativeCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { currentAmeyoTransport } from './currentTransport20261117.js'
import { readAmeyoNativeSDK } from './currentNative20261117.js'

const contract = JSON.parse(readFileSync(new URL('./currentEmployerContract20261207.json', import.meta.url)))
const deployment = JSON.parse(readFileSync(new URL('./currentDeployment20261218.json', import.meta.url)))
const knownClientPrograms = [...contract.knownClientPrograms, ...deployment.knownClientPrograms]
const runtimeSkeletons = new Set([contract.runtimeProgramSkeletonSHA256, deployment.runtimeProgramSkeletonSHA256])
const sha = value => createHash('sha256').update(value).digest('hex')
const norm = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const need = (ok, message) => {
  if (!ok) throw Object.assign(Error('Ameyo current recruitment contract: ' + message), {
    abortRetries: true, failureKind: 'parser_or_contract_error', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}
const walk = (node, visit) => {
  if (!node || typeof node !== 'object') return
  visit(node)
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(child => walk(child, visit))
    else if (value && typeof value === 'object') walk(value, visit)
  }
}
const scalar = value => value === null || typeof value === 'string'

function runtimeSkeleton(source) {
  const calls = []
  walk(parse(source, { ecmaVersion: 'latest' }), node => {
    if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression'
      && !node.callee.computed && node.callee.property.name === 'setAttribute'
      && node.arguments[0]?.value === 'data-deployment-id') calls.push(node)
  })
  need(calls.length === 1 && calls[0].arguments.length === 2
    && calls[0].arguments[1].type === 'Literal' && typeof calls[0].arguments[1].value === 'string', 'reviewed runtime telemetry literal profile')
  const node = calls[0].arguments[1]
  return sha(source.slice(0, node.start) + JSON.stringify(contract.runtimePlaceholder) + source.slice(node.end))
}

// The visible reader scans stylesheet text conservatively. Preserve every real
// published stylesheet, including styles under visually hidden ancestors; only
// mask stylesheet-looking text that is not an active original HTML carrier.
// This projection never changes the retained originals or executable/Flight reads.
function visibleAuthority(html) {
  const raw = readNativeDocument(html, { sourceRanges: true }), styles = new Map()
  const inspect = (node, template = false, foreign = false) => {
    foreign ||= ['svg', 'math'].includes(node.tag)
    template ||= node.tag === 'template' && !foreign
    if (node.tag === 'style' && !template && ['', 'text/css'].includes(node.attrs.type ?? '')) styles.set(node.sourceStart, node)
    for (const child of node.children) if (typeof child !== 'string') inspect(child, template, foreign)
  }
  inspect(raw.nodes(node => node.tag === 'root')[0])
  const projected = html.replace(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi, (all, css, offset) => {
    if (styles.has(offset)) {
      need(styles.get(offset).raw === css, 'unqualified original published stylesheet carrier')
      return all
    }
    const start = all.indexOf('>') + 1
    return all.slice(0, start) + ' '.repeat(css.length) + all.slice(start + css.length)
  })
  // Reapply all original active rules as well: an inert literal must never
  // shadow a later real stylesheet in the conservative regex projection.
  const publishedRules = [...styles.values()].map(node => '<style>' + node.raw + '</style>').join('')
  return readVisibleNativeDocument(projected + publishedRules, { strict: true })
}

function authority(productHTML, careersHTML) {
  const doc = readNativeDocument(productHTML), page = readNativeDocument(careersHTML), visible = visibleAuthority(productHTML)
  need(equal(activeHead(productHTML).titles, ['Ameyo Contact Center by Exotel'])
    && visible.nodes(node => node.tag === 'a' && node.attrs.href === '/about-us/careers/' && visible.text(node) === 'Careers').length > 0,
  'official visible Ameyo product to employer careers handoff')
  need(equal(activeHead(careersHTML).titles, ['Careers | Exotel']), 'employer careers title')
  // Hidden elements still affect URL resolution and execute scripts. Only
  // actual template contents are inert here; visual visibility is not enough.
  for (const document of [doc, page]) {
    const inspect = (node, foreign = false) => {
      if (node.tag === 'template') return
      const foreignContext = foreign || ['svg', 'math'].includes(node.tag)
      need(node.tag !== 'base', 'unreviewed base URL')
      need(node.tag !== 'script' || !node.inert, 'unreviewed hidden executable declaration')
      if (node.tag === 'script' && Object.hasOwn(node.attrs, 'src')) {
        need(!foreignContext && node.attrs.src.length > 0
          && ['', 'text/javascript', 'application/javascript'].includes(node.attrs.type ?? '')
          && Object.keys(node.attrs).every(key => ['src', 'type', 'async', 'nomodule', 'id'].includes(key))
          && (!Object.hasOwn(node.attrs, 'nomodule') || new URL(node.attrs.src, contract.careers).pathname.endsWith('/03~yq9q893hmn.js')),
        'declared client must retain its reviewed active HTML executable context')
      } else if (node.tag === 'script') {
        if (node.attrs.type === 'application/ld+json') {
          try { JSON.parse(node.raw) } catch { need(false, 'invalid non-executable native JSON metadata') }
        } else {
          need(!foreignContext && ['', 'text/javascript', 'application/javascript'].includes(node.attrs.type ?? '')
            && Object.keys(node.attrs).every(key => key === 'type'),
          'native inline authority must retain its reviewed active HTML executable context')
        }
      }
      for (const child of node.children) if (typeof child !== 'string') inspect(child, foreignContext)
    }
    inspect(document.nodes(node => node.tag === 'root')[0])
  }
  const product = readLiteralFlightRecords(productHTML), records = readLiteralFlightRecords(careersHTML)
  const productBuild = product.get('0')?.value?.b, careersBuild = records.get('0')?.value?.b
  // The archived November 17 pair predates Flight build IDs. Only that
  // previously reviewed exact pair is admitted without a deployment binding.
  const legacy = productBuild === undefined && careersBuild === undefined
    && sha(productHTML) === contract.legacyCorporatePairWithoutBuildId.productSHA256
    && sha(careersHTML) === contract.legacyCorporatePairWithoutBuildId.careersSHA256
  need(legacy || typeof productBuild === 'string' && productBuild.length > 0 && careersBuild === productBuild, 'coherent corporate deployment profile')
  const build = productBuild ?? 'reviewed-legacy-20261117'
  const modules = [...records].filter(([, record]) => record.raw.startsWith('I') && JSON.parse(record.raw.slice(1))[0] === contract.activeModule)
  need(modules.length === 1, 'unique active Recruiterbox module declaration')
  const references = []
  const inspect = value => {
    if (!value || typeof value !== 'object') return
    if (Array.isArray(value) && value[0] === '$' && value[1] === '$L' + modules[0][0]) references.push(value[3])
    Object.values(value).forEach(inspect)
  }
  for (const record of records.values()) inspect(record.value)
  need(references.length === 1 && equal(references[0], { id: contract.widget }), 'active native tenant handoff')
  const scripts = page.nodes(node => node.tag === 'script' && node.attrs.src).map(node => new URL(node.attrs.src, contract.careers).href)
  need(scripts.length > 0 && scripts.length <= 24 && new Set(scripts).size === scripts.length, 'bounded unique native client declarations')
  need(scripts.every(url => {
    const parsed = new URL(url)
    return parsed.origin === 'https://exotel.com' && /^\/_next\/static\/chunks\/[^/]+\.js$/.test(parsed.pathname)
      && !parsed.hash && [...parsed.searchParams.keys()].every(key => key === 'dpl')
  }), 'same-origin corporate client declarations profile')
  return { build, scripts }
}

function knownProgram(packet) {
  if (knownClientPrograms.some(program => program.sha256 === packet.bodySHA256 && program.bytes === packet.bodyBytes)) return
  need(new URL(packet.url).pathname.split('/').at(-1).startsWith('turbopack-')
    && runtimeSkeletons.has(runtimeSkeleton(packet.text)), 'whole reviewed recruitment client program profile changed')
}

function workplace(row) {
  need(row.location && ['city', 'state', 'country'].every(key => scalar(row.location[key])), 'typed own native workplace')
  const { city, state, country: rawCountry } = row.location
  const declared = nativeCountryName(rawCountry)
  // Only role-owned onsite locations are inputs; never sales markets,
  // applicant addresses, phone defaults, or corporate office addresses.
  const parts = typeof city === 'string' ? city.split('/').map(norm) : []
  const cities = parts.map(part => {
    const segments = part.split(',').map(norm)
    const match = Object.entries(contract.geography).find(([, geography]) => geography.aliases.some(alias => alias.toLowerCase() === segments[0].toLowerCase()))
    if (!match) return null
    const [canonical, geography] = match
    if (segments.length > 3 || segments[1] && segments[1].toLowerCase() !== geography.state.toLowerCase()
      || segments[2] && nativeCountryName(segments[2]) !== 'India'
      || norm(state) && norm(state).toLowerCase() !== geography.state.toLowerCase()) return null
    return { canonical, ...geography }
  })
  const specificIndia = cities.length > 0 && cities.every(Boolean)
  need(!(declared && declared !== 'India' && specificIndia && row.allows_remote === false), 'declared country conflicts with own onsite workplace')
  if (declared) return { country: declared, evidence: { kind: 'own-native-declared-country', raw: rawCountry } }
  if (norm(rawCountry) || !specificIndia || row.allows_remote !== false || row.remote_options !== 'does_not_allow_remote') return null
  return { country: 'India', evidence: {
    kind: 'own-native-onsite-workplaces-with-primary-geography', rawLocation: row.location,
    cities: cities.map(city => city.canonical), sources: [...new Set(cities.map(city => city.source))],
  } }
}

// Finite authored rich-text profile observed in the current and retained prior
// native inventories. No images, attachments, classes, event handlers, arbitrary
// CSS or custom attributes can silently acquire complete-criteria authority.
const criteriaTags = new Set(['p', 'strong', 'em', 'ul', 'ol', 'li', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'span', 'div', 'a', 'table', 'colgroup', 'col', 'tbody', 'tr', 'td'])
const criteriaAttributes = new Set([
  'p dir=ltr', 'p role=presentation', 'li dir=ltr', 'li aria-level=1', 'li aria-level=2', 'li role=presentation',
  'li style=font-weight: 400;', 'li style=font-weight: bold;', 'ul dir=ltr',
  'h1 dir=ltr', 'h2 dir=ltr', 'h3 dir=ltr', 'h4 dir=ltr',
  'span style=font-weight: 400;', 'span style=font-family: verdana, sans-serif;',
  'span style=color: #231f20; font-family: verdana, sans-serif;', 'span style=color: #000000; font-family: verdana, sans-serif;',
  'span style=text-decoration: underline;',
  'a href=https://2019.exotel.com/', 'a href=https://2018.exotel.com/', 'a href=https://support.exotel.in/support/home',
  'a target=_blank', 'a rel=noopener',
  'a data-saferedirecturl=https://www.google.com/url?q=https://2019.exotel.com/&source=gmail&ust=1792479096926000&usg=AOvVaw3Pcts6CI8MiUXffUz7AHZ6',
  'table dir=ltr', 'table style=width: 100.971%; height: 310px;', 'table border=1', 'table cellspacing=0',
  'table cellpadding=0', 'table data-sheets-root=1', 'table data-sheets-baot=1',
  'col style=width: 32.7391%;', 'col width=222', 'col style=width: 57.3744%;', 'col width=848',
  'col style=width: 9.88655%;', 'col width=141',
])
function readableCriteria(html) {
  const raw = readNativeDocument(html), root = raw.nodes(node => node.tag === 'root')[0]
  const readable = node => typeof node === 'string' || !node.inert && criteriaTags.has(node.tag)
    && Object.entries(node.attrs).every(([name, value]) => criteriaAttributes.has(node.tag + ' ' + name + '=' + value))
    && node.children.every(readable)
  if (!root.children.every(readable)) return false
  const visible = readVisibleNativeDocument(html, { strict: true })
  return visible.text(visible.nodes(node => node.tag === 'root')[0]) === raw.text(root)
}

function validateCriteria(row) {
  need(row?.company_name === contract.nativeEmployer, 'bound native hiring employer')
  need((extractActiveDescription(row.description)?.length || 0) >= 100, 'complete published native description criteria')
  need(Array.isArray(row.application_fields) && row.application_fields.length > 0 && row.application_fields.length <= 60, 'bounded full native application fields')
  need(row.application_fields.every(field => field && typeof field === 'object' && contract.applicationFieldTypes.includes(field.field_type)
    && typeof field.label === 'string' && norm(field.label)), 'reviewed native application field model')
  need(!Object.hasOwn(row, 'application_acknowledgement_enabled') || typeof row.application_acknowledgement_enabled === 'boolean', 'native application acknowledgement')
  return readableCriteria(row.description)
}

export async function runCurrentAmeyo(options = {}) {
  options.signal?.throwIfAborted()
  need(options.maxJobs == null || Number.isSafeInteger(options.maxJobs) && options.maxJobs >= 0, 'valid caller output cap')
  const allowed = new Set([contract.primary, contract.product, contract.careers, contract.sdkURL, contract.rendererURL, contract.inventoryURL])
  const io = currentAmeyoTransport({ ...options, allowedURL: url => allowed.has(url) })
  const now = new Date().toISOString()
  const corporate = async () => {
    need((await io.read(contract.primary)).status === 301, 'original Ameyo corporate redirect handoff')
    const product = await io.read(contract.product), careers = await io.read(contract.careers)
    return authority(product.text, careers.text)
  }
  const readInventory = async sdk => {
    const fullRows = (await io.read(contract.inventoryURL, 'json')).value
    need(Array.isArray(fullRows) && fullRows.length === sdk.metadata.length, 'complete native published inventory count')
    const metadata = fullRows.map(row => {
      need(row && typeof row === 'object', 'native inventory row')
      return Object.fromEntries(Object.entries(row).filter(([key]) => !['description', 'application_fields', 'application_acknowledgement_enabled'].includes(key)))
    })
    need(equal(metadata, sdk.metadata), 'entire declared SDK/API native metadata binding')
    const criteriaHolds = fullRows.filter(row => !validateCriteria(row)).map(row => ({ id: row.id, reason: 'unread-native-criteria-format-or-media', nativeRecord: row }))
    return { ...sdk, fullRows, criteriaHolds }
  }
  const readSDK = async () => readAmeyoNativeSDK((await io.read(contract.sdkURL, 'js')).text,
    { sdkAPI: { programSkeletonSHA256: contract.sdkProgramSkeletonSHA256 } })
  const round = async () => {
    const declaration = await corporate()
    for (const url of declaration.scripts) allowed.add(url)
    for (const url of declaration.scripts) knownProgram(await io.read(url, 'js'))
    const sdk = await readSDK(), renderer = await io.read(contract.rendererURL, 'js')
    need(renderer.bodySHA256 === contract.rendererSHA256, 'whole native application renderer program profile')
    return { declaration, model: await readInventory(sdk) }
  }
  try {
    const opening = await round(), closing = await round()
    need(equal(opening, closing), 'closing full native criteria/application/group model or deployment changed')
    need(equal(await corporate(), closing.declaration), 'final corporate deployment/handoff profile changed')
    const final = await readInventory(await readSDK())
    need(equal(final, closing.model), 'final native inventory/criteria model changed after closing details')
    io.signal.throwIfAborted()
    const candidates = [], countryHolds = [], exclusions = [], criteriaHolds = opening.model.criteriaHolds
    for (const row of opening.model.fullRows) {
      if (criteriaHolds.some(hold => hold.id === row.id)) continue
      const place = workplace(row)
      if (!place) { countryHolds.push({ id: row.id, reason: 'own-native-workplace-country-unresolved', nativeLocation: row.location }); continue }
      if (place.country !== 'India') { exclusions.push({ id: row.id, reason: 'own-native-declared-foreign-country', country: place.country }); continue }
      // This is the exact reviewed renderer sluggify order.
      const slug = row.title.toLowerCase().replace(/-+/g, '').replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
      const sourceUrl = contract.careers + '#op-' + row.id + '-' + slug
      candidates.push({
        id: String(row.id), jobId: String(row.id), source: contract.source, company: row.company_name,
        legalEmployer: row.company_name, sourceOriginalBrand: contract.originalBrand,
        title: norm(row.title), country: place.country, location: norm(row.location.city), city: norm(row.location.city),
        sourceUrl, applyUrl: sourceUrl, link: sourceUrl, applicationLinkSource: 'reviewed-native-renderer-opening-hash',
        sourceDescription: row.description, jobDescription: row.description,
        postingDate: null, postedAt: null, nativePublicationDate: null, scrapedAt: now,
        sourceNativeListingRecord: row, sourceNativeApplicationFields: row.application_fields,
        sourceCountryEvidence: place.evidence, sourceNativeApplicationSubmitted: false,
        sourceDetailComplete: true, sourceDetailStatus: 'complete', sourceListingComplete: false,
        sourceScopeComplete: false, lifecycleCleanupAllowed: false, publicEligibility: null,
      })
    }
    const jobs = options.maxJobs == null ? candidates : candidates.slice(0, options.maxJobs)
    const complete = countryHolds.length === 0 && criteriaHolds.length === 0 && jobs.length === candidates.length
    for (const job of jobs) job.sourceListingComplete = complete
    attachInventoryEvidence(jobs, { status: complete ? 'complete-inventory' : 'coverage-gap', surface: contract.careers,
      firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false, pagesFetched: io.receipts.length,
      reportedTotal: opening.model.fullRows.length, indiaFacetCount: countryHolds.length || criteriaHolds.length ? null : candidates.length, verifiedAt: now,
      reason: complete ? 'official-employer-delegated-native-board-and-full-criteria-closed' : criteriaHolds.length ? 'unread-native-criteria-format-or-media' : countryHolds.length ? 'own-native-workplace-country-unresolved' : 'caller-output-cap',
    })
    attachSourceObservationEvidence(jobs, { source: 'ameyo', recordKind: 'vacancy-rows', observedRecordCount: opening.model.fullRows.length,
      observedVacancyCount: opening.model.fullRows.length, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
      ...jobs.nativeCollectionEvidence, scope: contract.scope, source: 'ameyo', observedListingCount: opening.model.fullRows.length,
      candidateDetails: opening.model.fullRows.length, extractedDetailJobs: jobs.length, excludedDetailJobs: exclusions.length,
      failures: [...countryHolds, ...criteriaHolds], countryHolds, ...(criteriaHolds.length ? { criteriaHolds } : {}), exclusions, nativeOpeningInventory: opening.model, nativeClosingInventory: closing.model,
      nativeFinalInventory: final, nativeActualEmployers: [...new Set(opening.model.fullRows.map(row => row.company_name))],
      nativeDeclaredIndiaRows: opening.model.fullRows.filter(row => nativeCountryName(row.location.country) === 'India').length,
      nativeCountryUnqualifiedRows: opening.model.fullRows.filter(row => !nativeCountryName(row.location.country)).length,
      nativeDeclaredForeignRows: exclusions.length, nativeFullCriteriaBodiesRetained: true, nativeApplicationFieldsRetained: true,
      listingPaginationComplete: true, closingInventoryMatches: true, closingFullNativeInventoryMatch: true,
      finalCensusAfterClosingDetails: true, publicEligibility: null, applicationVisited: false,
      companyGlobalTotal: null, companyIndiaTotal: null, sourceScopeComplete: false, browserEquivalenceComplete: false,
      lifecycleCleanupAllowed: false, retainedResponses: io.receipts,
    } })
    return jobs
  } finally { io.close() }
}
