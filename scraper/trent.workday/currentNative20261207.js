import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {readNativeDocument, decodeNativeEntities, extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {recruitmentMicrodataPostings} from '../../scraper-support/utils/recruitmentMicrodata.js'
import {createCurrentDeclaredNativeRead} from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

export const TRENT_ORIGIN = 'https://careers.trentlimited.com'
export const TRENT_CAREERS = 'https://trentlimited.com/pages/careers'
const HEADERS = ['content-type', 'refresh', 'content-security-policy', 'content-security-policy-report-only',
  'x-content-security-policy', 'x-webkit-csp', 'content-disposition', 'link', 'location',
  'content-location', 'x-content-type-options', 'x-frame-options']
const UUID = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/
const norm = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right)
export const trentDigest = value => createHash('sha256').update(value).digest('hex')
const failure = message => Object.assign(Error('Trent current native: ' + message), {softFailure: true,
  abortRetries: true, failureKind: 'coverage_gap', sourceScopeComplete: false, lifecycleCleanupAllowed: false})
const need = (condition, message) => {if (!condition) throw failure(message)}
const one = (values, label) => {need(values.length === 1, 'missing or ambiguous ' + label);return values[0]}
const all = node => [node, ...node.children.filter(child => typeof child !== 'string').flatMap(all)]
const hasClass = (node, name) => (node.attrs.class ?? '').split(/\s+/).includes(name)
const authoredText = node => typeof node === 'string' ? decodeNativeEntities(node)
  : ['script', 'style'].includes(node.tag) ? '' : node.children.map(authoredText).join(' ')
const literal = (node, depth = 0) => {
  need(depth < 80, 'native literal nesting bound')
  if (node?.type === 'Literal') return node.value
  if (node?.type === 'ArrayExpression') return node.elements.map(child => literal(child, depth + 1))
  need(node?.type === 'ObjectExpression', 'nonliteral native bootstrap')
  const entries = node.properties.map(property => {
    need(property.type === 'Property' && property.kind === 'init' && !property.computed && !property.method,
      'nonliteral native bootstrap property')
    return [property.key.name ?? property.key.value, literal(property.value, depth + 1)]
  })
  need(new Set(entries.map(([key]) => key)).size === entries.length, 'duplicate native bootstrap property')
  return Object.fromEntries(entries)
}
const walkAST = (node, visit, depth = 0) => {
  need(depth < 100, 'native program nesting bound')
  if (!node || typeof node !== 'object') return
  visit(node)
  for (const [key, value] of Object.entries(node)) if (!['start', 'end'].includes(key)) {
    if (Array.isArray(value)) for (const child of value) walkAST(child, visit, depth + 1)
    else if (value && typeof value === 'object') walkAST(value, visit, depth + 1)
  }
}
const member = (node, object, property) => node?.type === 'MemberExpression' && !node.computed
  && node.object?.name === object && node.property?.name === property
const invokeWithSignal = (callback, value, signal) => new Promise((resolve, reject) => {
  const abort = () => reject(signal.reason)
  signal.addEventListener('abort', abort, {once: true})
  Promise.resolve().then(() => {signal.throwIfAborted();return callback(value)}).then(result => {
    signal.removeEventListener('abort', abort)
    try {signal.throwIfAborted();resolve(result)} catch (error) {reject(error)}
  }, error => {signal.removeEventListener('abort', abort);reject(error)})
})
export const trentCriticalHeaders = headers => Object.fromEntries(HEADERS.map(name => [name,
  typeof headers?.get === 'function' ? headers.get(name) : headers?.[name] ?? null]))

