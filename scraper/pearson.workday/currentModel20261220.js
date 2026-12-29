import { isDeepStrictEqual } from 'node:util'
import { readNativeDocument, decodeNativeEntities } from '../../scraper-support/utils/activeNativeHtml.js'
import { readLiteralModel } from '../../scraper-support/native-sources/literalModel.js'
import { need, nativePageURL } from './currentAuthority20261220.js'

const norm = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const object = value => value && typeof value === 'object' && !Array.isArray(value)
const empty = value => value == null || value === '' || Array.isArray(value) && value.every(empty)
const count = value => Number.isSafeInteger(value) && value >= 0 && value <= 100000
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const walk = node => [node, ...node.children.filter(value => typeof value !== 'string').flatMap(walk)]
const keys = text => new Set(text.split(/\s+/).filter(Boolean))
const listingFields = keys(`GeoLocation _version_ all_locations assets buid city_exact city_slab_exact company_buid_slab company_buid_slab_exact company_exact company_member company_slab_exact country_ac country_exact country_short_exact country_slab_exact date_added date_new date_updated description django_ct django_id federal_contractor guid id is_posted job_category job_shift job_type lat_long_buid_slab_exact location_exact network on_sites onet_exact other reqid salted_date score title_exact title_slab_exact title_slug`)
const nativeFields = keys(`GeoLocation all_locations apply_info assets audiences buid city city_ac city_exact city_slab city_slab_exact city_slug company company_ac company_canonical_microsite company_canonical_microsite_exact company_digital_strategies_customer company_enhanced company_exact company_member company_slab company_slab_exact country country_ac country_exact country_short country_short_exact country_slab country_slab_exact country_slug date_added date_added_exact date_new date_new_exact date_updated date_updated_exact default_facet_tags description django_ct django_id facet_hash featured_facet_tags federal_contractor full_address full_loc full_loc_exact google_place_id guid html_description id internal_tags is_posted job_category job_function job_shift job_source_name job_type lat_long_buid_slab lat_long_buid_slab_exact link location location_exact location_info location_name mapped_moc on_sites onet onet_exact other reqid salted_date standard_facet_tags state state_ac state_exact state_short state_short_exact state_slab state_slab_exact state_slug street_name street_number text title title_ac title_exact title_slab title_slab_exact title_slug uid zipcode`)
const sameFields = ['guid', 'id', 'buid', 'reqid', 'title_exact', 'title_slug', 'company_exact', 'country_exact', 'country_short_exact', 'city_exact', 'location_exact', 'description', 'job_category', 'job_type', 'job_shift', 'other', 'date_added', 'date_new', 'date_updated']
const contextFields = ['job_category', 'job_type', 'job_shift', 'job_function']
export const PERSONAL_EMAIL_NOTICE = 'For security reasons, please use a personal email address that only you can access. Shared or group emails should not be used when applying.'

function knownFields(record, allowed, label) {
  need(object(record), 'missing ' + label)
  for (const key of Object.keys(record)) need(allowed.has(key), 'unreviewed ' + label + ' field: ' + key)
}

function identity(record, config, india) {
  need(/^[A-F0-9]{32}$/.test(record.guid) && record.id === 'seo.joblisting.' + record.guid
    && typeof record.reqid === 'string' && record.reqid.trim().length > 0 && record.reqid.length <= 200
    && record.django_ct === 'seo.joblisting', 'native role identity differs')
  need(record.company_exact === 'Pearson' && config.buids.includes(record.buid), 'native employer/account differs')
  need(typeof record.title_exact === 'string' && norm(record.title_exact).length > 0
    && typeof record.location_exact === 'string' && norm(record.location_exact).length > 0, 'missing native title/location')
  if (india) {
    need(record.country_exact === 'India' && record.country_ac === 'India' && record.country_short_exact === 'IND', 'native country does not independently establish India')
    need(record.city_exact == null || record.city_exact === '' || typeof record.city_exact === 'string' && record.city_exact.trim().length > 0, 'ambiguous native city')
    need(record.location_exact === `${record.city_exact || 'Virtual'}, IND`, 'native location country differs')
    // Current Solr rows expose city-only and city-plus-empty-state facets. These
    // are checked against the independent city/country fields, never treated as
    // standalone country evidence; any additional location remains a hold.
    const locations = new Set(['India', record.location_exact, record.location_exact.replace(/IND$/, 'India'),
      `${record.city_exact ?? ''}, `, ...(record.city_exact ? [record.city_exact] : [])])
    need(Array.isArray(record.all_locations) && record.all_locations.every(location => typeof location === 'string'
      && locations.has(location)), 'ambiguous native location context')
  }
  nativePageURL(record)
}

