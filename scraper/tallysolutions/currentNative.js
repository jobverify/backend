import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { parse } from 'acorn'
import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { CANONICAL_CITIES } from '../../scraper-support/utils/cities.js'
import reviewedEmployers from './reviewedEmployers.json' with { type: 'json' }

export const CAREER_PAGE_URL = 'https://tallysolutions.com/careers/opportunities/'
export const LISTING_URL = 'https://tallysolutions.com/wp-content/themes/tally/api/api-careers-job-listing.php'

const SOURCE = 'tallysolutions'
const SELECTORS = ['companySelector', 'countrySelector', 'departmentSelector']
const TALLY_SELECTOR = 'tally-solutions'
const EDUCATION_SELECTOR = 'tally-education'
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'
export const buildListingRequestBody = ({
  companySelector = '',
  countrySelector = '',
  departmentSelector = '',
} = {}) => new URLSearchParams({ companySelector, countrySelector, departmentSelector }).toString()

const fail = (message, fields) => Object.assign(new Error('Tally Solutions careers: ' + message), {
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  failureKind: 'coverage_gap',
  softFailure: true,
  abortRetries: true,
  ...fields,
})
const one = (items, label) => {
  if (items.length !== 1) throw fail('Expected exactly one ' + label)
  return items[0]
}
const classes = (doc, name, node) => doc.nodes(item => doc.hasClass(item, name), node)
const literal = (node, value) => node?.type === 'Literal' && node.value === value
const identifier = (node, value) => node?.type === 'Identifier' && node.name === value
const member = (node, key) => node?.type === 'MemberExpression' && !node.computed && identifier(node.property, key)
const variable = (body, name) => one(body.flatMap(node => node.type === 'VariableDeclaration'
  ? node.declarations.filter(decl => identifier(decl.id, name)) : []), name + ' declaration').init
const jquery = (node, selector) => node?.type === 'CallExpression' && identifier(node.callee, '$')
  && node.arguments.length === 1 && literal(node.arguments[0], selector)

function declaresRoleDialog(statements) {
  const handlers = statements.map(node => node.expression).filter(call => call?.type === 'CallExpression'
    && member(call.callee, 'on') && jquery(call.callee.object, 'body') && literal(call.arguments[0], 'click')
    && literal(call.arguments[1], '.applyNowBtn') && call.arguments[2]?.type === 'FunctionExpression')
  if (handlers.length !== 1) return false
  const [binding, display] = handlers[0].arguments[2].body.body
  const id = binding?.declarations?.[0]
  const readId = id?.init
  const show = display?.expression
  const selector = show?.callee?.object
  const target = selector?.arguments?.[0]
  return identifier(id?.id, 'popupID') && member(readId?.callee, 'attr')
    && readId.callee.object?.callee?.name === '$' && readId.callee.object.arguments?.[0]?.type === 'ThisExpression'
    && literal(readId.arguments[0], 'data-id') && member(show?.callee, 'modal')
    && identifier(selector?.callee, '$') && target?.type === 'BinaryExpression' && target.operator === '+'
    && literal(target.left, '.applyPopup') && identifier(target.right, 'popupID') && literal(show.arguments[0], 'show')
}