// Keep the entire native HTML, including every criterion, owner, resource,
// event, inline program, hidden declaration and application target. Only two
// separately located anonymous UUID literals and bound passive IDs vary.
export function trentNativeDocument(html, {url, headers = {}}) {
  need(new URL(url).origin === TRENT_ORIGIN && typeof html === 'string' && Buffer.byteLength(html) <= 4000000,
    'unqualified native publisher or body')
  const document = readNativeDocument(html), nodes = all(one(document.nodes(node => node.tag === 'root'), 'native root'))
  const replacements = [], csrf = [], tracking = [], initializers = []
  const replace = (start, end, value) => {need(start >= 0 && end > start, 'invalid original native span');replacements.push({start, end, value})}
  const replaceLiteral = (body, node, value) => {
    const at = html.indexOf(body)
    need(at >= 0 && html.indexOf(body, at + body.length) === -1, 'ambiguous original native inline program')
    replace(at + node.start + 1, at + node.end - 1, value)
  }
  for (const script of document.nodes(node => node.tag === 'script' && !Object.hasOwn(node.attrs, 'src')
    && !Object.hasOwn(node.attrs, 'nomodule') && ['', 'text/javascript', 'application/javascript'].includes(node.attrs.type ?? ''))) {
    const body = script.raw ?? ''
    need(body.length <= 200000, 'native inline program size bound')
    let ast
    try {ast = parse(body, {ecmaVersion: 'latest', sourceType: 'script'})}
    catch {throw failure('native inline program syntax changed')}
    for (const statement of ast.body) {
      const expression = statement.expression
      if (expression?.type === 'CallExpression' && member(expression.callee, '$', 'ajaxSetup')) {
        const object = one(expression.arguments, 'anonymous AJAX setup')
        const settings = literal(object)
        const header = one(object.properties.filter(property => (property.key.name ?? property.key.value) === 'headers'), 'AJAX headers')
        const token = one(header.value.properties.filter(property => (property.key.name ?? property.key.value) === 'X-CSRF-Token'), 'anonymous CSRF field')
        need(UUID.test(settings.headers?.['X-CSRF-Token'] ?? '')
          && body.slice(token.value.start, token.value.end) === JSON.stringify(settings.headers['X-CSRF-Token']),
        'anonymous CSRF declaration changed')
        csrf.push({body, node: token.value, value: settings.headers['X-CSRF-Token']})
      }
      if (expression?.type === 'CallExpression' && member(expression.callee, 'j2w', 'init')) {
        initializers.push(literal(one(expression.arguments, 'native account initialization')))
      }
    }
    walkAST(ast, node => {
      if (node.type !== 'VariableDeclarator' || node.id?.name !== 'ctid') return
      need(node.init?.type === 'Literal' && UUID.test(node.init.value ?? '')
        && body.slice(node.init.start, node.init.end) === "'" + node.init.value + "'", 'anonymous tracking declaration changed')
      tracking.push({body, node: node.init, value: node.init.value})
    })
  }
  const csrfField = one(csrf, 'anonymous CSRF literal'), trackingField = one(tracking, 'anonymous tracking literal')
  for (const [field, marker] of [[csrfField, 'CURRENT_ANONYMOUS_CSRF'], [trackingField, 'CURRENT_ANONYMOUS_TRACKING']]) {
    need(html.split(field.value).length === 2, 'unbound anonymous UUID occurrence')
    replaceLiteral(field.body, field.node, marker)
  }
  const bootstrap = one(initializers, 'native account bootstrap')
  need(bootstrap.ssoCompanyId === 'trentlimit' && bootstrap.ssoUrl === 'https://career44.sapsf.com'
    && bootstrap.useSSL === true && bootstrap.isUsingSSL === true && bootstrap.hasATSUserID === false,
  'native account or anonymous state changed')
  const override = one(nodes.filter(node => node.tag === 'script'
    && /^\/js\/override\.js\?locale=en_(?:US|GB)&i=\d{1,10}$/.test(node.attrs.src ?? '')), 'passive override declaration')
  const needle = 'src="' + override.attrs.src.replaceAll('&', '&amp;') + '"', at = html.indexOf(needle)
  need(at >= 0 && html.indexOf(needle, at + needle.length) === -1, 'ambiguous passive override source')
  replace(at + needle.lastIndexOf('=') + 1, at + needle.length - 1, 'CURRENT_PASSIVE_CACHE_ID')
  const parents = new Map()
  for (const node of nodes) for (const child of node.children) if (typeof child !== 'string') parents.set(child, node)
  const frequency = nodes.filter(node => node.tag === 'input' && node.attrs.name === 'frequency')
  need(frequency.length === 0 || frequency.length === 2, 'passive alert control count changed')
  for (const [index, input] of frequency.entries()) {
    const id = input.attrs.id, parent = parents.get(input), labels = nodes.filter(node => node.tag === 'label' && node.attrs.for === id)
    need(/^j_idt\d{1,6}$/.test(id ?? '') && input.attrs.type === 'number' && hasClass(input, 'frequencySpinBtn')
      && parent && hasClass(parent, 'subscribe-frequency-label') && labels.length === 1
      && parents.get(labels[0]) === parent && labels[0].attrs.id === input.attrs['aria-labelledby']
      && nodes.filter(node => node.attrs.id === id).length === 1 && html.split(id).length === 3,
    'passive alert input/label binding changed')
    for (const attribute of ['id', 'for']) {
      const token = attribute + '="' + id + '"', start = html.indexOf(token)
      need(start >= 0 && html.indexOf(token, start + token.length) === -1, 'ambiguous passive alert attribute')
      replace(start + attribute.length + 2, start + attribute.length + 2 + id.length, 'CURRENT_PASSIVE_ALERT_' + index)
    }
  }
  let normalizedHTML = html, last = html.length
  for (const span of replacements.sort((left, right) => right.start - left.start)) {
    need(span.end <= last, 'overlapping native projection spans')
    normalizedHTML = normalizedHTML.slice(0, span.start) + span.value + normalizedHTML.slice(span.end)
    last = span.start
  }
  const model = {url, headerContext: trentCriticalHeaders(headers), bootstrap,
    completeNativeHTMLSHA256: trentDigest(normalizedHTML)}
  return {document, nodes, originalHTML: html, normalizedHTML, model, modelSHA256: trentDigest(JSON.stringify(model)),
    anonymousBindings: {csrfLiteralSHA256: trentDigest(csrfField.value), trackingLiteralSHA256: trentDigest(trackingField.value)}}
}