export function listingRow(record, config) {
  knownFields(record, listingFields, 'listing')
  identity(record, config, true)
  need(typeof record.description === 'string' && record.description.trim().length > 100, 'native listing criteria missing')
  need(typeof record.is_posted === 'boolean', 'unreviewed native posted flag')
  if (Object.hasOwn(record, 'assets')) need(Array.isArray(record.assets) && record.assets.length <= 100
    && record.assets.every(asset => typeof asset === 'string' && asset.length > 0 && asset.length < 50000), 'native listing assets missing/unbounded')
  return record
}

export function listingPage(payload, offset, advertised, config, india = true) {
  knownFields(payload, keys('featured_jobs filters jobs meta pagination'), 'listing response')
  need(Array.isArray(payload.jobs) && Array.isArray(payload.featured_jobs) && payload.featured_jobs.length === 0, 'unsupported featured/native rows')
  const p = payload.pagination, m = payload.meta
  knownFields(p, keys('has_more_pages offset page page_size total total_pages'), 'pagination')
  need(count(p.total) && count(p.total_pages) && (p.offset === offset || p.offset === String(offset)) && p.page === offset / 15 + 1 && p.page_size === 15
    && p.total_pages === Math.ceil(p.total / 15) && typeof p.has_more_pages === 'boolean', 'native continuation metadata changed')
  need(payload.jobs.length === Math.min(15, Math.max(0, p.total - offset))
    && p.has_more_pages === (offset + payload.jobs.length < p.total), 'native continuation count does not reconcile')
  knownFields(m, keys('canonical filters request_country request_id rss sort source'), 'listing context')
  need(m.source === 'solr' && m.canonical === (india ? '/locations/ind/jobs/' : '/jobs/'), 'native listing scope changed')
  knownFields(payload.filters, keys('category city country militarybases organization schedule state workplacetype'), 'facet context')
  for (const facets of Object.values(payload.filters)) {
    need(Array.isArray(facets), 'malformed native facets')
    for (const facet of facets) {
      knownFields(facet, keys('display link value'), 'facet')
      need(typeof facet.display === 'string' && typeof facet.link === 'string' && count(facet.value), 'invalid native facet')
    }
  }
  need(Array.isArray(m.filters), 'missing native selected filters')
  if (india) {
    need(p.total === advertised && m.filters.length === 1 && m.filters[0].display === 'IND'
      && m.filters[0].key === 'locations' && m.filters[0].name === 'locations' && m.filters[0].link === '/jobs', 'native India scope/count differs')
  } else {
    need(m.filters.length === 0, 'unfiltered native scope changed')
    for (const row of payload.jobs) identity(row, config, false)
  }
  const ids = payload.jobs.map(row => row?.guid)
  need(new Set(ids).size === ids.length, 'duplicate native listing identity')
  return payload.jobs
}

export function indiaFacet(payload) {
  const matches = payload.filters.country.filter(facet => facet.display === 'India')
  need(matches.length === 1 && /^\/locations\/ind\/jobs\/?$/.test(matches[0].link) && count(matches[0].value), 'current explicit India facet missing')
  return matches[0]
}

function criteria(html, url) {
  need(typeof html === 'string' && html.length > 0 && html.length <= 1000000, 'full native criteria missing/oversized')
  const doc = readNativeDocument(html), root = doc.nodes(node => node.tag === 'root')[0]
  const tags = keys('root section div p span h1 h2 h3 h4 h5 h6 ul ol li br strong b em i u a table thead tbody tfoot tr th td blockquote sup sub dl dt dd hr')
  for (const node of walk(root)) {
    need(tags.has(node.tag) && !node.inert && !node.nativeTagUnqualified, 'unread native criteria element')
    for (const [key, value] of Object.entries(node.attrs)) {
      need(!/^on/i.test(key) && !['src', 'srcset', 'hidden', 'inert', 'background'].includes(key)
        && !(key === 'aria-hidden' && value.toLowerCase() === 'true')
        && !(key === 'style' && /url\s*\(|@import|(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse)|content(?:-visibility)?\s*:)/i.test(value)), 'unread native criteria attribute/media')
    }
    if (node.tag === 'a' && node.attrs.href) {
      const target = new URL(node.attrs.href, url)
      need(['https:', 'mailto:'].includes(target.protocol) && !target.username && !target.password, 'unsupported native criterion link')
      let path = target.pathname
      for (let i = 0; i < 4 && /%[a-f\d]{2}/i.test(path); i++) { try { path = decodeURIComponent(path) } catch { break } }
      need(!/\.(?:pdf|docx?|rtf|odt|xlsx?|pptx?)$/i.test(path)
        && !/\b(?:mandatory|required|requirements|qualifications|certification)\b/i.test(doc.text(node)), 'unread linked native criteria document')
    }
  }
  const text = doc.text(root)
  need(text.length > 0, 'empty full native criteria')
  return text
}

