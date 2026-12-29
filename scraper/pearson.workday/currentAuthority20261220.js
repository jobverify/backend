import { createHash } from 'node:crypto'
import { parse } from 'acorn'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

export const HOME = 'https://www.pearson.com/'
export const BOARD = 'https://pearson.jobs/'
export const JOBS = BOARD + 'jobs/'
export const need = (condition, message) => { if (!condition) throw Error('Pearson native contract: ' + message) }
const one = (values, label) => { need(values.length === 1, 'missing/ambiguous ' + label); return values[0] }
const hash = text => createHash('sha256').update(text).digest('hex')
const origin = new URL(BOARD).origin

// These are reviewed public renderer/request contracts, not executable imports.
// A changed deployment must be reviewed before a new endpoint or branch is used.
const modules = {
  entry: ['BiVHjTRQ.js', 'b9ec93f8d37d92dbfe79d4ec1485477f885d7c5f13710b24ef498e9d5daebc87'],
  jobs: ['BuM78DeH.js', '620895a23a19a93c77c65c4d3c78724b9995d77013237d7facf712d97e5df066'],
  producer: ['IGMRsxB5.js', '7c881fc68560b575853a11cdfd5dc83fa1423edafca29a4a2a2a059f13e0a090'],
  branch: ['BfULQbXb.js', '0435837b8c21635b43637506d1d0706ba18c0c7ad534abf75f38bd33f5287d64'],
  helper: ['CkWt6C_D.js', '2e24bb7fb50e70adc5eebd30ea4530c8a3b922b5cee8e79669aed7c1a13a645e'],
  detail: ['DEYe36Ib.js', '2a758a1dcd7d869138ead798c2636e43c2797ec8cb9e6fa81bf4ea5e932d3f2e'],
}
const moduleURL = name => origin + '/_nuxt/' + modules[name][0]
const clause = (text, value) => need(text.split(value).length === 2, 'current request/render declaration changed')

// Parse only literal values. No downloaded code is evaluated or imported.
function literal(node) {
  if (node.type === 'Literal' && !node.regex && !node.bigint) return node.value
  if (node.type === 'TemplateLiteral') {
    need(node.expressions.length === 0 && node.quasis.length === 1, 'executable public configuration')
    return node.quasis[0].value.cooked
  }
  if (node.type === 'ArrayExpression') return node.elements.map(value => { need(value, 'sparse public configuration'); return literal(value) })
  need(node.type === 'ObjectExpression', 'nonliteral public configuration')
  const value = Object.create(null)
  for (const property of node.properties) {
    need(property.type === 'Property' && property.kind === 'init' && !property.method && !property.computed && !property.shorthand, 'executable public property')
    const key = property.key.type === 'Identifier' ? property.key.name : literal(property.key)
    need(typeof key === 'string' && !Object.hasOwn(value, key), 'duplicate public configuration key')
    value[key] = literal(property.value)
  }
  return value
}

function document(html) {
  const doc = readNativeDocument(html)
  need(doc.nodes(node => node.tag === 'base').length === 0, 'unreviewed document base')
  // The captured client-only Nuxt shells have no title until client rendering.
  // Their authority instead comes from the literal config, modules and SRI.
  const titles = doc.nodes(node => node.tag === 'title')
  need(titles.length <= 1, 'ambiguous document title')
  const title = titles[0]?.raw ?? ''
  need(!/access denied|just a moment|verify you are human|attention required/i.test(title), 'public access challenge')
  return doc
}

function shell(html) {
  const doc = document(html)
  const config = one(doc.nodes(node => node.tag === 'script' && !node.attrs.src && node.raw?.includes('window.__NUXT__.config=')), 'public configuration')
  const match = /^\s*window\.__NUXT__=\{\};window\.__NUXT__\.config=(\{[\s\S]+\});?\s*$/.exec(config.raw)
  need(match, 'public configuration assignment changed')
  const ast = parse('(' + match[1] + ')', { ecmaVersion: 'latest' })
  const value = literal(ast.body[0].expression).public
  need(value.source === 'solr' && value['api-proxy'] === true && value['x-origin'] === 'pearson.jobs'
    && value.num_items === 15 && value.countries === '' && value['job-folder'] === 'pearson-jobs'
    && value['add-assets'] === true && JSON.stringify(value.buids) === '[53296,43695]'
    && value['site-config'] && Object.keys(value['site-config']).length === 0, 'configured native account/request identity changed')
  const filters = value.filters
  need(Array.isArray(filters), 'native filter declarations missing')
  const country = one(filters.filter(filter => filter.key === 'country'), 'country filter')
  need(country.display === 'Country' && country.name === 'location', 'native India route parameter changed')
  const entry = one(doc.nodes(node => node.tag === 'script' && node.attrs.type === 'module' && node.attrs.src), 'current entry module')
  need(new URL(entry.attrs.src, JOBS).href === moduleURL('entry'), 'current entry deployment changed')
  return { doc, entry, config: { source: value.source, buids: value.buids, numItems: value.num_items, jobFolder: value['job-folder'], addAssets: value['add-assets'] } }
}