export function trentCorporateAuthority(html, {url, headers = {}}) {
  const document = readNativeDocument(html)
  const title = norm(decodeNativeEntities(one(document.nodes(node => node.tag === 'title'), 'corporate title').raw))
  const retail = url === 'https://www.westside.com/'
  const canonical = one(document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'corporate canonical')
  need(new URL(canonical.attrs.href, url).href === (retail ? 'https://westside.com/' : url), 'corporate canonical owner changed')
  const links = document.nodes(node => node.tag === 'a' && node.attrs.href).map(node => ({
    href: new URL(node.attrs.href, url).href, text: document.text(node)}))
  const body = one(document.nodes(node => node.tag === 'body'), 'corporate body')
  if (retail) need(title === 'Westside - A Tata Enterprise | Best Online Shopping Site in India'
    && links.some(link => link.href === 'https://trentlimited.com/' && link.text === 'Corporate'), 'Westside corporate delegation changed')
  else need(['https://trentlimited.com/', TRENT_CAREERS].includes(url) && /Trent Limited/.test(title), 'Trent corporate identity changed')
  const hiring = /career|\bjobs?\b|recruit|vacan|employment|hiring|workplace|employer|applications?|candidates?|countries|country|residen/i
  const originalNodes = all(one(document.nodes(node => node.tag === 'root'), 'corporate original root'))
  const headerContext = trentCriticalHeaders(headers)
  let reportOnlyNonceBindings = null
  if (retail) {
    const key = 'content-security-policy-report-only', policy = headerContext[key]
    const declarations = typeof policy === 'string' ? [...policy.matchAll(/'nonce-([^']+)'/g)] : []
    const nonce = one(declarations, 'retail report-only nonce')[1]
    need(/^[a-f\d]{32}$/.test(nonce), 'retail report-only nonce syntax changed')
    const carriers = originalNodes.filter(node => Object.hasOwn(node.attrs, 'nonce'))
    need(carriers.length > 0 && carriers.length <= 128
      && carriers.every(node => ['script', 'style', 'link'].includes(node.tag) && node.attrs.nonce === nonce)
      && html.split('nonce="' + nonce + '"').length - 1 === carriers.length,
    'retail report-only nonce/HTML binding changed')
    reportOnlyNonceBindings = {mode: 'report-only', originalReferenceCount: html.split(nonce).length - 1,
      carriers: carriers.map(node => ({tag: node.tag, attrs: {...node.attrs, nonce: 'CURRENT_RETAIL_REPORT_ONLY_NONCE'}}))}
    headerContext[key] = policy.replace(declarations[0][0], "'nonce-CURRENT_RETAIL_REPORT_ONLY_NONCE'")
  }
  const authority = {url, title, canonical: canonical.attrs.href, headerContext, reportOnlyNonceBindings,
    bodyText: retail ? null : document.text(body),
    recruitingText: document.nodes(node => /^(?:p|h[1-6])$/.test(node.tag) && hiring.test(document.text(node))).map(node => document.text(node)),
    authoredRecruitmentCarriers: originalNodes.filter(node => !['script', 'style', 'root', 'html', 'head', 'body'].includes(node.tag)
      && node.children.some(child => typeof child === 'string' && child.trim())
      && hiring.test(authoredText(node))).map(node => ({originalTree: node, completeAuthoredText: norm(authoredText(node))})),
    links: links.filter(link => hiring.test(link.href + ' ' + link.text)
      || ['https://trentlimited.com/', 'https://www.westside.com/'].includes(link.href))}
  return {document, model: authority, modelSHA256: trentDigest(JSON.stringify(authority))}
}

export function trentRecruitmentAuthority(proof) {
  const hiring = /career|\bjobs?\b|recruit|vacan|employment|hiring|workplace|employer|applications?|candidates?|countries|country|residen/i
  const inline = new Set(['span', 'strong', 'b', 'em', 'i', 'u', 'a', 'small', 'sup', 'sub', 'abbr', 'br', 'code', 'label', 'font', 's'])
  // A carrier includes its inline descendants, including hidden restrictions.
  // Block descendants are independent carriers: an ancestor containing Careers
  // must not pin unrelated financial/store/copyright text elsewhere in it.
  const localTree = node => ({...node, children: node.children.filter(child => typeof child === 'string' || inline.has(child.tag))
    .map(child => typeof child === 'string' ? child : localTree(child))})
  const nodes = all(one(proof.document.nodes(node => node.tag === 'root'), 'corporate authority root'))
  const carriers = nodes.filter(node => !['root', 'html', 'head', 'body', 'script', 'style'].includes(node.tag))
    .map(localTree).filter(node => hiring.test(authoredText(node)))
  const {url, canonical, headerContext, reportOnlyNonceBindings, links} = proof.model
  const model = {url, canonical, headerContext, reportOnlyNonceBindings, links, authoredRecruitmentCarriers: carriers}
  return {model, modelSHA256: trentDigest(JSON.stringify(model))}
}

