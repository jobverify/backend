import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'acorn'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { declaredCurrentRoleAsset } from './currentRoleAsset.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'seoak'
export const COMPANY = 'SEOAK Innovations Private Limited'
export const CAREERS_URL = 'https://www.seoak.in/careers'
export const CANONICAL_CAREERS_URL = 'https://seoak.in/careers'

const SURFACE_CHANGED = 'SEOAK verified official public careers surface changed or disappeared'

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
  .replace(/<[^>]+>/g, ' ')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim() || null

const stripTags = (value) => normalizeWhitespace(value)

const slugify = (value) => normalizeWhitespace(value)
  ?.toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '') || null

export const hasOfficialCareersSignal = (html) => {
  const page = String(html ?? '')

  return /Discover Career/i.test(page)
    && /Opportunities at SEOAK!/i.test(page)
    && /<h1>\s*Open Position\s*<\/h1>/i.test(page)
    && /career-cards-container\s+web-view/i.test(page)
    && /SEOAK INNOVATIONS PRIVATE LIMITED/i.test(page)
}

const extractLabelValue = (cardHtml, label) => {
  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return stripTags(
    String(cardHtml ?? '').match(new RegExp(`<div>\\s*${escapedLabel}:([\\s\\S]*?)<\\/div>`, 'i'))?.[1],
  )
}

export const extractOpenings = (html) => {
  if (!hasOfficialCareersSignal(html)) {
    throw new Error(SURFACE_CHANGED)
  }

  const page = String(html ?? '')
  const desktopStart = page.indexOf('<div class="career-cards-container web-view">')
  const mobileStart = desktopStart >= 0 ? page.indexOf('<div class="mob-view carousel">', desktopStart) : -1
  const desktopSection = desktopStart >= 0 && mobileStart > desktopStart
    ? page.slice(desktopStart, mobileStart)
    : null

  if (!desktopSection) {
    throw new Error(SURFACE_CHANGED)
  }

  const jobs = desktopSection
    .split('<div class="career-card bg-light-4 cursor">')
    .slice(1)
    .map((cardHtml) => {
      const title = stripTags(cardHtml.match(/<h2>([\s\S]*?)<\/h2>/i)?.[1])
      const department = extractLabelValue(cardHtml, 'Type')
      const locationLabel = extractLabelValue(cardHtml, 'Location')

      if (!title || !department || !locationLabel) return null

      return {
        title,
        department,
        location: `${locationLabel}, India`,
        city: null,
        sourceUrl: CAREERS_URL,
        applyUrl: CAREERS_URL,
        employmentType: null,
        remoteStatus: /work from office/i.test(locationLabel) ? 'On-site' : null,
      }
    })
    .filter(Boolean)

  if (jobs.length === 0) {
    throw new Error(SURFACE_CHANGED)
  }

  return jobs
}

const REDIRECTS = new Set([301, 302, 307, 308])
const ACCESS_DENIALS = new Set([401, 402, 403, 406, 407, 429, 451])

const readPublicResponse = async (url, { signal, javascript = false }) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal, timeoutMs: javascript ? 10000 : 15000,
    overflowError: new Error('SEOAK public response exceeded the read limit'),
    fetchImpl: (target, options) => fetch(target, { ...options, credentials: 'omit', headers: {
      ...options.headers,
      Accept: javascript ? 'application/javascript,text/javascript' : 'text/html,application/xhtml+xml',
    } }),
  })
  const html = Buffer.from(response.bodyBase64, 'base64').toString('utf8')
  const accessChallenge = response.headers['cf-mitigated'] === 'challenge' || response.headers['x-amzn-waf-action'] === 'challenge'
    || /<title[^>]*>\s*(?:Just a moment|Access denied|Request unsuccessful|Attention required)|\bcf-chl-opt\b/i.test(html)
  const denied = accessChallenge || ACCESS_DENIALS.has(response.status)
  if (denied || response.url !== url) {
    throw Object.assign(new Error('SEOAK public read returned HTTP ' + response.status + (denied ? ' with restricted access' : ' at an unexpected URL')), {
      status: response.status, accessChallenge, retryAfter: response.headers['retry-after'] ?? null,
      failureKind: denied ? 'blocked_or_access_denied' : 'surface_drift_or_fail_closed',
    })
  }
  return { ...response, html }
}

