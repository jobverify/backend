import { isDeepStrictEqual as same } from 'node:util'
import { parse } from 'acorn'
import { readNativeDocument, extractActiveDescription, decodeNativeEntities } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { readNativeStatusTextBlocks } from '../../scraper-support/utils/sourceAvailability.js'
import { nativeDate, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import {
  currentPublicationConfig as config, publicationPage, publicationRole,
  qualifyPublicationPublisher, checkPublicationRow, checkPublicationConstraints,
  createPublicationReader,
} from './currentPublished20261119.js'

const limits = Object.freeze({ defaultTimeout: 1500000, maxTimeout: 1500000, maxRequests: 1100, maxBytes: 200000000 })
const normalize = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const requireCurrent = (condition, message) => {
  if (!condition) throw Object.assign(Error('Tata current collection: ' + message), { abortRetries: true })
}
const accessDenied = error => error?.nativeAccessDenied || [202, 401, 403, 429, 451].includes(error?.status)
const originalNodes = node => [node, ...(node.children || []).filter(child => typeof child !== 'string').flatMap(originalNodes)]
const criteriaProperties = new Set(['qualifications', 'educationRequirements', 'experienceRequirements', 'skills', 'responsibilities', 'eligibilityToWorkRequirement'])
const displayController = `if (self === top) {
  var antiClickjack = document.getElementById("antiClickjack");
  antiClickjack.parentNode.removeChild(antiClickjack);
} else { top.location = self.location; }`
const statementShape = source => JSON.parse(JSON.stringify(parse(source, { ecmaVersion: 'latest' }), (key, value) => ['start', 'end', 'raw'].includes(key) ? undefined : value))
const expectedDisplayController = statementShape(displayController)

function qualifyNativeDisplay(html) {
  const document = readNativeDocument(html, { sourceRanges: true })
  const all = originalNodes(document.nodes(node => node.tag === 'root')[0])
  const styles = all.filter(node => node.attrs.id === 'antiClickjack')
  const controllers = document.nodes(node => node.attrs.id === 'antiClickJackScript')
  requireCurrent(styles.length === 1 && controllers.length === 1, 'native top-level display declaration unavailable')
  const style = styles[0], controller = controllers[0]
  requireCurrent(style.tag === 'style' && style.attrs.type === 'text/css'
    && /^body\s*\{\s*display\s*:\s*none\s*!important\s*;\s*\}$/.test(style.raw.trim())
    && controller.tag === 'script' && !controller.attrs.src
    && same(statementShape(controller.raw), expectedDisplayController)
    && Number.isInteger(style.sourceStart) && Number.isInteger(style.sourceEnd)
    && style.sourceEnd < controller.sourceStart, 'native top-level display controller differs')
  // The exact current controller removes only this style when self === top.
  // This projection models that declared top-level branch without executing JS;
  // the original response and every other stylesheet remain untouched.
  return {
    html: html.slice(0, style.sourceStart) + html.slice(style.sourceEnd),
    evidence: { kind: 'native-top-level-display-controller', condition: 'self === top',
      styleId: style.attrs.id, style: style.raw, controllerId: controller.attrs.id,
      controller: controller.raw, scriptsExecuted: false },
  }
}

function currentDeadline(date, observedAt) {
  const now = new Date(observedAt)
  requireCurrent(Number.isFinite(+now), 'invalid observation clock')
  requireCurrent(date.exact ? Date.parse(date.iso) >= +now : date.exclusive
    ? date.iso.slice(0, 10) > now.toISOString().slice(0, 10)
    : date.iso.slice(0, 10) >= now.toISOString().slice(0, 10), 'native authored application deadline expired')
}

function authoredAuthority(field, job, observedAt) {
  const deadlines = [], statements = [...new Set(readNativeStatusTextBlocks(field).flatMap(block =>
    normalize(block).split(/[.!?](?:\s+|$)/).map(normalize).filter(Boolean)))]
  for (const originalStatement of statements) {
    const statement = originalStatement.replace(/^for this (?:position|role|vacancy|job),\s*/i, '')
    const place = /^(?:(?:the|this)\s+)?(?:work location|workplace|location)(?:\s+for\s+(?:this|the)\s+(?:vacancy|role|position|job))?\s+(?:is|will be)\s+(.+)$/i.exec(statement)
      ?? /^(?:this|the)\s+(?:role|position|job|vacancy)\s+is\s+(?:based\s+in|assigned\s+to)\s+(.+)$/i.exec(statement)
      ?? /^(?:your duty station is|you will be stationed in)\s+(.+)$/i.exec(statement)
    if (place) {
      const country = nativeLocationCountryName(place[1])
      requireCurrent(country ? country === 'India' : job.sourceNativeCountryAddresses.some(address =>
        normalize(address.city).toLowerCase() === normalize(place[1]).toLowerCase()), 'native authored workplace conflicts with the qualified India workplace')
    }
    const employer = /^(?:(?:your employer|your employing company)\s+will be|(?:the\s+)?(?:hiring|employing) entity(?:\s+for\s+(?:this|the)\s+(?:role|position|vacancy|job))?\s+is|you will be working for|the successful candidate will work for)\s+(.+)$/i.exec(statement)
    if (employer) requireCurrent(config.employers.some(value => value.toLowerCase() === normalize(employer[1]).toLowerCase()), 'native authored hiring employer conflict')
    const closing = [
      /^(?:the\s+)?(?:application deadline|closing date(?:\s+for\s+this\s+(?:role|position|vacancy|job))?)\s+is\s+(.+)$/i,
      /^(?:(?:your|all)\s+)?applications?\s+(?:close\s+on|must\s+(?:be\s+received|arrive|reach\s+us)\s+(?:by|no\s+later\s+than)|(?:will\s+be\s+)?(?:accepted\s+until|considered\s+through))\s+(.+)$/i,
      /^we\s+accept\s+applications\s+(?:through|until|before)\s+(.+)$/i,
      /^(?:please\s+)?apply\s+(?:on\s+or\s+before|no\s+later\s+than|by|before)\s+(.+)$/i,
      /^(?:please\s+)?(?:submit|send)\s+(?:your\s+)?(?:cv|r[eé]sum[eé]|curriculum vitae)\s+(?:by|no\s+later\s+than|before|on\s+or\s+before)\s+(.+)$/i,
      /^(?:all\s+)?(?:r[eé]sum[eé]s?|curricula vitae)\s+(?:must|should)\s+(?:be\s+received|reach\s+us)\s+by\s+(.+)$/i,
    ].map(pattern => pattern.exec(statement)).find(Boolean)
    if (closing) {
      const raw = normalize(closing[1]), longDate = /^(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})$/i.exec(raw)
      const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
      const value = longDate ? `${longDate[3]}-${String(months.indexOf(longDate[2].toLowerCase()) + 1).padStart(2, '0')}-${longDate[1].padStart(2, '0')}` : raw
      const parsed = nativeDate(value, { required: true })
      requireCurrent(parsed, 'native authored application deadline is unresolved')
      const prefix = statement.slice(0, statement.length - closing[1].length)
      const date = { ...parsed, raw, statement: originalStatement,
        exclusive: /\bbefore\b/i.test(prefix) && !/on\s+or\s+before/i.test(prefix) }
      currentDeadline(date, observedAt)
      deadlines.push(date)
    }
  }
  const delegatedCriteria = /\b(?:see|refer to|read|download|view)\b[^.!?]{0,100}\b(?:full|complete|additional|mandatory)\s+(?:job\s+description|(?:eligibility\s+)?criteria|requirements|qualifications)\b/i
  const blocks = readNativeStatusTextBlocks(field)
  const linked = originalNodes(field).filter(node => ['p', 'li', 'div', 'section', 'a'].includes(node.tag))
    .some(node => delegatedCriteria.test(readNativeStatusTextBlocks(node).join(' '))
      && originalNodes(node).some(child => child.tag === 'a' && child.attrs.href))
  requireCurrent(!linked && !blocks.some(block => delegatedCriteria.test(block) && /https?:\/\//i.test(block)), 'native description delegates required criteria to an uncollected document')
  return { statements, deadlines }
}

// A template's company biography alone does not supply role criteria. Preserve
// the entire authored field, including empty optional headings, but require an
// actual role-specific section. No criterion is inferred from the title.
export function completePublicationRole(html, row, options = {}) {
  const job = publicationRole(html, row, options)
  requireCurrent(extractActiveDescription(job.sourceDescription), 'full native criteria unavailable')
  const display = qualifyNativeDisplay(html)
  const document = readNativeDocument(html), visible = readVisibleNativeDocument(display.html, { strict: true })
  const fields = visible.nodes(node => node.attrs.itemprop === 'description')
  requireCurrent(fields.length === 1 && visible.text(fields[0]) === job.sourceDescription, 'native criteria visibility is unresolved')
  const field = document.nodes(node => node.attrs.itemprop === 'description')[0]
  requireCurrent(field, 'active native criteria field unavailable')
  const rawFields = originalNodes(field)
  requireCurrent(!rawFields.some(node => node.inert || ['script', 'iframe', 'object', 'template'].includes(node.tag)), 'native criteria contains an unqualified inactive or delegated scope')
  const sections = []
  let current = { heading: null, text: '' }
  sections.push(current)
  const walk = node => {
    if (typeof node === 'string') { current.text += ' ' + node; return }
    if (node.inert || node.tag === 'script') return
    if (/^h[1-6]$/.test(node.tag)) {
      current = { heading: document.text(node), text: '' }
      sections.push(current)
      return
    }
    for (const child of node.children) walk(child)
  }
  walk(field)
  for (const section of sections) section.text = normalize(decodeNativeEntities(section.text))
  // Current native descriptions also nest punctuated h4 headings beneath h3
  // role labels. The authored heading and complete text remain unchanged.
  requireCurrent(sections.some(section => /^(?:Purpose\s*&\s*Scope of Position|Experience|Qualification|Key Responsibilities|Competencies)\s*:?$/i.test(section.heading || '')
    && extractActiveDescription(section.text)), 'native role-specific criteria unavailable beyond the company biography')
  // Typed criteria outside the captured description cannot silently disappear.
  const outside = originalNodes(document.nodes(node => node.tag === 'root')[0])
    .filter(node => (node.attrs.itemprop ?? '').split(/\s+/).some(property => criteriaProperties.has(property)) && !rawFields.includes(node))
  requireCurrent(outside.length === 0, 'additional typed criteria outside the full native description need collection')
  const authority = authoredAuthority(field, job, options.observedAt ?? new Date().toISOString())
  return {
    ...job,
    sourceNativeFullCriteria: job.sourceDescription,
    sourceNativeCriteriaSections: sections,
    sourceNativeAuthoredAuthority: authority,
    sourceDetailComplete: true,
    sourceDetailStatus: 'complete',
    sourceDetailFailureKind: null,
    sourceCriteriaStatus: 'complete-published-native-criteria',
    sourceHiddenCriteriaUnreviewed: false,
    sourceNativeDisplayQualification: display.evidence,
    sourceNativeApplication: { ...job.sourceNativeApplication, publicRoleLinkQualified: true },
    // The closing proof is listing membership, not a second complete role read.
    sourceDetailClosingQualified: false,
    detailClosingQualified: false,
  }
}

const membership = row => ({
  id: row.id, title: row.title, url: row.url, locations: row.locations,
  country: row.country, foreign: row.foreign, countryConflict: row.countryConflict,
  nativeListingDate: row.nativeListingDate, originalText: row.originalText,
  nativePublisherNamespace: row.nativePublisherNamespace ?? null,
})

export async function runCurrentCollection(options = {}) {
  options.signal?.throwIfAborted()
  requireCurrent(!options.fetchText && !options.fetchJson, 'metadata-free native positives are unqualified')
  const allowed = new Set([config.corporate, config.board])
  const io = createPublicationReader(options, allowed, limits)
  const clock = options.now ?? (() => new Date().toISOString())
  const held = [], excludedKnownBrands = [], pages = [], models = [], qualified = new Map(), attempted = new Set()
  let publisherOpening = null, publisherClosing = null, opening, closing
  const check = () => { options.signal?.throwIfAborted(); io.signal.throwIfAborted() }
  const read = async url => {
    allowed.add(url)
    try { return await io.read(url) }
    catch (error) {
      options.signal?.throwIfAborted()
      if (accessDenied(error)) throw Object.assign(error, { abortRetries: true, nativeAccessDenied: true })
      check()
      throw error
    }
  }
  const captureFailure = (error, detail) => {
    options.signal?.throwIfAborted()
    if (accessDenied(error)) throw error
    check()
    held.push({ ...detail, reason: error.message || String(error), status: error.status ?? null })
  }
  const census = async phase => {
    const inventory = { rows: [], total: null, complete: false, protocol: null }, seen = new Set()
    let url = config.board
    try {
      for (let pageIndex = 0; url && pageIndex < 40; pageIndex++) {
        const offset = Number(new URL(url).searchParams.get('startrow') ?? 0)
        const packet = await read(url)
        const page = publicationPage(packet.text, url, { offset, fragment: url !== config.board, protocol: inventory.protocol })
        if (inventory.total !== null) requireCurrent(page.total === inventory.total, 'native census total changed between pages')
        inventory.total = page.total
        inventory.protocol = page.protocol
        for (const row of page.rows) {
          requireCurrent(!seen.has(row.id), 'duplicate native identity across listing pages')
          seen.add(row.id)
        }
        inventory.rows.push(...page.rows)
        pages.push({ phase, url, offset, reportedTotal: page.total, rowIDs: page.rows.map(row => row.id), sha256: packet.sha256 })
        url = page.nextUrls[0] ?? null
      }
      requireCurrent(!url && inventory.rows.length === inventory.total, 'declared native pagination is incomplete')
      inventory.complete = true
    } catch (error) { captureFailure(error, { stage: phase + '-inventory', url }) }
    return inventory
  }
  try {
    publisherOpening = qualifyPublicationPublisher((await read(config.corporate)).text)
    opening = await census('opening')
    for (const row of opening.rows) {
      check()
      if (row.sourceEmployerScopeUnresolved) {
        // The configured TCE brand uses /job/. The same public search also
        // declares EcoFirst's distinct /ecofirst/ brand, whose current detail
        // pages link its branded search and identify TCE parent/subsidiary
        // provenance. Preserve those rows as explicit scope exclusions; the
        // shared tatacons02 tenant is not a claim about a separate legal entity.
        if (row.nativePublisherNamespace === 'ecofirst'
          && new URL(row.url).origin === new URL(config.board).origin
          && /^\/ecofirst\/job\/[^/]+\/\d+\/$/.test(new URL(row.url).pathname)) {
          excludedKnownBrands.push({ id: row.id, nativePublisherNamespace: 'ecofirst',
            reason: 'explicit-native-brand-outside-configured-Tata-brand-inventory',
            configuredPublisher: config.publisher, nativeBrand: 'Ecofirst', originalRecord: row })
          continue
        }
        held.push({ id: row.id, stage: 'employer-scope', reason: 'native alternate brand namespace lacks Tata Consulting Engineers employer binding', originalRecord: row })
        continue
      }
      if (io.exhausted) {
        held.push({ id: row.id, stage: 'native-detail', reason: 'finite source read/byte budget exhausted before detail', status: null, originalRecord: row })
        continue
      }
      try {
        checkPublicationRow(row, clock())
        attempted.add(row.id)
        const packet = await read(row.url)
        const job = completePublicationRole(packet.text, row, { observedAt: clock() })
        job.scrapedAt = clock()
        models.push({ id: row.id, url: row.url, sha256: packet.sha256, observedAt: packet.startedAt })
        qualified.set(row.id, job)
      } catch (error) { captureFailure(error, { id: row.id, stage: 'native-detail', originalRecord: row }) }
    }
    // Closing membership is collected only after every detail attempt. All
    // pages are requested again from the currently declared native protocol.
    if (!io.exhausted) {
      closing = await census('closing')
      try { publisherClosing = qualifyPublicationPublisher((await read(config.corporate)).text) }
      catch (error) { captureFailure(error, { stage: 'closing-publisher', url: config.corporate }) }
    } else closing = { rows: [], total: null, complete: false, protocol: null }
    const closingById = new Map(closing.rows.map(row => [row.id, row]))
    const openingById = new Map(opening.rows.map(row => [row.id, row]))
    const configuredBinding = publisher => publisher ? {
      corporate: publisher.corporate,
      nativeLinks: publisher.nativeLinks.filter(link => {
        const url = new URL(link.href)
        return url.origin === new URL(config.board).origin && /^\/search\/?$/.test(url.pathname)
      }).map(link => link.href).sort(),
    } : null
    const publisherReconciled = same(configuredBinding(publisherOpening), configuredBinding(publisherClosing))
    if (!publisherReconciled) held.push({ stage: 'publisher-membership', reason: 'current corporate native handoff was not reconciled' })
    for (const row of closing.rows) if (!openingById.has(row.id)) held.push({ id: row.id, stage: 'closing-membership', reason: 'new native role appeared after detail collection', closingRecord: row })
    for (const [id, job] of qualified) {
      const final = closingById.get(id)
      try {
        requireCurrent(final && same(membership(job.sourceNativeRecord), membership(final)), 'native published role changed or disappeared during collection')
        checkPublicationRow(final, clock())
        checkPublicationConstraints([
          ...(job.sourceNativeDates.recognizedPostingFields ?? []).map(date => ({ key: 'datePosted', value: date.raw })),
          ...(job.sourceNativeDates.recognizedExpiryFields ?? []).map(date => ({ key: 'validThrough', value: date.raw })),
        ].filter(property => property.value != null), [], clock())
        for (const date of job.sourceNativeAuthoredAuthority.deadlines) currentDeadline(date, clock())
        Object.assign(job, { sourceClosingQualified: true, publicationClosingQualified: true, sourcePublicationClosingQualified: true,
          sourceNativeClosingRecord: final, sourceNativeMembershipProof: { kind: 'complete-listing-census-after-all-detail-attempts', roleId: id } })
      } catch (error) { qualified.delete(id); captureFailure(error, { id, stage: 'closing-membership', originalRecord: job.sourceNativeRecord, closingRecord: final ?? null }) }
    }
    const nativeMembershipReconciled = opening.complete && closing.complete && opening.total === closing.total
      && same(opening.protocol, closing.protocol) && opening.rows.every(row => same(membership(row), closingById.has(row.id) ? membership(closingById.get(row.id)) : null))
    if (!nativeMembershipReconciled && !held.some(record => /inventory|membership/.test(record.stage))) held.push({ stage: 'inventory-membership', reason: 'complete native opening/closing membership differs' })
    const jobs = [...qualified.values()]
    const limit = Number.isSafeInteger(options.maxJobs) && options.maxJobs >= 0 ? options.maxJobs : jobs.length
    const result = jobs.slice(0, limit)
    if (result.length < jobs.length) held.push({ stage: 'output-limit', reason: 'caller maxJobs omits qualified native roles', omitted: jobs.length - result.length })
    const configuredBrandRoleCount = opening.rows.length - excludedKnownBrands.length
    const complete = nativeMembershipReconciled && publisherReconciled && held.length === 0 && result.length === configuredBrandRoleCount
    for (const job of result) Object.assign(job, { sourceScopeComplete: complete, sourceListingComplete: complete, lifecycleCleanupAllowed: complete })
    const audit = {
      source: config.source, scope: 'current-corporate-declared-public-native-inventory',
      publisherOpening, publisherClosing, publisherReconciled,
      nativeOpeningInventory: opening.rows, nativeClosingInventory: closing.rows,
      nativeReportedSurfaceTotal: opening.total, nativeRoleModels: models, detailAttempts: attempted.size,
      held, excludedKnownBrands, configuredBrandRoleCount, pages, originalResponses: io.receipts,
      listingOpeningPaginationComplete: opening.complete, listingClosingPaginationComplete: closing.complete,
      nativeMembershipReconciled, sourceScopeComplete: complete, sourceListingComplete: complete,
      companyGlobalTotal: complete ? configuredBrandRoleCount : null, companyIndiaTotal: complete ? result.length : null,
      lifecycleCleanupAllowed: complete, applicationsSubmitted: false, applicationExecutionRequired: false,
      detailClosingProof: 'full-native-detail-observation-followed-by-final-listing-membership',
    }
    attachSourceObservationEvidence(result, { source: config.source, recordKind: 'vacancy-rows',
      observedRecordCount: opening.rows.length, observedVacancyCount: opening.rows.length,
      sourceScopeComplete: complete, companyGlobalTotal: audit.companyGlobalTotal, companyIndiaTotal: audit.companyIndiaTotal })
    Object.defineProperty(result, 'nativeCollectionEvidence', { value: audit, configurable: true })
    if (options.onAudit) {
      let listener
      try {
        await Promise.race([Promise.resolve().then(() => options.onAudit(audit)), new Promise((_, reject) => {
          listener = () => reject(io.signal.reason)
          io.signal.addEventListener('abort', listener, { once: true })
          if (io.signal.aborted) listener()
        })])
      } finally { if (listener) io.signal.removeEventListener('abort', listener) }
    }
    check()
    return attachInventoryEvidence(result, { status: complete ? 'complete-inventory' : 'coverage-gap',
      surface: config.board, firstParty: true, pagesFetched: io.receipts.length, listingComplete: complete,
      lifecycleCleanupAllowed: complete, reportedTotal: complete ? opening.total : null,
      indiaFacetCount: complete ? result.length : null, verifiedAt: clock(),
      reason: complete ? 'all-declared-native-roles-have-full-criteria-and-final-membership' : 'current-native-inventory-retains-explicit-role-or-membership-holds' })
  } finally { io.close() }
}