// The program contract covers executable/resource context, not dated vacancy
// data. The only mutable program literals are typed, bound route IDs, the
// publisher's internal apply ID and the listing's own reported row count.
// Original programs and HTML remain in the physical receipts and role models.
export function trentPublicationProgram(proof, {roleId = null, expectedRowCount = null} = {}) {
  const document = readNativeDocument(proof.normalizedHTML)
  const nodes = all(one(document.nodes(node => node.tag === 'root'), 'program root'))
  const calls = {apply: 0, sso: 0, listing: 0}
  const named = node => node?.type === 'Identifier' ? node.name
    : node?.type === 'MemberExpression' && !node.computed ? named(node.object) + '.' + node.property.name : null
  const field = (object, key) => one(object.properties.filter(property =>
    (property.key.name ?? property.key.value) === key), 'native program field ' + key).value
  const programs = nodes.filter(node => node.tag === 'script').map(script => {
    if (script.attrs.src) return {attrs: script.attrs, external: true}
    const ast = parse(script.raw ?? '', {ecmaVersion: 'latest', sourceType: 'script'})
    walkAST(ast, node => {
      if (node.type !== 'CallExpression') return
      const name = named(node.callee)
      if (!['j2w.Apply.init', 'j2w.SSO.init', 'j2w.SearchResults.init'].includes(name)) return
      const object = one(node.arguments, 'native publication initializer')
      need(object.type === 'ObjectExpression', 'nonliteral publication initializer')
      if (name === 'j2w.SearchResults.init') {
        calls.listing++
        const count = field(object, 'jobRecordsFound')
        need(expectedRowCount !== null && count.type === 'CallExpression' && count.callee.name === 'parseInt'
          && count.arguments.length === 1 && count.arguments[0].type === 'Literal'
          && count.arguments[0].value === String(expectedRowCount), 'native program/listing count disagrees')
        count.arguments[0].value = 'CURRENT_NATIVE_ROW_COUNT'
      } else {
        const settings = literal(object), id = field(object, 'jobID')
        need(roleId !== null && String(settings.jobID) === roleId, 'native program/role route disagrees')
        id.value = 'CURRENT_NATIVE_ROUTE_ID'
        if (name === 'j2w.Apply.init') {
          calls.apply++
          const config = field(object, 'applyWithLinkedIn2Config'), internal = field(config, 'internalId')
          need(typeof internal.value === 'string' && /^\d{1,12}-en_GB$/.test(internal.value), 'native internal apply ID is invalid')
          internal.value = 'CURRENT_NATIVE_INTERNAL_APPLY_ID'
        } else calls.sso++
      }
    })
    const program = JSON.stringify(ast, (key, value) => ['start', 'end', 'raw'].includes(key) ? undefined : value)
    return {attrs: script.attrs, programSHA256: trentDigest(program)}
  })
  need(calls.apply === (roleId === null ? 0 : 1) && calls.sso === (roleId === null ? 0 : 1)
    && calls.listing === (expectedRowCount === null ? 0 : 1), 'native publication initializer count changed')
  const model = {headerContext: proof.model.headerContext, programs,
    styles: nodes.filter(node => node.tag === 'style').map(node => ({attrs: node.attrs, completeCSS: node.raw})),
    resources: nodes.filter(node => node.tag === 'link' && /\bstylesheet\b/.test(node.attrs.rel ?? '')
      || ['base', 'iframe', 'object', 'embed'].includes(node.tag)
      || node.tag === 'meta' && (node.attrs['http-equiv'] ?? '').toLowerCase() === 'refresh').map(node => ({tag: node.tag, attrs: node.attrs})),
    eventHandlers: nodes.flatMap(node => Object.entries(node.attrs).filter(([key]) => /^on/i.test(key))
      .map(([name, value]) => ({tag: node.tag, name, value})))}
  return {model, modelSHA256: trentDigest(JSON.stringify(model))}
}