const defaultFetchText = async (url, { signal } = {}) => {
  let page = await readPublicResponse(url, { signal })
  if (url === CAREERS_URL && REDIRECTS.has(page.status) && page.headers.location === CANONICAL_CAREERS_URL) {
    page = await readPublicResponse(CANONICAL_CAREERS_URL, { signal })
  }
  if (page.status !== 200 || !/^(?:text\/html|application\/xhtml\+xml)\b/i.test(page.headers['content-type'] ?? '')) {
    throw Object.assign(new Error(SURFACE_CHANGED + ' (HTTP ' + page.status + ')'), { status: page.status })
  }
  return { html: page.html, url: page.url }
}

const readCurrentListing = (html, url) => {
  if (![CAREERS_URL, CANONICAL_CAREERS_URL].includes(url)) throw new Error(SURFACE_CHANGED)
  const document = readNativeDocument(html)
  const { nodes: find, text, hasClass } = document
  const head = find(node => node.tag === 'head')
  const titles = head.length === 1 ? find(node => node.tag === 'title', head[0]) : []
  const heroes = find(node => node.tag === 'h1' && hasClass(node, 'cr-hero__title')
    && text(node) === 'Discover Career Opportunities at SEOAK!')
  const publishers = find(node => node.tag === 'div' && hasClass(node, 'tc-footer')
    && /^©\s*SEOAK INNOVATIONS PRIVATE LIMITED\. All Rights Reserved\b/i.test(text(node)))
  const sections = find(node => node.tag === 'section' && hasClass(node, 'cr-section'))
  if (titles.length !== 1 || titles[0].raw?.trim() !== 'Careers | SEOAK'
    || heroes.length !== 1 || publishers.length !== 1 || sections.length !== 1) {
    throw new Error(SURFACE_CHANGED)
  }
  const [section] = sections
  const headings = find(node => node.tag === 'h2' && text(node) === 'Open Position', section)
  const lists = find(node => node.tag === 'div' && hasClass(node, 'cr-roles'), section)
  const details = find(node => node.tag === 'div' && node.attrs.id === 'cr-detail' && hasClass(node, 'cr-detail'), section)
  if (headings.length !== 1 || lists.length !== 1 || details.length !== 1) throw new Error(SURFACE_CHANGED)
  const cards = find(node => node.tag === 'button', lists[0])
  const jobs = cards.map(card => {
    const names = find(node => node.tag === 'span' && hasClass(node, 'cr-role__name'), card)
    const metadata = find(node => node.tag === 'span' && hasClass(node, 'cr-role__meta'), card)
    const labels = metadata[0]?.children.filter(node => node.tag === 'span' && !node.inert).map(text) ?? []
    const value = label => {
      const matches = labels.filter(item => item.startsWith(label))
      return matches.length === 1 ? matches[0].slice(label.length).trim() : null
    }
    const [name] = names
    const title = name && text(name), department = value('Type:'), location = value('Location:')
    if (!hasClass(card, 'cr-role') || card.attrs['aria-controls'] !== 'cr-detail'
      || names.length !== 1 || metadata.length !== 1 || !title || !department || !location) throw new Error(SURFACE_CHANGED)
    return { title, department, location, city: null, sourceUrl: url, applyUrl: null, employmentType: null,
      remoteStatus: /^work from office$/i.test(location) ? 'On-site' : null }
  })
  if (!jobs.length || new Set(jobs.map(job => slugify(job.title))).size !== jobs.length
    || jobs.some(job => !slugify(job.title))) throw new Error(SURFACE_CHANGED)
  return { jobs, asset: declaredCurrentRoleAsset(document, url) }
}

const nodes = root => {
  const result = [], pending = [root]
  while (pending.length) {
    const node = pending.pop()
    if (!node?.type) continue
    result.push(node)
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) pending.push(...value)
      else if (value?.type) pending.push(value)
    }
  }
  return result
}