function requireDeclaration(html, filters) {
  const doc = readNativeDocument(html)
  one(doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'
    && node.attrs.href === CAREER_PAGE_URL), 'canonical Careers link')
  one(doc.nodes(node => node.attrs.id === 'careersList'), 'careers listing container')
  const program = one(doc.nodes(node => node.tag === 'script' && !node.attrs.src
    && (!node.attrs.type || /^(?:text|application)\/javascript$/i.test(node.attrs.type))
    && node.raw?.includes(LISTING_URL)), 'inline vacancy program')
  let statements
  try { statements = parse(program.raw, { ecmaVersion: 'latest' }).body } catch (cause) {
    throw fail('Published vacancy declaration changed', { cause })
  }
  const ready = one(statements.map(node => node.expression).filter(call => call?.type === 'CallExpression'
    && member(call.callee, 'ready') && identifier(call.callee.object?.callee, '$')
    && identifier(call.callee.object.arguments?.[0], 'document')), 'Careers ready callback')
  const top = ready.arguments[0]?.body?.body ?? []
  const loader = one(top.filter(node => node.type === 'FunctionDeclaration'
    && identifier(node.id, 'loadCareersPageData')), 'vacancy query declaration')
  const code = loader.body.body
  const data = variable(code, 'data')
  const authority = variable(code, 'ajaxurl')
  const post = one(code.map(node => node.expression).filter(call => call?.type === 'CallExpression'
    && member(call.callee, 'post') && identifier(call.callee.object, '$')), 'public vacancy POST')
  if (!literal(authority, LISTING_URL) || data.type !== 'ObjectExpression'
    || data.properties.length !== SELECTORS.length || post.arguments.length !== 3
    || !identifier(post.arguments[0], 'ajaxurl') || !identifier(post.arguments[1], 'data')
    || !['FunctionExpression', 'ArrowFunctionExpression'].includes(post.arguments[2].type)) {
    throw fail('Public vacancy request declaration changed')
  }
  const callback = post.arguments[2]
  const response = callback.params[0]
  const statementsInCallback = callback.body.body?.flatMap(node => node.type === 'IfStatement'
    ? node.consequent.body ?? [] : [node]) ?? []
  const decoded = variable(statementsInCallback, 'result')
  const rendered = one(statementsInCallback.map(node => node.expression).filter(call => call?.type === 'CallExpression'
    && member(call.callee, 'append') && identifier(call.callee.object?.callee, '$')
    && literal(call.callee.object.arguments?.[0], '#careersList')), 'vacancy fragment rendering declaration')
  if (response?.type !== 'Identifier' || decoded?.type !== 'CallExpression' || !member(decoded.callee, 'parse')
    || !identifier(decoded.callee.object, 'JSON') || !identifier(decoded.arguments[0], response.name)
    || !member(rendered.arguments[0], 'creersList') || !identifier(rendered.arguments[0].object, 'result')) {
    throw fail('Public vacancy fragment declaration changed')
  }
  const choices = {}
  for (const key of SELECTORS) {
    const field = one(data.properties.filter(property => !property.computed
      && identifier(property.key, key) && identifier(property.value, key)), key + ' POST field')
    const selection = variable(code, field.key.name)
    if (selection?.type !== 'CallExpression' || !member(selection.callee, 'val')
      || !identifier(selection.callee.object?.callee, '$')
      || !literal(selection.callee.object.arguments?.[0], '#' + key + 'Value')) {
      throw fail('Public vacancy selector binding changed')
    }
    const control = one(doc.nodes(node => node.tag === 'input' && node.attrs.id === key + 'Value'
      && node.attrs.type === 'hidden'), key + ' default selector')
    if ((control.attrs.value ?? '') !== '') throw fail('Public vacancy selector default changed')
    const options = one(doc.nodes(node => node.tag === 'select' && doc.hasClass(node, key)), key + ' choices')
    one(doc.nodes(node => node.tag === 'option' && node.attrs.value === (filters[key] ?? ''), options),
      key + ' requested choice')
    choices[key] = doc.nodes(node => node.tag === 'option', options)
      .map(node => ({ value: node.attrs.value, label: doc.text(node) }))
  }
  const hasChoice = (key, value, label) => choices[key].filter(option => option.value === value).length === 1
    && choices[key].some(option => option.value === value && option.label === label)
  const countLabels = classes(doc, 'roboto-medium').filter(node => node.tag === 'div')
    .map(node => /^(\d+) jobs? in \d+ countr(?:y|ies) in \d+ compan(?:y|ies)\.?$/i.exec(doc.text(node)))
    .filter(Boolean)
  const publicCount = countLabels.length === 1 ? Number(countLabels[0][1]) : null
  return {
    advertisedPublicCards: Number.isSafeInteger(publicCount) ? publicCount : null,
    publishedCountryLabels: choices.countrySelector.filter(option => option.value).map(option => option.label),
    employerFilter: hasChoice('companySelector', TALLY_SELECTOR, 'Tally Solutions'),
    educationFilter: hasChoice('companySelector', EDUCATION_SELECTOR, 'Tally Education'),
    indiaFilter: hasChoice('countrySelector', 'india', 'India'),
    roleDialog: declaresRoleDialog(top),
    reviewedEmployerLink: doc.nodes(node => node.tag === 'a' && [reviewedEmployers.employerProfile,
      reviewedEmployers.employerProfile + '/'].includes(node.attrs.href)).length > 0,
  }
}