export function readTrentJobTiles(document) {
  return document.nodes(node => node.tag === 'li' && hasClass(node, 'job-tile')).map(node => {
    const nodes = all(node), ids = (node.attrs.class ?? '').split(/\s+/).filter(value => /^job-id-\d+$/.test(value))
    const id = one(ids, 'tile route identity').slice(7), url = new URL(node.attrs['data-url'], TRENT_ORIGIN).href
    need(new URL(url).origin === TRENT_ORIGIN && /^\d{1,12}$/.test(id)
      && /^\/job\/[^/]+\/\d+\/$/.test(new URL(url).pathname) && !new URL(url).search && !new URL(url).hash
      && new URL(url).pathname.endsWith('/' + id + '/')
      && node.attrs['data-focus-tile'] === '.job-id-' + id, 'tile route coupling changed')
    const anchors = nodes.filter(child => child.tag === 'a' && hasClass(child, 'jobTitle-link'))
    need(anchors.length === 3 && anchors.every(anchor => new URL(anchor.attrs.href, TRENT_ORIGIN).href === url),
      'responsive native title links disagree')
    const title = one([...new Set(anchors.map(anchor => document.text(anchor)))], 'tile title')
    const text = document.text(node), division = /\bDivison (.+?) Title /.exec(text)?.[1]
    need(title && division, 'native authored division is missing')
    const locations = nodes.filter(child => !child.inert && hasClass(child, 'section-field') && hasClass(child, 'location'))
      .map(child => document.text(child).replace(/^Location\s+/, ''))
    return {id, url, title, division, text, locations, originalTree: node}
  })
}

export function trentListing(proof) {
  const {document} = proof
  const rows = readTrentJobTiles(document)
  need(rows.length <= 25 && new Set(rows.map(row => row.id)).size === rows.length,
    'native one-page inventory changed')
  const body = one(document.nodes(node => node.tag === 'body'), 'native listing body')
  const counters = [...document.text(body).matchAll(/Showing (\d+) to (\d+) of (\d+) Jobs/g)]
  need(counters.length === 2 && counters.every(match => +match[1] === (rows.length ? 1 : 0)
    && +match[2] === rows.length && +match[3] === rows.length),
    'native count or pagination is incomplete')
  return rows
}

const dateISO = value => {
  need(typeof value === 'string' && Number.isFinite(Date.parse(value)), 'native date is missing or invalid')
  return new Date(Date.parse(value)).toISOString()
}

function reconcileTrentWorksite(row, posting, document, owner) {
  if (!owner || posting.jobLocation.length !== 1) return posting
  const location = posting.jobLocation[0], address = location.address
  const listingLabels = [...new Set(row.locations ?? [])]
  if (listingLabels.length !== 1) return posting
  const [listing] = listingLabels
  const countryOnly = address.nativeCountryOnlyWorksite
  if (row.division === 'Common' && countryOnly?.country === 'India' && listing === countryOnly.literalCountryLabel
    && !address.addressRegion && !address.postalCode && posting.nativeMicrodataIssues.length === 0) {
    return { ...posting, nativeCountryOnlyWorksite: { country: 'India', listing, role: countryOnly.literalCountryLabel } }
  }

  if (row.division !== 'Westside' || !/^in$/i.test(address.addressCountry ?? '')
    || !same(posting.nativeMicrodataIssues, ['native-microdata-visible-country-unresolved'])) return posting
  const roleLabels = [...new Set(document.nodes(node => !node.inert && hasClass(node, 'jobGeoLocation'), owner)
    .map(node => document.text(node)))]
  if (roleLabels.length !== 1) return posting

  const [role] = roleLabels
  const normalized = value => norm(value).replace(/\s*,\s*/g, ', ').toLowerCase()
  const locality = normalized(address.addressLocality)
  const nativeRegion = normalized(address.addressRegion)
  const cityAlias = label => /^karnataka\s*-\s*(?:bangalore|bengaluru), india$/.test(normalized(label))
  const [place, region, country, ...extra] = normalized(role).split(', ')
  const visibleLocationMatches = normalized(listing) === normalized(role)
  const storeMatch = visibleLocationMatches && /^w\d{3}\b/.test(locality) && locality === place
    && country === 'india' && extra.length === 0 && nativeRegion.length >= 3 && region.startsWith(nativeRegion)
  const rajasthanMatch = visibleLocationMatches && locality === 'bhiwadi' && nativeRegion === 'raja'
    && /^rajasthan\s*-\s*jaipur & bhiwadi, india$/.test(normalized(role))
  const bengaluruMatch = locality === 'bengaluru' && [listing, role].every(cityAlias)
  if (!storeMatch && !rajasthanMatch && !bengaluruMatch) {
    const countryOnlyMatch = visibleLocationMatches && region === 'india' && country === undefined
      && nativeRegion.length >= 3 && place.startsWith(nativeRegion) && /^[^,]+, india$/.test(locality)
    return countryOnlyMatch ? { ...posting, nativeCountryOnlyWorksite: { country: 'India', listing, role } } : posting
  }

  return { ...posting, nativeMicrodataIssues: [], jobLocation: [{ ...location, address: { ...address, addressCountry: 'India',
    nativeAddressCountry: address.addressCountry, nativeWorksiteLabels: { listing, role },
  } }] }
}