const literal = node => node?.type === 'Literal' ? node.value
  : node?.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : undefined
const propertyName = node => node?.type === 'Identifier' ? node.name : literal(node)
const properties = node => {
  if (node?.type !== 'ObjectExpression') return null
  const values = new Map()
  for (const prop of node.properties) {
    if (prop.type !== 'Property' || prop.computed || prop.method || prop.kind !== 'init') return null
    const key = propertyName(prop.key)
    if (values.has(key)) return null
    values.set(key, prop.value)
  }
  return values
}
const member = (node, name) => node?.type === 'MemberExpression' && !node.computed && propertyName(node.property) === name
const callee = node => node?.type === 'SequenceExpression' ? node.expressions.at(-1) : node
const jsx = node => {
  const fn = callee(node?.callee)
  if (node?.type !== 'CallExpression' || !(member(fn, 'jsx') || member(fn, 'jsxs'))) return null
  const props = properties(node.arguments[1])
  return props ? { tag: node.arguments[0], props } : null
}
const returned = fn => fn?.body?.type === 'BlockStatement'
  ? fn.body.body.find(node => node.type === 'ReturnStatement')?.argument : fn?.body
const optionalValue = node => node?.type === 'ConditionalExpression'
  && node.test.type === 'BinaryExpression' && node.test.operator === '=='
  && literal(node.test.left) === null && node.consequent.type === 'UnaryExpression'
  && node.consequent.operator === 'void' ? node.alternate : node