function withoutApplicationFields(node) {
  return {
    ...node,
    children: node.children.filter(child => typeof child === 'string'
      || !['form', 'input', 'button', 'textarea', 'select'].includes(child.tag))
      .map(child => typeof child === 'string' ? child : withoutApplicationFields(child)),
  }
}

function roleInputs(node) {
  if (['template', 'noscript', 'script'].includes(node.tag) || Object.hasOwn(node.attrs, 'disabled')) return []
  if (node.tag === 'input' && node.attrs.name === 'your-role') return [node]
  return node.children.filter(child => typeof child !== 'string').flatMap(roleInputs)
}

function readRoleDetails(fragment, doc, card, joinKey, title) {
  // The employer displays this initially hidden dialog from the card's
  // Apply button. Interpret its existing public role text without running JS.
  const modal = one(card.children.filter(node => typeof node !== 'string' && node.tag === 'div'
    && doc.hasClass(node, 'careerPagePopup') && doc.hasClass(node, 'applyPopup' + joinKey)
    && node.attrs['data-id'] === joinKey), 'card-owned vacancy dialog')
  if (!Number.isInteger(modal.sourceCloseStart) || modal.sourceCloseStart <= modal.sourceOpenEnd) {
    throw fail('Unclosed card-owned vacancy dialog')
  }
  const detail = readNativeDocument(fragment.slice(modal.sourceOpenEnd, modal.sourceCloseStart))
  const left = withoutApplicationFields(one(classes(detail, 'col-lg-8'), 'vacancy dialog description column'))
  const sections = detail.nodes(node => node.tag === 'div'
    && node.children.some(child => typeof child !== 'string' && child.tag === 'h3' && !child.inert), left)
    .map(node => {
      const heading = one(node.children.filter(child => typeof child !== 'string' && child.tag === 'h3'
        && !child.inert), 'role criteria heading')
      const content = node.children.filter(child => typeof child !== 'string'
        && ['p', 'ul', 'ol'].includes(child.tag)).map(child => detail.text(child)).filter(Boolean)
      return { heading: detail.text(heading), content: content.join(' ') }
    })
  if (!sections.some(section => section.heading === 'What You Will Own' && section.content)
    || !sections.some(section => /^(?:Where Your Expertise Meets Our Future|Experience You Should Bring)$/.test(section.heading)
      && section.content)) throw fail('Missing authored vacancy responsibilities or qualifications')
  const forms = detail.nodes(node => node.tag === 'form' && node.attrs.method?.toLowerCase() === 'post'
    && [CAREER_PAGE_URL, new URL(CAREER_PAGE_URL).pathname].includes(node.attrs.action))
  const fields = forms.length === 1 ? roleInputs(forms[0]) : []
  const roleSpecificApplication = fields.length === 1 && fields[0].attrs.type === 'hidden' && fields[0].attrs.value === title
    && detail.nodes(node => node.tag === 'button' && node.attrs.type === 'submit' && !Object.hasOwn(node.attrs, 'disabled'), forms[0]).length === 1
  return { sections, roleSpecificApplication }
}

export function readPublishedCards(body) {
  let packet
  try { packet = JSON.parse(body) } catch { throw fail('Response is missing its JSON vacancy envelope') }
  if (typeof packet?.creersList !== 'string') throw fail('Response is missing its published vacancy fragment')
  const fragment = packet.creersList
  if (!fragment.trim()) return []
  const doc = readNativeDocument(fragment, { sourceRanges: true })
  const groups = classes(doc, 'accordion-item')
  const cards = classes(doc, 'accordion-body')
  const dialogKeys = new Set()
  const observed = groups.flatMap(group => {
    const department = doc.text(one(classes(doc, 'accordion-button', group), 'vacancy group label'))
    return classes(doc, 'accordion-body', group).map(card => {
      const title = doc.text(one(classes(doc, 'roboto-medium', card), 'vacancy card title'))
      const label = doc.text(one(classes(doc, 'text-gray', card), 'vacancy card metadata'))
      const [team, countryLabel, experienceRequired, ...extra] = label.split('|').map(part => part.trim())
      const application = one(classes(doc, 'applyNowBtn', card), 'vacancy card dialog control')
      const joinKey = application.attrs['data-id'] ?? ''
      if (!title || !department || !team || !countryLabel || !experienceRequired || extra.length
        || !/^\d{1,6}$/.test(joinKey) || dialogKeys.has(joinKey) || doc.text(application) !== 'Apply Now') {
        throw fail('Incomplete or ambiguous public vacancy card')
      }
      dialogKeys.add(joinKey)
      const details = readRoleDetails(fragment, doc, card, joinKey, title)
      return { title, department, team, countryLabel, experienceRequired, ...details }
    })
  })
  if (!observed.length || observed.length !== cards.length) throw fail('Vacancy groups could not account for every public card')
  return observed
}

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const roleDigest = ({ title, department, team, countryLabel, experienceRequired, sections }) =>
  digest([title, department, team, countryLabel, experienceRequired, sections])