const roleModel = (proof, response, row) => {
  const owners = proof.document.nodes(node => Object.hasOwn(node.attrs, 'itemscope')
    && /^https?:\/\/schema\.org\/JobPosting\/?$/.test(node.attrs.itemtype ?? ''))
  const postings = recruitmentMicrodataPostings(proof.document, row.url, {html: response.originalText})
  const owner = owners.length === 1 ? owners[0] : null
  const descriptions = owner ? all(owner).filter(node => !node.inert
    && (node.attrs.itemprop ?? '').split(/\s+/).includes('description')) : []
  const criteria = descriptions.length === 1 ? descriptions[0] : null
  const parents = new Map()
  if (criteria) for (const node of all(criteria)) for (const child of node.children) {
    if (typeof child !== 'string') parents.set(child, node)
  }
  const headings = criteria ? all(criteria).filter(node => /^h[1-6]$/.test(node.tag)
    && /^Job Descriptions?$/i.test(proof.document.text(node))) : []
  const section = headings.length === 1 ? parents.get(parents.get(headings[0])) : null
  const content = section?.children.filter(node => typeof node !== 'string' && node !== parents.get(headings[0])) ?? []
  const ownDescription = content.map(node => proof.document.text(node)).join(' ').trim()
  const canonical = proof.document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const posting = postings.length === 1 ? reconcileTrentWorksite(row, postings[0], proof.document, owner) : null
  const expectedApplication = new URL(`/talentcommunity/apply/${row.id}/`, TRENT_ORIGIN).href
  const applicationLinks = owner ? proof.document.nodes(node => !node.inert && node.tag === 'a'
    && /^Apply now(?:\s+»)?$/i.test(proof.document.text(node)), owner) : []
  const applicationTargets = [...new Set(applicationLinks.map(node => node.attrs.href && URL.canParse(node.attrs.href, row.url)
    ? new URL(node.attrs.href, row.url).href : null))]
  const declaredApplication = applicationTargets[0]
  const applyUrl = applicationTargets.length === 1 && [expectedApplication, expectedApplication + '?locale=en_GB',
    expectedApplication + '?locale=en_US'].includes(declaredApplication) ? declaredApplication : null
  return {row, posting,
    ownerOriginalTree: owner, descriptionOriginalTree: criteria,
    substantiveOwnDescription: extractActiveDescription(ownDescription),
    canonicalURL: canonical.length === 1 ? canonical[0].attrs.href : null,
    applyUrl,
    completeCriteria: postings.length === 1 ? postings[0].description : null,
    modelSHA256: proof.modelSHA256, originalRoleHTML: response.originalText}
}

// Reconcile publication fields and the full own criteria tree by identity.
// Page chrome, order and anonymous values cannot invalidate another vacancy.
const rolePublication = role => ({row: {id: role.row.id, url: role.row.url, title: role.row.title, division: role.row.division},
  posting: role.posting, ownerOriginalTree: role.ownerOriginalTree, canonicalURL: role.canonicalURL})

function roleIdentityHold(role, source) {
  const {row, posting} = role
  if (source === 'westside' && row.division !== 'Westside') return row.division === 'Common'
    ? 'native-Common-division-does-not-establish-Westside-employment' : 'native-other-division'
  if (source === 'trent' && row.division !== 'Common') return 'native-other-division'
  if (!posting || posting.title !== row.title || posting.url !== row.url || role.canonicalURL !== row.url
    || !posting.nativeVisibleTitleConfirmed) return 'native-own-role-identity-unqualified'
  if (posting.hiringOrganization?.name !== 'trentlimit') return 'native-employer-account-unqualified'
  return null
}

function roleWorksiteHold(posting) {
  if (posting.nativeMicrodataIssues.length || posting.jobLocation.length !== 1
    || posting.jobLocation[0].address.addressCountry !== 'India'
    || !norm(posting.jobLocation[0].address.addressLocality)) return 'native-country-worksite-unqualified'
  return null
}

function roleDateHold(posting, now) {
  if (![posting.datePosted, posting.validThrough].every(value => typeof value === 'string' && Number.isFinite(Date.parse(value)))) {
    return 'native-role-dates-unqualified'
  }
  const postedAt = dateISO(posting.datePosted), closingDate = dateISO(posting.validThrough)
  if (postedAt > now || closingDate <= postedAt) return 'native-role-dates-unqualified'
  return closingDate <= now ? 'native-role-expired' : null
}

const roleHold = (role, source, now) => {
  const identityHold = roleIdentityHold(role, source)
  if (identityHold) return identityHold
  const worksiteHold = roleWorksiteHold(role.posting)
  if (worksiteHold) return role.posting.nativeCountryOnlyWorksite ? 'native-local-worksite-unqualified' : worksiteHold
  if (!role.substantiveOwnDescription || !role.posting.description) return 'native-own-description-empty-or-template'
  return roleDateHold(role.posting, now)
}

