import { createHash } from 'node:crypto'
import { parse } from 'acorn'
import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const CAREER_PAGE_URL = 'https://tallysolutions.com/careers/opportunities/'
export const LISTING_URL = 'https://tallysolutions.com/wp-content/themes/tally/api/api-careers-job-listing.php'

const SOURCE = 'tallysolutions'
const SELECTORS = ['companySelector', 'countrySelector', 'departmentSelector']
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

function readCriteria(fragment, doc, card, joinKey) {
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
  return sections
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
      const sections = readCriteria(fragment, doc, card, joinKey)
      return { title, department, team, countryLabel, experienceRequired, sections }
    })
  })
  if (!observed.length || observed.length !== cards.length) throw fail('Vacancy groups could not account for every public card')
  return observed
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
  requestTimeoutMs = 15000 } = {}) {
  const receipts = []
  const transport = { fetchImpl, signal, timeoutMs: requestTimeoutMs }
  const filters = Object.fromEntries(SELECTORS.map(key => [key, requestFilters[key] ?? '']))
  try {
    const home = await readOriginal(CAREER_PAGE_URL, transport, { method: 'GET' }, receipts)
    requireDeclaration(home, filters)
    const fragment = await readOriginal(LISTING_URL, transport,
      { method: 'POST', body: buildListingRequestBody(filters) }, receipts)
    const records = readPublishedCards(fragment)
    // The same publisher lists multiple hiring companies. The cards expose
    // departments and display indexes while employer binding remains open.
    const jobs = attachSourceObservationEvidence([], {
      source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: records.length,
      observedVacancyCount: records.length, sourceScopeComplete: false,
    })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', {
      value: { ...jobs.nativeCollectionEvidence, originalResponses: receipts, observations: records,
        observedIndiaCards: records.filter(record => record.countryLabel === 'India').length,
        sourceScopeComplete: false, lifecycleCleanupAllowed: false },
      configurable: true,
    })
    return attachInventoryEvidence(jobs, {
      status: 'coverage-gap',
      surface: CAREER_PAGE_URL,
      firstParty: true,
      listingComplete: false,
      lifecycleCleanupAllowed: false,
      pagesFetched: receipts.length,
      reason: records.length ? 'mixed-employer-vacancy-cards-without-verified-company-scope' : 'empty-filter-fragment-without-verified-inventory',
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