const listingId = ({ title, department, team, countryLabel, experienceRequired }) =>
  digest([title, department, team, countryLabel, experienceRequired])
const snapshot = records => records.map(record => [roleDigest(record), record.roleSpecificApplication]).sort()

function uniqueIndex(records, keyFor) {
  const index = new Map()
  for (const record of records) {
    const key = keyFor(record)
    index.set(key, index.has(key) ? null : record)
  }
  return index
}

function reconcileFilter(records, roster) {
  const matches = records.map(record => roleDigest(record))
  return new Set(matches).size === matches.length && records.every((record, index) => {
    const original = roster.get(matches[index])
    return original && original.roleSpecificApplication === record.roleSpecificApplication
  }) ? new Set(matches) : null
}

function reviewedEmployer(record, fingerprint, hasPublisherBinding) {
  if (!hasPublisherBinding) return null
  const evidence = reviewedEmployers.publicHiringEvidence.find(entry =>
    Object.hasOwn(entry.roleDigests, record.title) && entry.roleDigests[record.title] === fingerprint)
  return evidence ? { method: 'reviewed-employer-publication', url: evidence.url, reviewedOn: reviewedEmployers.reviewedOn } : null
}

function indiaWorksites(title) {
  const suffix = title.split(' - ').at(-1)
  if (suffix === title) return []
  const locations = suffix.split('/').map(value => {
    const label = value.trim()
    return ['Amritsar', 'Durgapur'].includes(label) ? label : CANONICAL_CITIES[label.toLowerCase()]
  })
  return locations.every(Boolean) ? [...new Set(locations)] : []
}

function toIndiaJob(record, id, employerEvidence, observedAt) {
  const cities = indiaWorksites(record.title)
  const locations = cities.length ? cities.map(city => city + ', India') : ['India']
  const description = record.sections.filter(section => section.content)
    .map(section => [section.heading, section.content].filter(Boolean).join('\n')).join('\n\n')
  const sourceUrl = CAREER_PAGE_URL + '#careersList'
  return {
    source: SOURCE, company: 'Tally Solutions', title: record.title, department: record.department,
    jobId: id, requisitionId: null, nativePostingId: null, country: 'India',
    city: cities.length === 1 ? cities[0] : null, location: locations.join('; '), locations,
    sourceUrl, applyUrl: sourceUrl, link: sourceUrl, applicationUrlIsGeneric: true,
    nativeApplicationTitle: record.title, sourceEmployerEvidence: employerEvidence,
    experienceRequired: record.experienceRequired, sourceExperienceRequired: record.experienceRequired,
    jobDescription: description, sourceDescription: description, nativeRoleCriteria: record.sections,
    postingDate: null, closingDate: null, nativeDateUnknown: true, scrapedAt: observedAt,
    sourceDetailComplete: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  }
}