export { roleModel as readTrentRoleModel, roleHold as getTrentRoleHold }

export function observeTrentPublicRole(role, source, now, holdReason) {
  const { row, posting } = role
  if (roleIdentityHold(role, source) || roleDateHold(posting, now)) return null
  const worksite = roleWorksiteHold(posting) ? null : posting.jobLocation[0].address
  return {
    id: row.id, title: row.title, division: row.division, sourceUrl: row.url, applyUrl: role.applyUrl,
    postingDate: dateISO(posting.datePosted), closingDate: dateISO(posting.validThrough),
    publishedWorksiteLabels: [...new Set(row.locations)],
    country: worksite?.addressCountry ?? posting.nativeCountryOnlyWorksite?.country ?? null,
    nativeLocality: worksite?.addressLocality ?? null, publicationHold: holdReason,
  }
}

export function mapTrentPublicJob(role, source, now, { detailComplete = true } = {}) {
  const { posting, row } = role
  const postedAt = dateISO(posting.datePosted), closingDate = dateISO(posting.validThrough)
  const countryOnly = posting.nativeCountryOnlyWorksite
  const city = countryOnly ? null : posting.jobLocation[0].address.addressLocality
  const description = detailComplete || (countryOnly && role.substantiveOwnDescription) ? posting.description : null
  return {source, company: source === 'westside' ? 'Westside' : 'Trent',
    companyDomain: source === 'westside' ? 'westside.com' : 'trentlimited.com',
    companyCareerPage: source === 'westside' ? 'https://www.westside.com/' : TRENT_CAREERS,
    jobId: row.id, requisitionId: null, title: posting.title, location: city ? `${city}, India` : 'India', city, state: null,
    country: 'India', sourceUrl: row.url, link: row.url, applyUrl: role.applyUrl ?? row.url,
    sourceDescription: description, jobDescription: description, postingDate: postedAt, postedAt,
    closingDate, nativePostingDate: posting.datePosted, nativeClosingDate: posting.validThrough,
    nativeHiringOrganization: posting.hiringOrganization, nativeLegalEmployer: null,
    nativeEmployerLabel: 'trentlimit', nativeSourceRecord: role, scrapedAt: now,
    sourceNativeIdentity: {kind: 'native-SAP-public-route-ID', routeID: row.id, requisitionId: null},
    sourceCountryOnlyWorksite: Boolean(countryOnly),
    ...(countryOnly && { sourceRemoteStatusUnresolved: true }),
    sourceDetailComplete: detailComplete,
    ...(detailComplete ? {} : { sourceNativePartialDetailQualified: true,
      sourceDetailFailureKind: countryOnly ? 'unresolved-worksite' : 'missing-description', preserveExistingSourceContent: !description }),
    sourceScopeComplete: false, sourceListingComplete: false,
    lifecycleCleanupAllowed: false, applicationVisited: false, applicationQualified: false}
}