export async function discoverCurrentAuthority(io, audit) {
  const home = await io.read(HOME, 'html'), homeDoc = document(home)
  need(homeDoc.nodes(node => node.tag === 'title' && /Pearson/i.test(node.raw ?? '')).length === 1, 'official publisher identity changed')
  one(homeDoc.nodes(node => node.tag === 'a' && node.attrs.href === BOARD && /careers/i.test(homeDoc.text(node))), 'official Careers identity')
  const board = await io.read(BOARD, 'html'), boardDoc = document(board)
  need(boardDoc.nodes(node => node.tag === 'a' && node.attrs.href && new URL(node.attrs.href, BOARD).href === JOBS).length > 0, 'current native jobs route missing')
  const html = await io.read(JOBS, 'html'), current = shell(html)
  Object.assign(audit, { officialHTML: home, boardHTML: board, jobsHTML: html, publicConfiguration: current.config, modules: [] })
  async function readModule(name, parent, declaration, integrity) {
    if (parent) clause(parent, declaration)
    const url = moduleURL(name), text = await io.read(url, 'js')
    need(hash(text) === modules[name][1], name + ' renderer/request contract changed')
    if (integrity) need(integrity === 'sha256-' + createHash('sha256').update(text).digest('base64'), name + ' integrity mismatch')
    audit.modules.push({ url, sha256: hash(text), originalText: text })
    return text
  }
  const entry = await readModule('entry', null, null, current.entry.attrs.integrity)
  const jobs = await readModule('jobs', entry, 'name:`jobs`,path:`/jobs/`,component:()=>J(()=>import(`./BuM78DeH.js`)')
  clause(entry, 'path:`/locations/:location/jobs/`,component:()=>J(()=>import(`./BuM78DeH.js`)')
  const producer = await readModule('producer', jobs, 'import{r as Ee,t as De}from"./IGMRsxB5.js";')
  const branchTag = one(current.doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'modulepreload' && node.attrs.href && new URL(node.attrs.href, JOBS).href === moduleURL('branch')), 'request branch integrity')
  await readModule('branch', producer, 'import{a as e,c as t,s as n}from"./BfULQbXb.js";', branchTag.attrs.integrity)
  await readModule('helper', producer, 'import{p as r}from"./CkWt6C_D.js";')
  // The reviewed hash includes the constant false predicate, GET constructor,
  // public proxy headers, falsey-query removal and offset-based More producer.
  return {
    config: current.config,
    async establishDetail(row) {
      const url = nativePageURL(row), html = await io.read(url, 'html'), detail = shell(html)
      need(JSON.stringify(detail.config) === JSON.stringify(current.config), 'native role configuration differs')
      need(detail.entry.attrs.integrity === current.entry.attrs.integrity, 'native role entry identity differs')
      audit.detailHTML = { url, originalHTML: html }
      await readModule('detail', entry, 'path:`/:location/:title/:guid/job/`,component:()=>J(()=>import(`./DEYe36Ib.js`)')
    },
  }
}

export function nativePageURL(row) {
  need(!Object.hasOwn(row, 'job') && typeof row.location_exact === 'string' && /^[A-F0-9]{32}$/.test(row.guid)
    && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.title_slug), 'unresolved native role identity')
  const location = row.location_exact.normalize('NFD').replace(/"|\p{Diacritic}/gu, '').replace(/["\u2019+:+/]/g, '').match(/[\w]+/g)?.map(word => word.toLowerCase()).join('-')
  need(location, 'unresolved native location route')
  return origin + `/${location}/${row.title_slug}/${row.guid}/job/`
}

export const searchURL = (offset, india = true) => origin + '/api/v1/solr/search?' + new URLSearchParams({ page: 1, ...(offset ? { offset } : {}), ...(india ? { location: 'ind' } : {}), num_items: 15 })
export const nativeRecordURL = guid => 'https://microsites.dejobs.org/pearson-jobs/data/' + guid + '.json'
export const publicJSONHeaders = { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Origin': 'pearson.jobs' }