export const linkedCareerAssets = html => [...new Set([...String(html).matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map(match => {
  try {
    const url = new URL(match[1], CAREERS_URL)
    return url.origin === 'https://www.seoak.in' && !url.username && !url.password && !url.search && !url.hash
      && /^\/_next\/static\/chunks\/app\/careers\/page-[a-z0-9]+\.js$/i.test(url.pathname) ? url.href : null
  } catch { return null }
}).filter(Boolean))]

// Parse the literal React tree and the active card -> state -> modal binding.
// Downloaded code is never evaluated; changed/dynamic/ambiguous structures fail closed.
export const extractStaticRoleDetails = (javascript, jobs) => {
  if (typeof javascript !== 'string' || javascript.length > 500000 || !jobs.length) return null
  let ast
  try { ast = parse(javascript, { ecmaVersion: 'latest', sourceType: 'script' }) } catch { return null }
  const candidates = []
  for (const module of nodes(ast).filter(node => node.type === 'FunctionExpression')) {
    const body = module.body.body
    const exported = body.filter(node => node.type === 'ExpressionStatement'
      && node.expression.type === 'AssignmentExpression' && member(node.expression.left, 'default')
      && node.expression.right.type === 'FunctionExpression')
    if (exported.length !== 1) continue
    const page = exported[0].expression.right
    const declarations = page.body.body.filter(node => node.type === 'VariableDeclaration').flatMap(node => node.declarations)
    const arrays = declarations.filter(node => node.id.type === 'Identifier' && node.init?.type === 'ArrayExpression'
      && node.init.elements.length === jobs.length).map(node => ({ name: node.id.name, roles: node.init.elements.map(element => {
      const values = properties(element)
      if (!values || values.size !== 4) return null
      const role = literal(values.get('role')), type = literal(values.get('type')), location = literal(values.get('location')), id = literal(values.get('id'))
      return typeof role === 'string' && typeof type === 'string' && typeof location === 'string' && Number.isInteger(id)
        ? { role, type, location, id } : null
    }) })).filter(({ roles }) => roles.every(Boolean) && new Set(roles.map(role => role.id)).size === jobs.length
      && new Set(roles.map(role => role.role)).size === jobs.length && jobs.every(job => roles.some(role => role.role === job.title
        && role.type === job.department && `${role.location}, India` === job.location)))
    const states = declarations.filter(node => node.id.type === 'ArrayPattern' && node.id.elements.length === 2
      && node.id.elements.every(item => item?.type === 'Identifier') && node.init?.type === 'CallExpression'
      && member(callee(node.init.callee), 'useState') && literal(node.init.arguments[0]) === null)
    if (arrays.length !== 1 || states.length !== 1) continue
    const [{ name: arrayName, roles }] = arrays
    const [state, setter] = states[0].id.elements.map(node => node.name)
    const tree = returned(page)
    const desktops = nodes(tree).filter(node => literal(jsx(node)?.props.get('className')) === 'career-cards-container web-view')
    const mobiles = nodes(tree).filter(node => literal(jsx(node)?.props.get('className')) === 'mob-view carousel')
    if (desktops.length !== 1 || mobiles.length !== 1) continue
    const maps = [...nodes(desktops[0]), ...nodes(mobiles[0])].filter(node => node.type === 'CallExpression'
      && member(node.callee, 'map') && node.callee.object.name === arrayName)
    if (maps.length !== 2) continue
    let cardName
    const bound = maps.every(map => {
      const callback = map.arguments[0], card = jsx(returned(callback))
      if (callback?.type !== 'ArrowFunctionExpression' || callback.params[0]?.type !== 'Identifier'
        || card?.tag.type !== 'Identifier' || card.props.get('data')?.name !== callback.params[0].name
        || card.props.get('setJobClicked')?.name !== setter) return false
      if (cardName && cardName !== card.tag.name) return false
      cardName = card.tag.name
      return true
    })
    if (!bound) continue
    const cards = declarations.filter(node => node.id.name === cardName && node.init?.type === 'ArrowFunctionExpression')
    if (cards.length !== 1) continue
    const card = cards[0].init
    const destructure = card.body.body?.find(node => node.type === 'VariableDeclaration')?.declarations[0]
    const cardProps = destructure?.id?.type === 'ObjectPattern' ? destructure.id.properties : []
    const data = cardProps.find(prop => propertyName(prop.key) === 'data')?.value?.name
    const clickSetter = cardProps.find(prop => propertyName(prop.key) === 'setJobClicked')?.value?.name
    if (!data || !clickSetter || destructure.init?.name !== card.params[0]?.name) continue
    const cardTree = jsx(returned(card)), click = cardTree?.props.get('onClick')
    const clickStatements = click?.body?.body
    const call = clickStatements?.length === 1 && clickStatements[0].type === 'ExpressionStatement' ? clickStatements[0].expression : null
    const selectedId = optionalValue(call?.arguments?.[0])
    const cardHeadings = nodes(returned(card)).map(jsx).filter(node => literal(node?.tag) === 'h2')
    const cardTitle = cardHeadings.length === 1 ? optionalValue(cardHeadings[0].props.get('children')) : null
    if (literal(cardTree?.props.get('className')) !== 'career-card bg-light-4 cursor'
      || call?.callee?.name !== clickSetter || !member(selectedId, 'id') || selectedId.object.name !== data
      || !member(cardTitle, 'role') || cardTitle.object.name !== data) continue
    const moduleDeclarations = body.filter(node => node.type === 'VariableDeclaration').flatMap(node => node.declarations)
    const details = []
    for (const role of roles) {
      const branches = nodes(tree).filter(node => node.type === 'ConditionalExpression'
        && node.test.type === 'BinaryExpression' && ['==', '==='].includes(node.test.operator)
        && literal(node.test.left) === role.id && node.test.right.name === state)
      if (branches.length !== 1) break
      const rendered = nodes(branches[0].consequent).map(jsx).filter(node => node?.tag.type === 'Identifier')
      if (rendered.length !== 1) break
      const components = moduleDeclarations.filter(node => node.id.name === rendered[0].tag.name && node.init?.type === 'ArrowFunctionExpression')
      if (components.length !== 1) break
      const detailTree = jsx(returned(components[0].init))
      if (literal(detailTree?.props.get('className')) !== 'job-description') break
      const headings = nodes(returned(components[0].init)).map(jsx).filter(node => literal(node?.tag) === 'h1')
      const heading = headings.length === 1 ? literal(headings[0].props.get('children')) : null
      if (typeof heading !== 'string' || !heading.startsWith('Role: ')) break
      if (heading.slice(6).trim() !== role.role) {
        details.push({ title: role.role, failureKind: 'source-detail-title-mismatch', nativeTitle: heading.slice(6).trim() })
        continue
      }
      const text = node => {
        if (node?.type === 'Literal' && typeof node.value === 'string') return node.value
        if (node?.type === 'ArrayExpression') {
          const parts = node.elements.map(text)
          return parts.every(part => part !== null) ? parts.join('\n\n') : null
        }
        const element = jsx(node)
        if (!element || !['div', 'section', 'h1', 'h2', 'p', 'ul', 'li'].includes(literal(element.tag))) return null
        return text(element.props.get('children'))
      }
      const description = text(returned(components[0].init))
      if (!description || description.length < 300 || !/Responsibilities/.test(description) || !/Qualifications/.test(description)) break
      details.push({ title: role.role, description })
    }
    if (details.length === jobs.length) candidates.push(details)
  }
  return candidates.length === 1 ? candidates[0] : null
}

const only = items => items.length === 1 ? items[0] : null
const jobElements = (tree, className) => nodes(tree).map(jsx)
  .filter(element => literal(element?.props.get('className')) === className)
const identifier = (node, name) => node?.type === 'Identifier' && node.name === name
const roleProperty = (node, name, property) => member(node, property) && identifier(node.object, name)

const currentRoleRows = (array, jobs) => {
  if (array?.type !== 'ArrayExpression' || array.elements.length !== jobs.length) return null
  const rows = array.elements.map((node, index) => {
    const role = properties(node), job = jobs[index]
    const strings = key => {
      const list = role.get(key)
      if (list?.type !== 'ArrayExpression') return null
      const items = list.elements.map(literal)
      return items.every(value => typeof value === 'string' && value.trim()) ? items : null
    }
    if (!role || role.size !== 8 || literal(role.get('role')) !== job.title
      || literal(role.get('type')) !== job.department || literal(role.get('location')) !== job.location) return null
    const id = literal(role.get('id')), heading = literal(role.get('heading')), overview = literal(role.get('overview'))
    const responsibilities = strings('responsibilities'), qualifications = strings('qualifications')
    if (!Number.isInteger(id) || typeof heading !== 'string' || !heading.startsWith('Role: ')
      || typeof overview !== 'string' || !overview.trim()
      || !responsibilities?.length || !qualifications) return null
    return { id, title: job.title, heading, overview, responsibilities, qualifications }
  })
  return rows.every(Boolean) && new Set(rows.map(row => row.id)).size === jobs.length ? rows : null
}

const currentRolePanel = (tree, moduleDeclarations, selectedName) => {
  const detail = only(jobElements(tree, 'cr-detail__inner'))
  const branch = detail?.props.get('children')
  const rendered = jsx(branch?.consequent)
  if (branch?.type !== 'ConditionalExpression' || !identifier(branch.test, selectedName)
    || literal(branch.alternate) !== null || rendered?.tag.type !== 'Identifier'
    || !identifier(rendered.props.get('role'), selectedName)) return false
  const panel = only(moduleDeclarations.filter(declaration => declaration.id.name === rendered.tag.name))?.init
  const fields = panel?.params?.[0]?.properties
  const role = fields?.length === 1 && propertyName(fields[0].key) === 'role' && fields[0].value?.name
  const panelTree = returned(panel)
  const heading = only(jobElements(panelTree, 'cr-detail__title'))
  const overview = only(jobElements(panelTree, 'cr-detail__text'))
  if (!role || !roleProperty(heading?.props.get('children'), role, 'heading')
    || !roleProperty(overview?.props.get('children'), role, 'overview')) return false
  const lists = jobElements(panelTree, 'cr-list')
  return lists.length === 2 && ['responsibilities', 'qualifications'].every(field => lists.some(list => {
    const map = list.props.get('children')
    const item = map?.arguments?.[0], leaf = jsx(returned(item))
    return map?.type === 'CallExpression' && member(map.callee, 'map') && roleProperty(map.callee.object, role, field)
      && literal(leaf?.tag) === 'li' && identifier(leaf.props.get('children'), item.params[0]?.name)
  }))
}

// Check the registered component, then trace the displayed card id into the
// selected panel and its literal content without executing the downloaded module.
export const extractCurrentRoleDetails = (javascript, jobs, moduleId) => {
  if (typeof javascript !== 'string' || javascript.length > 500000 || !jobs.length) return null
  try {
    const { body } = parse(javascript, { ecmaVersion: 'latest', sourceType: 'module' })
    const registration = only(body.filter(statement => statement.type === 'ExpressionStatement'
      && statement.expression.type === 'CallExpression' && statement.expression.arguments.length === 2
      && literal(statement.expression.arguments[0]) === moduleId))?.expression
    const imported = registration?.callee?.type === 'Identifier' && body.some(statement => statement.type === 'ImportDeclaration'
      && statement.specifiers.some(specifier => specifier.local.name === registration.callee.name))
    const getters = registration?.arguments[1]?.properties
    if (!imported || getters?.length !== 1 || getters[0].kind !== 'get'
      || propertyName(getters[0].key) !== 'default') return null
    const component = returned(getters[0].value)
    if (component?.type !== 'Identifier') return null
    const view = only(body.filter(statement => statement.type === 'FunctionDeclaration' && statement.id.name === component.name))
    const tree = returned(view)
    const map = only(jobElements(tree, 'cr-roles'))?.props.get('children')
    const rowName = map?.arguments?.[0]?.params?.[0]?.name
    if (map?.type !== 'CallExpression' || !member(map.callee, 'map') || map.callee.object.type !== 'Identifier' || !rowName) return null
    const moduleDeclarations = body.filter(statement => statement.type === 'VariableDeclaration').flatMap(statement => statement.declarations)
    const data = only(moduleDeclarations.filter(declaration => declaration.id.name === map.callee.object.name))
    const rows = currentRoleRows(data?.init, jobs)
    if (!rows) return null
    const card = jsx(returned(map.arguments[0]))
    const name = only(jobElements(returned(map.arguments[0]), 'cr-role__name'))?.props.get('children')
    const click = returned(card?.props.get('onClick'))
    if (literal(card?.tag) !== 'button' || literal(card.props.get('aria-controls')) !== 'cr-detail'
      || !roleProperty(name, rowName, 'role') || click?.type !== 'CallExpression' || click.callee.type !== 'Identifier'
      || click.arguments.length !== 1 || !roleProperty(click.arguments[0], rowName, 'id')) return null
    const declarations = view.body.body.filter(statement => statement.type === 'VariableDeclaration').flatMap(statement => statement.declarations)
    const selected = only(declarations.filter(declaration => declaration.id.type === 'Identifier'
      && declaration.init?.type === 'CallExpression' && roleProperty(declaration.init.callee, data.id.name, 'find')))
    const finder = selected?.init.arguments[0], predicate = returned(finder)
    if (predicate?.type !== 'BinaryExpression' || predicate.operator !== '==='
      || !roleProperty(predicate.left, finder.params[0]?.name, 'id') || predicate.right.type !== 'Identifier') return null
    const state = only(declarations.filter(declaration => declaration.id.type === 'ArrayPattern'
      && declaration.id.elements.length === 2 && identifier(declaration.id.elements[0], predicate.right.name)
      && declaration.init?.type === 'CallExpression' && member(callee(declaration.init.callee), 'useState')
      && literal(declaration.init.arguments[0]) === null))
    const toggle = only(declarations.filter(declaration => declaration.id.name === click.callee.name))?.init
    const set = returned(toggle), update = returned(set?.arguments?.[0])
    if (state?.id.elements[1]?.type !== 'Identifier' || set?.type !== 'CallExpression'
      || !identifier(set.callee, state.id.elements[1].name) || update?.type !== 'ConditionalExpression'
      || update.test.type !== 'BinaryExpression' || update.test.operator !== '==='
      || !identifier(update.test.left, set.arguments[0].params[0]?.name)
      || !identifier(update.test.right, toggle.params[0]?.name) || literal(update.consequent) !== null
      || !identifier(update.alternate, toggle.params[0]?.name) || !currentRolePanel(tree, moduleDeclarations, selected.id.name)) return null
    return rows.map(({ title, heading, overview, responsibilities, qualifications }) => {
      const nativeTitle = heading.slice(6).trim()
      if (nativeTitle !== title) return { title, nativeTitle, failureKind: 'source-detail-title-mismatch' }
      const description = [heading, 'Overview', overview, 'Responsibilities', ...responsibilities,
        ...(qualifications.length ? ['Qualifications', ...qualifications] : [])].join('\n')
      return { title, description }
    })
  } catch {
    return null
  }
}

const defaultFetchAsset = async (url, { signal }) => {
  const response = await readPublicResponse(url, { signal, javascript: true })
  const javascript = /(?:java|ecma)script\b/i.test(response.headers['content-type'] ?? '')
  return { status: response.status, url: response.url, html: javascript ? response.html : null }
}

export const createSeoakScraper = () => ({
  async run({ fetchText = defaultFetchText, fetchAsset = defaultFetchAsset, signal,
    now = () => new Date().toISOString() } = {}) {
    signal?.throwIfAborted()
    const response = await fetchText(CAREERS_URL, { signal })
    const { html, url } = typeof response === 'string' ? { html: response, url: CAREERS_URL } : response
    const legacy = url === CAREERS_URL && hasOfficialCareersSignal(html)
    const current = legacy ? null : readCurrentListing(html, url)
    const jobs = legacy ? extractOpenings(html) : current.jobs
    const legacyAsset = legacy ? only(linkedCareerAssets(html)) : null
    const asset = legacyAsset ? { url: legacyAsset } : current?.asset
    let details = null, failureKind = 'missing-authoritative-jobposting'
    if (asset) {
      try {
        const assetSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000)
        const response = await fetchAsset(asset.url, { signal: assetSignal })
        assetSignal.throwIfAborted()
        if (response?.status === 200 && response.url === asset.url && typeof response.html === 'string') {
          details = legacy ? extractStaticRoleDetails(response.html, jobs) : extractCurrentRoleDetails(response.html, jobs, asset.moduleId)
        } else failureKind = 'source-detail-access-failed'
      } catch {
        signal?.throwIfAborted()
        failureKind = 'source-detail-access-failed'
      }
    }
    signal?.throwIfAborted()
    const byTitle = new Map((details || []).map(detail => [detail.title, detail]))

    const mapped = jobs.map((job) => {
      const identitySlug = slugify(job.title)
      const detail = byTitle.get(job.title)
      const description = detail?.description || null

      return {
        ...job,
        company: COMPANY,
        country: legacy ? 'India' : null,
        jobId: `${SOURCE}-${identitySlug}`,
        requisitionId: legacy ? `${SOURCE}-${identitySlug}` : null,
        ...(legacy ? {} : { sourceCountryScopeUnresolved: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false }),
        preferredQualification: null,
        requiredSkills: [],
        postingDate: null,
        closingDate: null,
        jobDescription: description,
        sourceDescription: description,
        sourceDetailComplete: Boolean(description),
        ...(description ? { sourceDetailVerifiedAt: now(), sourceDetailUrl: asset.url }
          : { sourceDetailFailureKind: detail?.failureKind || failureKind,
            ...(detail?.nativeTitle ? { sourceDetailNativeTitle: detail.nativeTitle } : {}) }),
        source: SOURCE,
        link: job.applyUrl || job.sourceUrl,
        scrapedAt: now(),
      }
    })
    return legacy ? mapped : attachInventoryEvidence(mapped, { status: 'coverage-gap', surface: url, firstParty: true,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 1, reportedTotal: null, indiaFacetCount: null,
      verifiedAt: now(), reason: 'seoak-current-careers-country-and-company-coverage-unresolved' })
  },
})

export const run = async (options = {}) => createSeoakScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