export async function runCurrentTrentNative(options = {}, source = 'trent') {
  options.signal?.throwIfAborted()
  need(['trent', 'westside'].includes(source), 'unreviewed source scope')
  need(options.maxJobs === undefined || Number.isSafeInteger(options.maxJobs) && options.maxJobs >= 0
    && options.maxJobs <= 100000, 'invalid job limit')
  need(options.onAudit === undefined || typeof options.onAudit === 'function', 'invalid audit callback')
  need(options.onNativeResponse === undefined || typeof options.onNativeResponse === 'function', 'invalid response callback')
  if (options.fetchText && !options.fetchImpl) throw failure('decoded-only transport cannot qualify current native publication')
  const profile = JSON.parse(fs.readFileSync(new URL('./currentProfile20261207.json', import.meta.url)))
  const contracts = JSON.parse(fs.readFileSync(new URL('./currentPublicationContract20261207.json', import.meta.url)))
  const corporatePages = profile.corporatePages.filter(page => source === 'westside' || page.url !== 'https://www.westside.com/')
  const allowedPages = new Set([...corporatePages.map(page => page.url), profile.board, profile.search])
  const io = createCurrentDeclaredNativeRead(source, url => allowedPages.has(url), {...options,
    onNativeResponse: options.onNativeResponse
      ? page => invokeWithSignal(options.onNativeResponse, page, io.signal) : undefined})
  const stamp = typeof options.now === 'function' ? options.now() : new Date()
  const now = new Date(stamp).toISOString()
  const phaseModels = [], held = []
  const observations = []
  const nativePage = async (url, kind, context) => {
    const response = await io.read(url)
    need(/^text\/html\b/i.test(response.headers['content-type'] ?? ''), 'native document MIME changed')
    const proof = trentNativeDocument(response.originalText, response)
    const rows = kind === 'search' ? trentListing(proof) : null
    const program = trentPublicationProgram(proof, rows ? {expectedRowCount: rows.length} : context)
    need(program.modelSHA256 === contracts[kind].modelSHA256, 'native publication program or header context changed')
    return {response, proof, rows, program}
  }
  for (const phase of ['opening', 'closing']) {
    const models = [], roleModels = []
    for (const expected of corporatePages) {
      const response = await io.read(expected.url)
      const proof = trentCorporateAuthority(response.originalText, response)
      const authority = trentRecruitmentAuthority(proof)
      need(authority.modelSHA256 === contracts.corporate[expected.url].modelSHA256, 'current corporate recruitment authority changed')
      models.push({url: response.url, kind: 'corporate', modelSHA256: proof.modelSHA256,
        recruitmentAuthoritySHA256: authority.modelSHA256, completeAuthorityModel: proof.model})
    }
    const board = await nativePage(profile.board, 'board')
    models.push({url: profile.board, kind: 'native', modelSHA256: board.proof.modelSHA256,
      programSHA256: board.program.modelSHA256})
    const listing = await nativePage(profile.search, 'search'), rows = listing.rows
    models.push({url: profile.search, kind: 'native', modelSHA256: listing.proof.modelSHA256,
      programSHA256: listing.program.modelSHA256})
    for (const row of rows) {
      io.signal.throwIfAborted()
      allowedPages.add(row.url)
      const {response, proof, program} = await nativePage(row.url, 'role', {roleId: row.id})
      models.push({url: row.url, kind: 'native', modelSHA256: proof.modelSHA256, programSHA256: program.modelSHA256})
      roleModels.push(roleModel(proof, response, row))
    }
    observations.push({phase, rows, roleModels})
    phaseModels.push({phase, models})
  }
  const opening = observations[0], closing = observations[1]
  const openingRows = opening.rows, roleModels = opening.roleModels
  const hold = (role, reason) => held.push({id: role.row.id, url: role.row.url,
    title: role.row.title, division: role.row.division, reason})
  const jobs = []
  for (const role of roleModels) {
    const fresh = closing.roleModels.find(item => item.row.id === role.row.id)
    const reason = !fresh ? 'native-role-removed-during-observation'
      : !same(rolePublication(role), rolePublication(fresh)) ? 'native-role-changed-during-observation'
        : roleHold(fresh, source, now)
    if (reason) {hold(role, reason);continue}
    jobs.push(mapTrentPublicJob(fresh, source, now))
  }
  for (const role of closing.roleModels) if (!roleModels.some(item => item.row.id === role.row.id)) {
    hold(role, 'native-role-added-during-observation')
  }
  const qualifiedJobsObserved = jobs.length > 0
  if (options.maxJobs !== undefined && jobs.length > options.maxJobs) {
    for (const job of jobs.splice(options.maxJobs)) held.push({id: job.jobId, url: job.sourceUrl,
      title: job.title, reason: 'caller-job-limit'})
  }
  const evidence = {status: 'coverage-gap', surface: source === 'trent' ? TRENT_CAREERS : 'https://www.westside.com/',
    firstParty: true, listingComplete: false, pagesFetched: io.pages.length, reportedTotal: null,
    indiaFacetCount: null, verifiedAt: now, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    reason: source === 'trent' ? 'current-native-criteria-extracted;incomplete-and-other-division-roles-held;company-scope-unverified'
      : qualifiedJobsObserved ? 'current-native-Westside-division-criteria-extracted;Common-division-not-substituted;company-scope-unverified'
        : 'current-native-parent-inventory-observed;Westside-brand-not-established;Common-division-not-substituted;no-company-zero-claim'}
  const audit = {source, observedAt: now, profileId: profile.profileId, currentNativeReportedTotal: openingRows.length,
    currentReturnedJobs: jobs.length, heldRows: held, completeNativeRows: openingRows, completeRoleModels: roleModels,
    completeClosingNativeRows: closing.rows, completeClosingRoleModels: closing.roleModels,
    physicalPageReceipts: io.pages, closingModels: phaseModels, openingClosingReconciled: true,
    companyGlobalTotal: null, companyIndiaTotal: null, nativeIndiaTotal: null, nativeLegalEmployer: null,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, applicationRequests: false,
    applicationQualified: false, externalProgramsExecuted: false, productionWrites: false}
  attachInventoryEvidence(jobs, evidence)
  attachSourceObservationEvidence(jobs, {source, recordKind: 'mixed',
    observedRecordCount: openingRows.length, observedVacancyCount: jobs.length,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false})
  Object.defineProperty(jobs, 'nativeCollectionEvidence', {value: audit, configurable: true})
  Object.defineProperty(jobs, 'sourceAudit', {value: audit})
  if (options.onAudit) await invokeWithSignal(options.onAudit, structuredClone(audit), io.signal)
  io.signal.throwIfAborted()
  return jobs
}
