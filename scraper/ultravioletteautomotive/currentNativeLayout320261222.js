import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { parse } from 'acorn'
import { nativeDocument, LEGAL_EMPLOYER, BOARD_URL } from './native.js'
import { nativeCountryName, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { readLiteralModel } from '../../scraper-support/native-sources/literalModel.js'
import { readOriginalNativeCriteria } from '../../scraper-support/native-sources/currentNativeCriteria20261106.js'

// Pure current-source model only. No registered collector, publisher execution,
// store/browser qualification or complete-inventory authority is enabled here.
const ENTRY = 'https://www.ultraviolette.com/careers', BOARD = BOARD_URL
const CURRENT_CHUNK_URL = 'https://www.ultraviolette.com/_next/static/chunks/pages/careers-0be69a13af6c11ef.js'
const CURRENT_CHUNK_SHA = 'a03a5903dd52b17eb78411e482a210a730e2cb086cead7ba747374af2c65ab5a'
const CDN_DECLARATION = 'https://static.zohocdn.com/recruit/embed_careers_site/javascript/v1.0/embed_jobs.5a71e72320d517a462350c6022ccfe36.js'
const COMMON_URL = 'https://static.zohocdn.com/recruit/javascript/career-website-common.11c660ed9c1aa8a0d7ce33fe771a41f8.js'
const PROGRAM_SHA = '247f6bd23192b3861379d208dd9d7b6bc7d1205da665757e99063b0ad69ca05b'
const CHATBOT_SHA = 'b6e74fa173e95c0bd367352310276e53a53bb1bd909cc7156532f78538cbb2b6'
const DETAIL_CONTEXT_SHA = 'b923b63cdc689efe2aca1cf6cfcfec540b7ddb17782e9b652854179d67050dc2'
const CONFIG_PINS = { pageJson: '7308670ef2ae2d71a004e43a4f61c0802109e893b82c98c6c5f7c3a9c50c758f',
  moduleMeta: '59c648a58dca9c3f6403de95285a9ba3ae85492477389706c03ec4c09420e4d5' }
const FIRST_ID = '89246000010545109', FIRST_TITLE = 'Engineering Manager - VCU and Cluster'
const FIRST_REQUEST = BOARD + '/' + FIRST_ID + '/Engineering-Manager---VCU-and-Cluster?source=CareerSite'
const FIRST_CANONICAL = BOARD + '/' + FIRST_ID + '/Engineering-Manager-VCU-and-Cluster?source=CareerSite'
const sha = value => createHash('sha256').update(value).digest('hex')
const failure = message => Error('Ultraviolette current layout3: ' + message)
const need = (ok, message) => { if (!ok) throw failure(message) }
const incomplete = () => ({ sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  companyGlobalTotal: null, companyIndiaTotal: null, storeRuntimeQualified: false, browserRenderingQualified: false })
const elements = node => node.children.filter(child => typeof child !== 'string')
const all = node => [node, ...elements(node).flatMap(all)]
const unique = (values, label) => { need(values.length === 1, 'Missing or ambiguous ' + label); return values[0] }
const direct = (node, tag) => unique(elements(node).filter(child => child.tag === tag), 'direct ' + tag)
const dataObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const safeKeys = new Set(['__proto__', 'constructor', 'prototype'])
function safeData(value, depth = 0) {
  need(depth <= 128, 'Native data nesting exceeds limit')
  if (value === null || ['string', 'boolean'].includes(typeof value)) return value
  if (typeof value === 'number') { need(Number.isFinite(value), 'Non-finite native data'); return value }
  need(typeof value === 'object', 'Nonliteral native data')
  for (const [key, item] of Object.entries(value)) {
    need(!safeKeys.has(key), 'Unsafe native data key')
    safeData(item, depth + 1)
  }
  return value
}
const jsonData = text => safeData(readLiteralModel(text).value)
function bounded(value, label, max = 4 * 1024 * 1024) {
  need(typeof value === 'string' && value.length > 0 && Buffer.byteLength(value) <= max, 'Missing or excessive ' + label)
  return value
}
function readPublisherDeclaration(html) {
  const doc = nativeDocument(html), nodes = all(doc.root)
  need(!nodes.some(node => node.tag === 'base'), 'Publisher base override')
  const script = unique(nodes.filter(node => node.tag === 'script' && /^\/_next\/static\/chunks\/pages\/careers-[a-z\d]+\.js$/.test(node.attrs.src || '')), 'publisher careers chunk')
  need(!script.inactive && ['', 'text/javascript', 'application/javascript', 'module'].includes((script.attrs.type || '').trim().toLowerCase())
    && !Object.hasOwn(script.attrs, 'nomodule'), 'Inactive publisher chunk')
  for (const id of ['__NEXT_DATA__', '__next', 'rec_job_listing_div']) {
    need(!unique(nodes.filter(node => node.attrs.id === id), 'publisher ' + id).inactive, 'Inactive publisher carrier')
  }
  return { chunkUrl: new URL(script.attrs.src, ENTRY).href }
}

const expression = source => parse('(' + source + ')', { ecmaVersion: 'latest' }).body[0].expression
const clean = value => Array.isArray(value) ? value.map(clean) : value && typeof value === 'object'
  ? Object.fromEntries(Object.entries(value).filter(([key]) => !['start', 'end', 'raw'].includes(key)).map(([key, item]) => [key, clean(item)])) : value
const same = (actual, expected, label) => assert.deepEqual(clean(actual), clean(expected), label)
const member = (node, object, property) => node?.type === 'MemberExpression' && !node.computed && !node.optional
  && node.object?.type === 'Identifier' && node.object.name === object && node.property?.type === 'Identifier' && node.property.name === property
const identifier = (node, name) => node?.type === 'Identifier' && node.name === name
const only = (values, message) => { assert.equal(values.length, 1, message); return values[0] }
const props = node => {
  assert.equal(node?.type, 'ObjectExpression', 'Expected literal property map')
  const result = new Map()
  for (const property of node.properties) {
    assert.equal(property.type, 'Property'); assert.equal(property.kind, 'init')
    assert.equal(property.computed, false); assert.equal(property.method, false); assert.equal(property.shorthand, false)
    const key = property.key.type === 'Identifier' ? property.key.name : property.key.value
    assert(['string', 'number'].includes(typeof key)); assert(!result.has(String(key)), 'Duplicate literal property')
    result.set(String(key), property.value)
  }
  return result
}
const factory = node => {
  const callee = node?.callee
  return node?.type === 'CallExpression' && !node.optional && callee?.type === 'SequenceExpression'
    && callee.expressions.length === 2 && callee.expressions[0].type === 'Literal' && callee.expressions[0].value === 0
    && ['jsx', 'jsxs'].some(name => member(callee.expressions[1], 'r', name)) && node.arguments.length === 2
}
function renderedWidget(root) {
  const stack = [root], matches = []
  let visited = 0
  while (stack.length) {
    const node = stack.pop()
    if (++visited > 2000) throw Error('Rendered component bound exceeded')
    if (node?.type === 'ArrayExpression') { stack.push(...node.elements); continue }
    if (!factory(node)) continue
    const [tag, properties] = node.arguments
    const fragment = member(tag, 'r', 'Fragment')
    if (!fragment && (tag?.type !== 'Literal' || typeof tag.value !== 'string'
      || ['template', 'noscript', 'script', 'style', 'textarea', 'iframe'].includes(tag.value))) continue
    const values = props(properties)
    if (values.has('hidden') || values.has('inert') || values.has('aria-hidden')) continue
    const className = values.get('className')
    if (className && (className.type !== 'Literal' || typeof className.value !== 'string'
      || /(?:^|\s)(?:hidden|invisible)(?:\s|$)/.test(className.value))) continue
    // No styled ancestor is needed by this exact retained widget path.
    if (values.has('style')) continue
    if (tag?.value === 'div' && values.get('id')?.type === 'Literal' && values.get('id').value === 'rec_job_listing_div') {
      assert.equal(values.has('children'), false, 'Expected empty native widget container')
      matches.push(node)
    }
    if (values.has('children')) stack.push(values.get('children'))
  }
  return only(matches, 'One unconditional rendered native widget is required')
}

function publisherContext(publisher) {
  const declaration = readPublisherDeclaration(publisher)
  assert.equal(declaration.chunkUrl, CURRENT_CHUNK_URL)
  const doc = nativeDocument(publisher)
  const next = only(doc.nodes(node => node.tag === 'script' && node.attrs.id === '__NEXT_DATA__'), 'Unique active Next page data')
  assert.equal(next.attrs.type, 'application/json')
  const pageData = jsonData(next.raw)
  assert.equal(pageData.page, '/careers'); assert.equal(pageData.isFallback, false)
  const canonical = only(doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'Unique canonical URL')
  assert.equal(canonical.attrs.href, ENTRY)
  const renderedRoot = only(doc.nodes(node => node.tag === 'div' && node.attrs.id === '__next'), 'Unique rendered Next root')
  only(doc.nodes(node => node.tag === 'div' && node.attrs.id === 'rec_job_listing_div', renderedRoot), 'One active publisher widget in Next root')
  return { declaration, pageData }
}

// The staged program reader pins the complete chunk before this rooted AST path.
function qualifyCurrentPublisherChunk(publisher, chunk) {
  const { pageData } = publisherContext(publisher)
  const program = parse(chunk, { ecmaVersion: 'latest', sourceType: 'script' })
  const statement = only(program.body, 'One webpack chunk expression')
  assert.equal(statement.type, 'ExpressionStatement')
  const push = statement.expression
  assert.equal(push.type, 'CallExpression'); assert.equal(push.optional, false)
  assert.equal(push.callee.type, 'MemberExpression'); assert.equal(push.callee.computed, false)
  assert(identifier(push.callee.property, 'push'))
  same(push.callee.object, expression('self.webpackChunk_N_E=self.webpackChunk_N_E||[]'), 'Current webpack receiver')
  const payload = only(push.arguments, 'One webpack payload')
  assert.equal(payload.type, 'ArrayExpression'); assert.equal(payload.elements.length, 3)
  same(payload.elements[0], expression('[1698]'), 'Current chunk ID')
  const modules = props(payload.elements[1])
  same(payload.elements[2], expression('function(e){e.O(0,[5638,9096,2937,9790,2888,9774,179],function(){return e(e.s=76441)}),_N_E=e.O()}'), 'Current entry-module startup')
  same(modules.get('76441'), expression('function(e,t,s){(window.__NEXT_P=window.__NEXT_P||[]).push(["/careers",function(){return s(95434)}])}'), 'Careers registration must load current page module')
  const page = modules.get('95434')
  assert.equal(page?.type, 'FunctionExpression')
  assert.deepEqual(page.params.map(node => node.name), ['e', 't', 's'])
  const exportSignature = expression('s.r(t),s.d(t,{__N_SSP:function(){return M},default:function(){return k}})')
  const exports = page.body.body.filter(node => node.type === 'ExpressionStatement' && node.expression?.type === 'SequenceExpression'
    && node.expression.expressions.some(part => part.type === 'CallExpression' && member(part.callee, 's', 'd')))
  same(only(exports, 'One current page export declaration').expression, exportSignature, 'Default component export')
  const bindings = new Map()
  for (const node of page.body.body) if (node.type === 'VariableDeclaration') for (const binding of node.declarations) {
    if (binding.id.type !== 'Identifier') continue
    assert(!bindings.has(binding.id.name), 'Unique top-level page binding')
    bindings.set(binding.id.name, { binding, statement: node })
  }
  same(bindings.get('r')?.binding.init, expression('s(24246)'), 'Current JSX import binding')
  same(bindings.get('n')?.binding.init, expression('s(27378)'), 'Current React hook import binding')
  const componentBinding = bindings.get('k')
  assert(componentBinding); assert.equal(componentBinding.statement, page.body.body.at(-1), 'Exported component must be the final page declaration')
  const component = componentBinding.binding.init
  assert.equal(component.type, 'ArrowFunctionExpression'); assert.equal(component.async, false); assert.equal(component.params.length, 0)
  assert.equal(component.body.type, 'BlockStatement')
  const returned = only(component.body.body.filter(node => node.type === 'ReturnStatement'), 'One direct component return')
  assert.equal(returned, component.body.body.at(-1))
  assert.equal(returned.argument?.type, 'SequenceExpression'); assert.equal(returned.argument.expressions.length, 2)
  const effect = returned.argument.expressions[0]
  const expectedEffect = expression('(0,n.useEffect)(()=>{let e=document.createElement("script");e.src="' + CDN_DECLARATION
    + '",e.onload=()=>{window.rec_embed_js&&window.rec_embed_js.load({widget_id:"rec_job_listing_div",page_name:"Careers",source:"CareerSite",site:"https://ultraviolette.zohorecruit.in",empty_job_msg:"No current Openings"})},document.body.appendChild(e)},[])')
  same(effect, expectedEffect, 'Exact direct effect: created script, literal src, same-element onload and append')
  const widget = renderedWidget(returned.argument.expressions[1])
  return { publisherUrl: ENTRY, chunkUrl: CURRENT_CHUNK_URL, page: pageData.page, buildId: pageData.buildId,
    chunkId: 1698, registrationModule: 76441, pageModule: 95434, defaultExport: 'k',
    effectRange: { start: effect.start, end: effect.end }, widgetRange: { start: widget.start, end: widget.end },
    declaredScriptUrl: CDN_DECLARATION, boardUrl: BOARD, scriptFetched: false,
    qualification: 'Pinned publisher -> directly declared webpack chunk -> startup -> /careers registration -> default component -> direct effect -> same-element literal script/onload/append -> unconditional rendered native widget',
    note: 'Non-executing static binding; no CDN, board API, job, country, inventory or runtime execution claim' }
}

const expectedBootstrap = [
  'var csrfParamName = "crmcsrfparam", csrfToken = "<retained-literal>";',
  'var moduleApiMapping = {};',
  'var idModuleMapping = {}, moduleRecordMapping = {}, apiModuleNameMapping = {}, isMobile = false, isChatbotFeatureAvailable = true, isCBEnabledByUser = true;',
  'var CVRCust = {};',
  'var page_id = "89246000000256642", portalPageJson, moduleMeta, jobs, meta, Crm;',
  'var groupInfo = {}, facets = [];',
  'document.addEventListener("DOMContentLoaded", function() {',
  'initializeJobList();',
  'var module = store.pushPayload("module", moduleMeta);',
  'store.addField(moduleRecordMapping.Potentials.id, "$presence", "boolean", {"default":true});',
  'store.pushPayload(module[0].id, jobs);',
  'renderJobListing(module[0].id);',
  'CookieConsentUtil?.pushListPageGtmEvent(meta.page_name);',
  '});'
].join('\n')
const expected = clean(parse(expectedBootstrap, { ecmaVersion: 'latest', sourceType: 'script' }))

function ownedDocument(html, kind) {
  const doc = nativeDocument(html), nodes = all(doc.root)
  need(!nodes.some(node => node.tag === 'base'), 'Unreviewed document base')
  const root = direct(doc.root, 'html'), head = direct(root, 'head'), body = direct(root, 'body')
  need(elements(doc.root).length === 1 && elements(root).length === 2, 'Alternate document owner')
  need(!root.inactive && !head.inactive && !body.inactive, 'Inactive document owner')
  assert.deepEqual(root.attrs, { lang: 'en' }); assert.deepEqual(head.attrs, {})
  assert.deepEqual(body.attrs, { class: kind === 'board' ? 'cw-spmenu-push font-lato' : 'cw-pages font-lato',
    'data-custom-font-family': '', style: '--app-font-family: Lato, sans-serif;' })
  const chatbot = direct(head, 'html'), chatHead = direct(chatbot, 'head'), chatBody = direct(chatbot, 'body')
  need(!chatbot.inactive && elements(chatbot).length === 2, 'Chatbot context owner')
  for (const node of [chatbot, chatHead, chatBody]) assert.deepEqual(node.attrs, {})
  for (const [tag, owners] of [['html', [root, chatbot]], ['head', [head, chatHead]], ['body', [body, chatBody]]]) {
    const observed = nodes.filter(node => node.tag === tag)
    need(observed.length === owners.length && observed.every(node => owners.includes(node)), 'Unqualified ' + tag + ' owner')
  }
  const fragment = doc.outer(chatbot)
  need(Buffer.byteLength(fragment) === 40851 && sha(fragment) === CHATBOT_SHA, 'Nested chatbot fragment changed')
  const metadata = property => {
    const node = unique(nodes.filter(item => item.tag === 'meta' && item.attrs.property === property), property)
    need(head.children.includes(node) && !node.inactive, 'Metadata root ownership')
    return node.attrs.content
  }
  need(metadata('og:site_name') === LEGAL_EMPLOYER, 'Native employer changed')
  const mount = unique(nodes.filter(node => node.attrs.id === 'career-website-main'), 'native mount')
  need(body.children.includes(mount) && !mount.inactive && mount.tag === 'div', 'Native mount owner')
  assert.deepEqual(mount.attrs, kind === 'board' ? { id: 'career-website-main', class: 'cw-live', 'data-candidateloginsession': '' } : { id: 'career-website-main' })
  need(mount.children.every(child => typeof child === 'string' && !child.trim()), 'Native mount is not empty')
  const common = unique(nodes.filter(node => node.tag === 'script' && node.attrs.src?.includes('career-website-common')), 'common program declaration')
  need(head.children.includes(common) && !common.inactive && !(common.raw || '').trim(), 'Common program owner')
  assert.deepEqual(common.attrs, { src: COMMON_URL, type: 'text/javascript', crossorigin: 'anonymous' })
  return { doc, nodes, head, body, common, metadata }
}

const metadataContext = {
  employee_portal: false, show_cookie_consent: true, powered_by: true, is_privacy_enable: true, language: 'en_US',
  source: 'CareerSite', chatbotName: 'zohorecruit', _position_filled: 'zr.pos.fil', page_id: '89246000000256642',
  is_chatbot_available: true,
  privacy_message: { en_US: 'Ultraviolette Automotive Private Limited collects and processes personal data in accordance with applicable data protection laws. ' },
  page_name: 'Careers', portal_url: 'https://ultraviolette.zohorecruit.in', hide_visit_website: false,
  portal_user: { is_loggedin: false }, is_system: true, recruit_home: 'https://www.zoho.in/recruit',
  jobalert: { email_template_id: '89246000008137005', max_jobalert_allowed: 3, enabled: true }, time_zone: '+05.30',
  org_info: { mode: 0, website: 'https://www.ultraviolette.com/', public_description: true, company_name: LEGAL_EMPLOYER,
    description: '<br />', id: '89246000000256518', type: 'internal', hide_company_name: false },
  list_url: BOARD, hide_share: false, is_chatbot_enabled: true, date_format: 'MM/dd/yyyy', _no_longer: 'zr.pos.no.act', chatbotPortalId: '60006457752'
}
// Strict literal objects have null prototypes. Compare their own data values
// without changing native record retention or granting authority to extra keys.
function sameData(left, right) {
  if (left === right) return true
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object' || Array.isArray(left) !== Array.isArray(right)) return false
  const keys = Object.keys(left)
  return keys.length === Object.keys(right).length && keys.every(key => Object.hasOwn(right, key) && sameData(left[key], right[key]))
}
function publicMetadata(meta, kind) {
  need(dataObject(meta), 'Missing public metadata')
  need(meta.employee_portal === false && meta.portal_user?.is_loggedin === false, 'Non-public native context')
  need(!Object.hasOwn(meta, 'external_url') && !Object.hasOwn(meta, 'internal_list_url'), 'Native route override')
  need(meta.page_name === 'Careers' && meta.page_id === '89246000000256642' && meta.source === 'CareerSite'
    && meta.list_url === BOARD && meta.portal_url === new URL(BOARD).origin, 'Native page/tenant/source changed')
  const org = meta.org_info
  need(org?.id === '89246000000256518' && org.company_name === LEGAL_EMPLOYER && org.type === 'internal'
    && org.website === 'https://www.ultraviolette.com/' && org.hide_company_name === false, 'Native organization changed')
  need(meta.date_format === 'MM/dd/yyyy', 'Native date format changed')
  const extras = kind === 'board' ? ['register_info'] : ['detail_url', 'webform_id', 'shorten_url']
  const context = Object.fromEntries(Object.entries(meta).filter(([key]) => !extras.includes(key)))
  need(sameData(context, metadataContext), 'Unreviewed native public metadata context')
  if (kind === 'board') need(sameData(meta.register_info, { candidate_portal: '/candidateportal' }), 'Native public portal context changed')
  else need(meta.webform_id === '89246000000256648' && typeof meta.shorten_url === 'string'
    && /^https:\/\/zrec\.in\/[a-z\d]+\?source=CareerSite$/i.test(meta.shorten_url), 'Native detail metadata context changed')
}
function nativeModules(modules) {
  need(Array.isArray(modules) && modules[0]?.api_name === 'Job_Openings' && modules[0]?.module_name === 'Potentials'
    && modules[0]?.id === '89246000000002481', 'Native module identity changed')
  need(modules.every(item => dataObject(item) && typeof item.id === 'string')
    && new Set(modules.map(item => item.id)).size === modules.length, 'Duplicate native module')
}
// Exact projection from the complete pinned public getJobViewUrl helper. The
// literal hyphen remains outside the replacement class; no canonical guessing.
// eslint-disable-next-line no-useless-escape -- Preserve the reviewed native character class.
const nativeURL = (row, meta) => meta.list_url + '/' + row.id + '/' + encodeURIComponent(row.Posting_Title.replace(/["\~`!@#$%^&\*\(\)=+\[\]\{\}\|:;<>\\\/,\.\?'\s]+/g, '-')) + '?source=' + encodeURIComponent(meta.source)
function roleIdentity(row) {
  need(dataObject(row) && typeof row.id === 'string' && /^\d{8,30}$/.test(row.id)
    && typeof row.Posting_Title === 'string' && row.Posting_Title.trim().length > 0 && row.Posting_Title.length <= 500, 'Invalid native role identity')
  need(!Object.keys(row).some(key => key.startsWith('$')), 'Unreviewed native row producer override')
}
const indiaStates = new Set('Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chhattisgarh|Goa|Gujarat|Haryana|Himachal Pradesh|Jharkhand|Karnataka|Kerala|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Punjab|Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|Uttar Pradesh|Uttarakhand|West Bengal|Andaman and Nicobar Islands|Chandigarh|Dadra and Nagar Haveli and Daman and Diu|Delhi|Jammu and Kashmir|Ladakh|Lakshadweep|Puducherry'.toLowerCase().split('|'))
const foreignStates = new Map([['california', 'United States'], ['ca', 'United States'], ['ontario', 'Canada'], ['on', 'Canada'], ['quebec', 'Canada'], ['british columbia', 'Canada']])
const geographical = /country|countrie|state|province|location|address|city|postal|zip|region|office|workplace|remote/i
const geographyFields = new Set(['Country', 'Country1', 'City', 'State', 'Zip_Code'])
const listingFields = new Set(['Posting_Title', 'Is_Locked', 'City', 'Industry', 'Job_Description', 'Job_Type', 'Job_Opening_Name',
  'State', 'Country', 'Country1', 'id', 'Publish', 'Date_Opened', 'Keep_on_Career_Site'])
const detailFields = new Set([...listingFields, 'Job_Opening_ID', 'Zip_Code'])
function recordHolds(row, kind) {
  const holds = new Set(), allowed = kind === 'listing' ? listingFields : detailFields
  if (row.Publish !== true) holds.add('native-unpublished')
  if (row.Is_Locked !== false) holds.add('native-locked')
  for (const key of Object.keys(row)) {
    if (geographical.test(key) && !geographyFields.has(key)) holds.add('unreviewed-native-geographic-field')
    if (!allowed.has(key)) holds.add(kind === 'detail' ? 'unreviewed-native-detail-field' : 'unreviewed-native-listing-field')
  }
  const values = [row.Country, row.Country1].filter(value => value != null && value !== '')
  const countries = values.map(nativeCountryName), country = countries[0] || null
  if (!country || countries.some(value => value !== country)) holds.add('native-geography-contradiction')
  if (country !== 'India') holds.add('not-explicit-india')
  for (const key of ['City', 'State']) if (row[key] != null && row[key] !== '') {
    if (typeof row[key] !== 'string') { holds.add('unreviewed-native-geographic-field'); continue }
    const explicit = nativeLocationCountryName(row[key])
    if (explicit && explicit !== country) holds.add('native-geography-contradiction')
  }
  let state = null
  if (typeof row.State === 'string' && row.State.trim()) {
    const name = row.State.trim().toLowerCase()
    const stateCountry = indiaStates.has(name) ? 'India' : foreignStates.get(name) || nativeLocationCountryName(row.State)
    if (!stateCountry) holds.add('unreviewed-native-state')
    else if (stateCountry !== country) holds.add('native-geography-contradiction')
    else state = row.State
  }
  return { holds: [...holds], country, state }
}

function publisherProgram(input) {
  bounded(input.publisherHtml, 'publisher', 512 * 1024); bounded(input.publisherChunk, 'publisher chunk', 512 * 1024)
  need(Buffer.byteLength(input.publisherChunk) === 19130 && sha(input.publisherChunk) === CURRENT_CHUNK_SHA, 'Current publisher program changed')
  return qualifyCurrentPublisherChunk(input.publisherHtml, input.publisherChunk)
}

// Declaration qualification alone never returns roles or inventory authority.
function boardContext(input) {
  const owner = ownedDocument(bounded(input.boardHtml, 'board'), 'board')
  need(owner.metadata('og:url') === BOARD, 'Board canonical identity changed')
  const values = new Map()
  for (const id of ['pageJson', 'moduleMeta', 'jobs', 'meta']) {
    const node = unique(owner.nodes.filter(item => item.attrs.id === id), 'native input ' + id)
    need(!node.inactive && node.tag === 'input' && owner.body.children.includes(node), 'Native input ownership')
    assert.deepEqual(Object.keys(node.attrs).sort(), ['id', 'type', 'value'])
    need(node.attrs.type === 'hidden', 'Native input type changed')
    if (CONFIG_PINS[id]) need(sha(node.attrs.value) === CONFIG_PINS[id], 'Native ' + id + ' configuration changed')
    values.set(id, jsonData(node.attrs.value))
  }
  const page = values.get('pageJson'), modules = values.get('moduleMeta'), rows = values.get('jobs'), meta = values.get('meta')
  const blocks = page?.detail?.section?.data
  need(Array.isArray(blocks) && blocks.length === 1, 'Native block selection changed')
  const block = blocks[0]
  need(block.blocktype === 'jobs' && block.sysname === 'jobs' && block.isenabled === true && block.layout === 3
    && block.detaillayout === 2 && block.remote === false, 'Unreviewed native layout branch')
  need(page.detail.section.header.links.some(link => link.linkurl === 'https://www.ultraviolette.com/careers/'), 'Official backlink changed')
  nativeModules(modules); publicMetadata(meta, 'board')
  const bootstrap = unique(owner.nodes.filter(node => node.tag === 'script' && !node.attrs.src
    && /initializeJobList|renderJobListing/.test(node.raw || '')), 'board bootstrap')
  need(!bootstrap.inactive && owner.head.children.includes(bootstrap) && Object.keys(bootstrap.attrs).length === 0
    && owner.common.start < bootstrap.start && bootstrap.start < owner.body.start, 'Board bootstrap owner/order')
  const actual = clean(parse(bootstrap.raw, { ecmaVersion: 'latest', sourceType: 'script' }))
  const token = actual.body[0]?.declarations?.[1]
  need(token?.id?.name === 'csrfToken' && token.init?.type === 'Literal' && typeof token.init.value === 'string' && token.init.value.length > 0, 'Token data slot changed')
  token.init.value = '<retained-literal>'
  need(isDeepStrictEqual(actual, expected), 'Board initialization and store producer changed')
  // A safety limit on literal observations, never a source inventory total.
  const cap = input.maxNativeCandidates ?? 1000
  need(Number.isSafeInteger(cap) && cap >= 1 && cap <= 2000 && Array.isArray(rows) && rows.length <= cap, 'Native candidate bound exceeded')
  rows.forEach(roleIdentity)
  need(new Set(rows.map(row => row.id)).size === rows.length, 'Duplicate native role ID')
  return { rows, meta }
}
function boardModel(input) {
  publisherProgram(input)
  bounded(input.program, 'common program')
  need(Buffer.byteLength(input.program) === 2398675 && sha(input.program) === PROGRAM_SHA, 'Current common program changed')
  const { rows, meta } = boardContext(input)
  const urls = Object.create(null), observations = rows.map(row => {
    urls[row.id] = nativeURL(row, meta)
    return { nativeRoleId: row.id, sourceUrl: urls[row.id], ...recordHolds(row, 'listing') }
  })
  return { ...incomplete(), rows, urls, observations, layout: 3, detailLayout: 2 }
}

function astLiteral(node, depth = 0) {
  need(node && depth <= 128, 'Missing or excessive native literal')
  if (node.type === 'Literal') {
    need(!node.regex && !node.bigint && (node.value === null || ['string', 'boolean', 'number'].includes(typeof node.value)), 'Non-data native literal')
    return safeData(node.value)
  }
  if (node.type === 'ArrayExpression') return node.elements.map(item => astLiteral(item, depth + 1))
  if (node.type === 'ObjectExpression') {
    const value = Object.create(null)
    for (const property of node.properties) {
      need(property.type === 'Property' && property.kind === 'init' && !property.computed && !property.method && !property.shorthand, 'Nonliteral native property')
      const key = property.key.type === 'Identifier' ? property.key.name : property.key.type === 'Literal' ? property.key.value : null
      need(typeof key === 'string' && !safeKeys.has(key) && !Object.hasOwn(value, key), 'Duplicate or unsafe native key')
      value[key] = astLiteral(property.value, depth + 1)
    }
    return value
  }
  need(node.type === 'CallExpression' && !node.optional && member(node.callee, 'JSON', 'parse')
    && node.arguments.length === 1 && node.arguments[0]?.type === 'Literal' && typeof node.arguments[0].value === 'string', 'Nonliteral native initializer')
  return jsonData(node.arguments[0].value)
}
function detailProgram(owner) {
  const script = unique(owner.nodes.filter(node => node.tag === 'script' && !node.attrs.src && /\bvar\s+jobs\s*=/.test(node.raw || '')), 'detail model script')
  need(!script.inactive && owner.head.children.includes(script) && Object.keys(script.attrs).length === 0
    && owner.common.start < script.start && script.start < owner.body.start, 'Detail model ownership/order')
  const program = parse(script.raw, { ecmaVersion: 'latest', sourceType: 'script' }), declarations = new Map()
  for (const statement of program.body) if (statement.type === 'VariableDeclaration') for (const declaration of statement.declarations) {
    need(declaration.id.type === 'Identifier' && !declarations.has(declaration.id.name), 'Ambiguous top-level native declaration')
    declarations.set(declaration.id.name, declaration.init)
  }
  const names = ['csrfToken', 'jobs', 'public_attachments_info', 'meta'], replacements = names.map(name => {
    const node = declarations.get(name)
    need(node, 'Missing direct native declaration ' + name)
    return { name, node }
  })
  const token = declarations.get('csrfToken')
  need(token.type === 'Literal' && typeof token.value === 'string' && token.value.length > 0, 'Invalid unused native token slot')
  let context = script.raw
  for (const { name, node } of replacements.sort((a, b) => b.node.start - a.node.start)) context = context.slice(0, node.start) + '<' + name + '>' + context.slice(node.end)
  need(sha(context) === DETAIL_CONTEXT_SHA, 'Original detail initializer/configuration changed')
  const rows = astLiteral(declarations.get('jobs')), meta = astLiteral(declarations.get('meta'))
  const attachments = astLiteral(declarations.get('public_attachments_info'))
  const page = astLiteral(declarations.get('portalPageJson')), modules = astLiteral(declarations.get('moduleMeta'))
  nativeModules(modules); publicMetadata(meta, 'detail')
  const block = unique(page?.detail?.section?.data || [], 'detail page block')
  need(block.blocktype === 'jobs' && block.layout === 3 && block.detaillayout === 2 && block.isenabled === true && block.remote === false, 'Native detail layout changed')
  need(astLiteral(declarations.get('page_id')) === '89246000000256642', 'Native detail page identity changed')
  need(Array.isArray(rows) && rows.length === 1, 'Ambiguous native detail roles')
  roleIdentity(rows[0])
  return { row: rows[0], meta, attachments }
}
function exactRoleURL(value, id) {
  need(typeof value === 'string', 'Missing native URL')
  const url = new URL(value)
  need(url.href === value && url.origin === new URL(BOARD).origin && !url.username && !url.password && !url.hash
    && url.search === '?source=CareerSite' && new RegExp('^/jobs/Careers/' + id + '/[^/]+$').test(url.pathname), 'Native URL identity changed')
}
function originalCriteria(listing, detail, holds) {
  let criteria = { sourceDescription: null, jobDescription: null, sourceDescriptionHTML: detail.Job_Description,
    sourceDescriptionLines: [], sourceDetailComplete: false, sourceDetailFailureKind: 'native-criteria-unqualified' }
  try {
    bounded(detail.Job_Description, 'original criteria', 256 * 1024)
    const nodes = all(nativeDocument(detail.Job_Description).root), allowed = new Set(['root', 'b', 'br', 'div', 'p', 'span', 'u'])
    for (const node of nodes) {
      need(allowed.has(node.tag) && !node.inactive, 'Unreviewed original criteria presentation')
      for (const [key, value] of Object.entries(node.attrs)) need(node.tag === 'span' && key === 'id' && value === 'spandesc', 'Unreviewed original criteria attribute')
    }
    need(typeof listing.Job_Description === 'string' && all(nativeDocument(listing.Job_Description).root).length === 1, 'Listing description is not plaintext')
    criteria = readOriginalNativeCriteria(detail.Job_Description, failure)
    if (!criteria.sourceDetailComplete) holds.add('native-criteria-unqualified')
    else if (listing.Job_Description.replace(/\s+/g, ' ').trim() !== criteria.sourceDescription.replace(/\s+/g, ' ').trim()) holds.add('native-full-criteria-mismatch')
  } catch { holds.add('native-criteria-unqualified') }
  return criteria
}
function detailModel(input) {
  const board = boardModel(input), listing = unique(board.rows.filter(row => row.id === input.nativeRoleId), 'requested listing role')
  need(input.requestedUrl === board.urls[listing.id] && input.responseUrl === input.requestedUrl, 'Requested/response native URL changed')
  exactRoleURL(input.requestedUrl, listing.id)
  const owner = ownedDocument(bounded(input.detailHtml, 'detail'), 'detail'), model = detailProgram(owner), row = model.row
  need(row.id === listing.id && row.Posting_Title === listing.Posting_Title, 'Native listing/detail identity changed')
  need(owner.metadata('og:title') === LEGAL_EMPLOYER + ' - ' + row.Posting_Title + ' in ' + row.City, 'Native detail title metadata changed')
  const canonical = owner.metadata('og:url')
  need(canonical === model.meta.detail_url, 'Native canonical declarations disagree')
  exactRoleURL(canonical, listing.id)
  const geography = recordHolds(row, 'detail'), listingObservation = board.observations.find(item => item.nativeRoleId === listing.id)
  const holds = new Set([...listingObservation.holds, ...geography.holds])
  const observedPair = listing.id === FIRST_ID && listing.Posting_Title === FIRST_TITLE
    && input.requestedUrl === FIRST_REQUEST && canonical === FIRST_CANONICAL
  if (canonical !== input.requestedUrl && !observedPair) holds.add('unreviewed-native-canonical-pair')
  for (const key of Object.keys(listing)) if (key !== 'Job_Description'
    && (!Object.hasOwn(row, key) || !isDeepStrictEqual(listing[key], row[key]))) holds.add('native-list-detail-mismatch')
  if (model.attachments !== null) holds.add('unread-native-attachments')
  const criteria = originalCriteria(listing, row, holds)
  return { ...incomplete(), nativeRoleId: row.id, sourceUrl: input.requestedUrl, canonicalUrl: canonical,
    nativeListingRecord: listing, nativeDetailRecord: row, country: geography.country, state: geography.state,
    criteria, holds: [...holds], eligibleIndiaRole: holds.size === 0 && geography.country === 'India' && criteria.sourceDetailComplete,
    postingDate: null, nativeDateOpened: row.Date_Opened ?? null, nativeDateOpenedIsPublicationDate: false, experienceRequired: null }
}
function guarded(read, input) {
  try { return read(input) }
  catch (error) {
    if (error.message?.startsWith('Ultraviolette current layout3:')) throw error
    // Assertions/parsers cannot leak raw model/token values through their text.
    throw failure('Native declaration or literal validation failed')
  }
}
export const readCurrentLayout3Board = input => guarded(boardModel, input)
export const readCurrentLayout3Detail = input => guarded(detailModel, input)
export const readCurrentLayout3Publisher = input => guarded(value => {
  const { declaration } = publisherContext(bounded(value.publisherHtml, 'publisher', 512 * 1024))
  return { publisherUrl: ENTRY, chunkUrl: declaration.chunkUrl }
}, input)
export const readCurrentLayout3PublisherProgram = input => guarded(value => {
  publisherProgram(value)
  return { boardUrl: BOARD }
}, input)
export const readCurrentLayout3Declaration = input => guarded(value => {
  publisherProgram(value)
  boardContext(value)
  return { commonUrl: COMMON_URL }
}, input)