// Data-only reconstruction of the reviewed renderer's asset insertion. Each
// published asset must actually match and be retained; unused assets are holds.
function withAssets(record, url) {
  let html = record.html_description.replace(/\r\n|\r|\n/g, '')
  need(object(record.assets) && Object.keys(record.assets).length <= 100, 'native assets missing/unbounded')
  for (const [key, asset] of Object.entries(record.assets).reverse()) {
    need(/^asset\d+$/.test(key) && typeof asset === 'string' && asset.length > 0 && asset.length < 50000, 'unreviewed native asset')
    criteria(asset, url)
    let pattern = asset.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')
      .replace(/(^\s*(\s*<[^<>]*?>)+|(\s*<[^<>]*?>)+\s*$)/g, '')
      .replace(/\s*(\s*<[^<>]*?>)+\s*/g, '(\\s*<[^<>]*?>)*\\s*')
      .replace(/&(?!amp;)/g, '&amp;').replace(/((\\)*_)/g, '\\\\?_').trim()
    pattern = pattern.split(/\s+/).join('\\s+')
    const expression = new RegExp(pattern, 'g'), matches = [...html.matchAll(expression)]
    need(matches.length === 1, 'native asset does not uniquely reconcile with full criteria')
    html = html.replace(expression, () => asset)
  }
  return html
}