async function readOriginal(url, { fetchImpl, signal, timeoutMs }, request, receipts) {
  const packet = await boundedDeclaredPublicRead(url, {
    signal,
    timeoutMs,
    request,
    overflowError: fail('Public vacancy response exceeded the input limit'),
    async fetchImpl(url, init) {
      const headers = request.method === 'POST' ? {
        ...init.headers,
        'User-Agent': USER_AGENT,
        Accept: 'application/json,text/javascript,*/*;q=0.01',
        Referer: CAREER_PAGE_URL,
        Origin: new URL(CAREER_PAGE_URL).origin,
      } : init.headers
      const response = await fetchImpl(url, { ...init, headers, credentials: 'omit', cache: 'no-store' })
      const { status, url: responseUrl, headers: originalHeaders } = response
      const type = originalHeaders.get('content-type') ?? ''
      const receipt = { method: request.method, url, responseUrl, status, contentType: type }
      receipts.push(receipt)
      try {
        await requireNativeHttpResponse({ status, url: responseUrl, headers: originalHeaders }, url,
          { context: 'Tally Solutions public vacancy read', signal: init.signal, callerSignal: signal })
        const mime = request.method === 'POST' ? /^(?:application\/json|text\/html)(?:;|$)/i : /^text\/html(?:;|$)/i
        if (!mime.test(type)) throw fail('Public vacancy response MIME changed', { status, responseUrl })
      } catch (error) {
        disposeResponseBody(response, { bestEffort: true }).catch(() => {})
        throw error
      }
      return response
    },
  })
  const bytes = Buffer.from(packet.bodyBase64, 'base64')
  const body = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  Object.assign(receipts.at(-1), { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
  if (/<title[^>]*>\s*(?:just a moment|verify you are human|access denied)\b|<form\b[^>]*\bid=["']challenge-form["']/i.test(body)) {
    throw fail('Public vacancy route returned an access challenge', {
      status: packet.status, responseUrl: packet.url, accessChallenge: true, failureKind: 'blocked_or_access_denied',
    })
  }
  return body
}

export async function readCurrentTallyVacancies({ requestFilters = {}, signal, fetchImpl = fetch,
  requestTimeoutMs = 15000, maxJobs = Infinity } = {}) {
  if (maxJobs !== Infinity && (!Number.isSafeInteger(maxJobs) || maxJobs < 0)) throw RangeError('Invalid Tally Solutions job limit')
  const receipts = []
  const transport = { fetchImpl, signal, timeoutMs: requestTimeoutMs }
  const filters = Object.fromEntries(SELECTORS.map(key => [key, requestFilters[key] ?? '']))
  const unfiltered = Object.values(filters).every(value => value === '')
  const readRoster = async selections => readPublishedCards(await readOriginal(LISTING_URL, transport,
    { method: 'POST', body: buildListingRequestBody(selections) }, receipts))
  try {
    const home = await readOriginal(CAREER_PAGE_URL, transport, { method: 'GET' }, receipts)
    const publisher = requireDeclaration(home, filters)
    const records = await readRoster(filters)
    const scope = {
      tallySolutionsCards: null, tallyEducationCards: null, indiaFilterCards: null,
      indiaCardsOmittedByFilter: null, unmatchedFilters: [],
    }
    const eligible = []
    let qualifiedOtherEmployerIndiaCards = 0
    let configuredIndiaRosterComplete = false
    const candidates = records.filter(record => record.countryLabel === 'India')

    if (unfiltered && (publisher.employerFilter || publisher.educationFilter || publisher.indiaFilter
      || publisher.reviewedEmployerLink && publisher.roleDialog)) {
      const roster = uniqueIndex(records, roleDigest)
      const readScope = async (name, selections) => {
        const rows = await readRoster(selections)
        scope[name] = rows.length
        const matches = reconcileFilter(rows, roster)
        if (!matches) scope.unmatchedFilters.push(name)
        return matches
      }
      const tally = publisher.employerFilter ? await readScope('tallySolutionsCards', { companySelector: TALLY_SELECTOR }) : null
      const education = publisher.educationFilter ? await readScope('tallyEducationCards', { companySelector: EDUCATION_SELECTOR }) : null
      const india = publisher.indiaFilter ? await readScope('indiaFilterCards', { countrySelector: 'india' }) : null
      const employerConflict = Boolean(tally && education && [...tally].some(key => education.has(key)))
      if (employerConflict) scope.unmatchedFilters.push('employerFilterOverlap')
      if (india && [...india].every(key => roster.get(key)?.countryLabel === 'India')) {
        scope.indiaCardsOmittedByFilter = candidates.length - india.size
      }
      const closing = await readRoster(filters)
      const closingPublisher = requireDeclaration(await readOriginal(CAREER_PAGE_URL, transport, { method: 'GET' }, receipts), filters)
      if (!isDeepStrictEqual(snapshot(records), snapshot(closing)) || !isDeepStrictEqual(publisher, closingPublisher)) {
        throw fail('Published vacancy roster or employer controls changed during reconciliation')
      }

      const ids = uniqueIndex(candidates, listingId)
      const observedAt = new Date().toISOString()
      for (const record of candidates) {
        const fingerprint = roleDigest(record)
        const reviewed = reviewedEmployer(record, fingerprint, publisher.reviewedEmployerLink)
        const tallyMatch = tally?.has(fingerprint)
        if (education?.has(fingerprint)) {
          if (!tallyMatch && !reviewed) qualifiedOtherEmployerIndiaCards++
          continue
        }
        const employerEvidence = !employerConflict && tallyMatch
          ? { method: 'publisher-company-filter', url: CAREER_PAGE_URL } : reviewed
        const id = listingId(record)
        if (employerEvidence && publisher.roleDialog && record.roleSpecificApplication && ids.get(id) === record) {
          eligible.push(toIndiaJob(record, id, employerEvidence, observedAt))
        }
      }

      // The country filter can omit roles. Use the two unfiltered snapshots
      // and the publisher's advertised total for inventory completeness.
      const fullRoster = records.length > 0 && publisher.advertisedPublicCards === records.length
        && records.every(record => publisher.publishedCountryLabels.includes(record.countryLabel)
          && roster.get(roleDigest(record)) === record)
      const everyIndiaEmployerVerified = candidates.length === eligible.length + qualifiedOtherEmployerIndiaCards
      if (fullRoster && everyIndiaEmployerVerified && publisher.roleDialog && tally && education
        && scope.indiaCardsOmittedByFilter !== null && !scope.unmatchedFilters.length) {
        for (const [selector, earlier] of [[TALLY_SELECTOR, tally], [EDUCATION_SELECTOR, education]]) {
          const later = reconcileFilter(await readRoster({ companySelector: selector }), roster)
          if (!isDeepStrictEqual(earlier, later)) throw fail('Published employer filter membership changed during reconciliation')
        }
        configuredIndiaRosterComplete = true
      }
    }
    signal?.throwIfAborted()
    const jobs = attachSourceObservationEvidence(eligible.slice(0, maxJobs), {
      source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: records.length,
      observedVacancyCount: records.length, sourceScopeComplete: false,
    })
    const listingComplete = configuredIndiaRosterComplete && jobs.length === eligible.length
    for (const job of jobs) job.sourceListingComplete = listingComplete
    Object.defineProperty(jobs, 'nativeCollectionEvidence', {
      value: { ...jobs.nativeCollectionEvidence, originalResponses: receipts, observations: records,
        advertisedPublicCards: publisher.advertisedPublicCards, configuredIndiaRosterComplete,
        observedIndiaCards: candidates.length, scope, qualifiedOtherEmployerIndiaCards,
        qualifiedTallySolutionsIndiaCards: eligible.length,
        unresolvedIndiaCards: candidates.length - eligible.length - qualifiedOtherEmployerIndiaCards,
        sourceScopeComplete: false, lifecycleCleanupAllowed: false },
      configurable: true,
    })
    return attachInventoryEvidence(jobs, {
      status: listingComplete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
      surface: CAREER_PAGE_URL,
      firstParty: true,
      listingComplete,
      lifecycleCleanupAllowed: false,
      reportedTotal: listingComplete ? jobs.length : null,
      indiaFacetCount: listingComplete ? jobs.length : null,
      pagesFetched: receipts.length,
      reason: listingComplete ? 'The advertised public roster reconciled and every India posting had verified employer attribution.'
        : eligible.length ? 'The returned India postings have role-specific employer and application evidence. Complete configured inventory is unverified for this result.'
          : records.length ? 'mixed-employer-vacancy-cards-without-verified-company-scope' : 'empty-filter-fragment-without-verified-inventory',
      verifiedAt: new Date().toISOString(),
    })
  } catch (error) {
    signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.defineProperty(error, 'nativeCollectionEvidence', { value: { originalResponses: receipts }, configurable: true })
    }
    throw error
  }
}