function markdownCriteria(value, rendered, url) {
  need(typeof value === 'string' && !/<[^>]+>|!\[[^\]]*\]\(/.test(value), 'unreviewed Markdown criteria media')
  const doc = readNativeDocument(rendered), links = doc.nodes(node => node.tag === 'a' && node.attrs.href)
  let text = value.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const target = new URL(href, url).href
    need(links.some(node => new URL(node.attrs.href, url).href === target && doc.text(node) === norm(label)), 'Markdown criterion link is absent from native HTML/assets')
    return label
  })
  text = text.replace(/\\([\\`*_{}[\]()#+.!>-])/g, '$1')
    .replace(/^\s*(?:#{1,6}\s+|>\s+|[*+-]\s+|\d+\.\s+)/gm, '')
    .replace(/\*\*|__/g, '').replace(/(^|\s)[*_]([^\n]*?)[*_](?=\s|$)/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
  return norm(decodeNativeEntities(text))
}

function dateInstant(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return null
  const epoch = Date.parse(value)
  if (!Number.isFinite(epoch)) return null
  const canonical = value.replace(/(?:\.(\d{1,3}))?Z$/, (_, fraction = '') => '.' + fraction.padEnd(3, '0') + 'Z')
  return new Date(epoch).toISOString() === canonical ? epoch : null
}

// The generic text reader inserts a separator at every child boundary. Suppress
// only its added separator for an inline close immediately followed by a literal
// period. Actual trailing/leading whitespace remains a comparison difference.
function inlineCriteriaText(html) {
  const doc = readNativeDocument(html), root = doc.nodes(node => node.tag === 'root')[0]
  const blocks = keys('root section div p h1 h2 h3 h4 h5 h6 ul ol li br table thead tbody tfoot tr th td blockquote dl dt dd hr')
  const rawInline = node => typeof node === 'string' ? decodeNativeEntities(node)
    : (blocks.has(node.tag) ? ' ' : '') + node.children.map(rawInline).join('') + (blocks.has(node.tag) ? ' ' : '')
  const render = node => {
    let text = ''
    for (const [index, child] of node.children.entries()) {
      const previous = node.children[index - 1]
      const adjacent = index > 0 && typeof previous !== 'string' && !blocks.has(previous.tag)
        && typeof child === 'string' && child.startsWith('.') && /\S$/.test(rawInline(previous))
      text += (index > 0 && !adjacent ? ' ' : '') + (typeof child === 'string' ? decodeNativeEntities(child) : render(child))
    }
    return norm(text)
  }
  return render(root)
}

export function nativeDetail(record, row, config, observedAt) {
  need(!Object.hasOwn(record ?? {}, 'deleted_at'), 'native role is explicitly expired')
  knownFields(record, nativeFields, 'native record')
  identity(record, config, true)
  for (const key of sameFields) {
    const same = key.startsWith('date_') ? dateInstant(record[key]) !== null && dateInstant(record[key]) === dateInstant(row[key])
      : key === 'city_exact' && record.city_exact === '' && !Object.hasOwn(row, 'city_exact') && record.location_exact === 'Virtual, IND'
        || isDeepStrictEqual(record[key], row[key])
    need(same, 'native/listing identity or criteria differ: ' + key)
  }
  need(record.country === 'India' && record.country_short === 'IND' && record.country_slug === 'india', 'native country aliases conflict')
  for (const key of ['company', 'company_ac', 'job_source_name']) need(record[key] === 'Pearson', 'native employer alias differs')
  for (const key of ['company_canonical_microsite', 'company_canonical_microsite_exact']) need(record[key] === 'http://pearson.jobs/' || record[key] === 'https://pearson.jobs/', 'native canonical employer differs')
  for (const key of ['location', 'title', 'title_ac', 'city', 'city_ac']) need(record[key] === record[key.startsWith('title') ? 'title_exact' : key.startsWith('city') ? 'city_exact' : 'location_exact'], 'native title/location aliases differ')
  for (const key of ['country_slab', 'country_slab_exact']) need(record[key] === 'ind/jobs::India', 'native country slab differs')
  for (const key of ['full_loc', 'full_loc_exact']) need(record[key] === `city::${record.city_exact || 'None'}@@state::${record.state_exact || 'None'}@@location::${record.location_exact}@@country::India`, 'native written location differs')
  for (const key of ['apply_info', 'location_info', 'location_name', 'default_facet_tags', 'standard_facet_tags', 'featured_facet_tags', 'facet_hash', 'uid', 'internal_tags']) need(empty(record[key]), 'unhandled native application/context: ' + key)
  for (const key of ['full_address', 'street_name', 'street_number', 'zipcode', 'google_place_id']) need(empty(record[key]), 'unreviewed native written address: ' + key)
  for (const key of ['audiences', 'on_sites']) need(Array.isArray(record[key]) && record[key].every(value => Number.isSafeInteger(value) && value >= 0), 'unreviewed native index metadata: ' + key)
  for (const key of ['onet', 'onet_exact', 'mapped_moc']) need(Array.isArray(record[key]) && record[key].every(value => typeof value === 'string'
    && (/^[A-Za-z0-9.-]{1,40}$/.test(value) || key === 'mapped_moc' && value === 'F&S-coast-guard')), 'unreviewed native occupational metadata: ' + key)
  need(typeof record.is_posted === 'boolean', 'unreviewed native posted flag')
  for (const key of ['date_added', 'date_new', 'date_updated']) {
    need(dateInstant(record[key]) !== null && dateInstant(record[key]) <= Date.parse(observedAt), 'invalid/future native date: ' + key)
    need(record[key + '_exact'] === record[key], 'native date aliases differ')
  }
  const other = readLiteralModel(record.other).value
  knownFields(other, new Set(['Job Family', 'WorkPlaceTypeCode']), 'other context')
  need(Object.keys(other).every(key => ['Job Family', 'WorkPlaceTypeCode'].includes(key))
    && Object.entries(other).every(([key, value]) => typeof value === 'string'
      && (value.trim() || key === 'WorkPlaceTypeCode' && value === '')), 'unreviewed native other requirement context')
  const url = nativePageURL(row), rawText = criteria(record.html_description, url)
  need(rawText.length > 100 && !/\b(?:this (?:job|position) is no longer (?:available|active)|position (?:has been|is) filled|no longer accepting applications)\b/i.test(rawText), 'native criteria are missing or visibly closed')
  // The indexed text has a reviewed identity-only suffix. Extra text must not
  // silently disappear merely because it follows the primary description.
  const indexedCity = record.city_exact === '' && record.location_exact === 'Virtual, IND' ? 'None' : record.city_exact
  const indexedSuffix = [record.title_exact, record.country_exact, record.country_short_exact, record.state_exact || 'None', record.state_short_exact || 'None', indexedCity, record.company_exact].join(' ')
  need(record.text === record.description + ' ' + indexedSuffix, 'native indexed criteria/context differ')
  const rendered = withAssets(record, url)
  if (Object.hasOwn(row, 'assets')) need(isDeepStrictEqual(row.assets, Object.values(record.assets)), 'listing/native assets differ')
  const markdown = markdownCriteria(record.description, rendered, url), fullText = criteria(rendered, url)
  need(markdown === fullText || markdown === inlineCriteriaText(rendered), 'native Markdown and full HTML criteria differ')
  const context = [...contextFields.map(key => [key, record[key] ?? '']), ...Object.entries(other)]
  need(context.every(([, value]) => typeof value === 'string'), 'nontext native job context')
  const html = rendered + '<section><dl>' + context.map(([key, value]) => `<dt>${escape(key)}</dt><dd>${escape(value)}</dd>`).join('') + '</dl><p>' + PERSONAL_EMAIL_NOTICE + '</p></section>'
  const text = criteria(html, url)
  const application = typeof record.link === 'string' && /^https:\/\/de\.jobsyn\.org\/([a-fA-F0-9]{32})\d+$/.exec(record.link)
  need(application && application[1].toUpperCase() === record.guid, 'native application identity differs')
  return { url, html, text, native: record }
}
