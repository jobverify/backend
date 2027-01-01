import { isDeepStrictEqual } from 'node:util'

import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { nativeLocationCountryName, oneNative, requireNative } from '../../scraper-support/shared/nativeJobPosting.js'
import { document } from '../../scraper-support/shared/rmkNativePairHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const CORPORATE_HOME = 'https://careers.conocophillips.com/'
export const CORPORATE_BOARD = CORPORATE_HOME + 'job-search-results/'
const WORKDAY_ORIGIN = 'https://conocophillips.wd1.myworkdayjobs.com'
const US_STATES = new Set(['ALASKA', 'COLORADO', 'LOUISIANA', 'NEW MEXICO', 'NEW YORK', 'NORTH DAKOTA', 'OKLAHOMA', 'TEXAS', 'WASHINGTON'])
const MALAYSIAN_REGIONS = new Set(['WILAYAH PERSEKUTUAN KUALA LUMPUR', 'SARAWAK'])
const ensure = (condition, message) => requireNative(condition, 'ConocoPhillips corporate search: ' + message)

function worksiteCountry(label) {
  const explicit = nativeLocationCountryName(label)
  if (explicit) return explicit
  const [city, region, extra] = label.toUpperCase().split(',').map(part => part.trim())
  if (!city || !region || extra !== undefined) return null
  if (US_STATES.has(region)) return 'United States'
  return MALAYSIAN_REGIONS.has(region) ? 'Malaysia' : null
}

function parseRoster(html, filter = '') {
  const doc = document(html)
  const canonical = oneNative(doc.nodes(n => n.tag === 'link' && n.attrs.rel === 'canonical'), 'job-search canonical')
  const heading = oneNative(doc.nodes(n => n.tag === 'h1' && n.attrs.id === 'page_title'), 'job-search heading')
  ensure(canonical.attrs.href === CORPORATE_BOARD && doc.text(heading) === 'Search Open Jobs', 'the published board identity changed')

  const form = oneNative(doc.nodes(n => n.tag === 'form' && doc.hasClass(n, 'filter_complex_form')), 'job-search form')
  const location = oneNative(doc.nodes(n => n.tag === 'select' && n.attrs.name === 'location', form), 'location filter')
  ensure(form.attrs.method === 'GET' && form.attrs.action === '', 'the public search is no longer a same-page GET')
  const options = doc.nodes(n => n.tag === 'option', location)
  const selected = options.filter(n => Object.hasOwn(n.attrs, 'selected'))
  ensure(options[0]?.attrs.value === '' && doc.text(options[0]) === 'ALL LOCATIONS'
    && (selected.length === 0 ? filter === '' : selected.length === 1 && selected[0].attrs.value === filter), 'the effective location filter changed')
  const otherFilters = doc.nodes(n => (n.tag === 'input' && n.attrs.name === 'query')
    || (n.tag === 'option' && Object.hasOwn(n.attrs, 'selected') && !selected.includes(n)), form)
  ensure(otherFilters.every(n => !n.attrs.value), 'an unexpected search filter is active')

  const pagination = doc.nodes(n => (n.attrs.rel || '').split(/\s+/).includes('next')
    || /\b(?:pagination|paginator|load[_ -]more)\b/i.test([n.attrs.id, n.attrs.class, n.attrs['aria-label']].join(' '))
    || ['a', 'button'].includes(n.tag) && /^(?:load|show) more\b|^next\s+(?:page|jobs)\b/i.test(doc.text(n)))
  ensure(pagination.length === 0, 'additional result pages have not been reconciled')

  const list = oneNative(doc.nodes(n => n.tag === 'ul' && n.attrs.id === 'item_list'
    && n.attrs['aria-label'] === 'Job Search Results'), 'published job results')
  const ids = new Set()
  const rows = list.children.filter(n => typeof n !== 'string').map(row => {
    ensure(!row.inactive && row.tag === 'li' && doc.hasClass(row, 'job_search_list_row'), 'unexpected job results row')
    const title = doc.text(oneNative(doc.nodes(n => n.tag === 'h2' && doc.hasClass(n, 'job_search_list_item_title'), row), 'job title'))
    const field = label => oneNative(doc.nodes(n => doc.hasClass(n, 'job_search_list_grid_item')
      && doc.nodes(child => doc.hasClass(child, 'job_search_list_item_col_title') && doc.text(child) === label, n).length === 1, row), label)
    const worksites = oneNative(doc.nodes(n => n.tag === 'ul' && doc.hasClass(n, 'job_search_list_item_value_list'), field('Location')), 'worksite list')
    const locations = doc.nodes(n => n.tag === 'li', worksites).map(n => doc.text(n))
    const countries = locations.map(worksiteCountry)
    const id = doc.text(oneNative(doc.nodes(n => doc.hasClass(n, 'job_search_list_item_col_value'), field('Job ID')), 'requisition ID'))
    const application = oneNative(doc.nodes(n => n.tag === 'a' && doc.hasClass(n, 'job_search_list_item_link'), row), 'role-specific Workday link')
    const href = new URL(application.attrs.href)
    ensure(title && /^REQ-\d+$/.test(id) && !ids.has(id) && locations.length > 0 && countries.every(Boolean)
      && href.href === application.attrs.href && href.origin === WORKDAY_ORIGIN && !href.username && !href.password && !href.search && !href.hash
      && href.pathname.startsWith('/External/job/') && href.pathname.endsWith('_' + id)
      && application.attrs['aria-label'] === 'Apply for ' + title, 'a role identity, worksite or application link is unresolved')
    ids.add(id)
    return { id, title, locations, countries: [...new Set(countries)], url: href.href }
  })
  ensure(rows.length > 0 && rows.length === doc.nodes(n => doc.hasClass(n, 'job_search_list_item_link')).length,
    'the published job rows are empty or incomplete')
  rows.sort((a, b) => a.id.localeCompare(b.id))
  const countryChoices = options.map(n => ({ country: nativeLocationCountryName(doc.text(n)), value: n.attrs.value }))
  return { rows, countryChoices }
}

export async function verifyCorporateIndiaInventory({ fetchImpl, signal, now = () => new Date().toISOString() } = {}) {
  const allowed = new Set([CORPORATE_HOME, CORPORATE_BOARD])
  const transport = createHTMLTransport({ validateURL: url => ensure(allowed.has(url), 'unqualified public search URL') }, { fetchImpl, signal })
  let reads = 0
  const read = async (url, fresh = false) => {
    const packet = await transport(url, { fresh })
    ensure(packet.status === 200 && /^text\/html(?:;|$)/i.test(packet.headers['content-type'] || ''), 'the published search response is unavailable')
    reads++
    return new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
  }
  const home = document(await read(CORPORATE_HOME))
  ensure(home.nodes(n => n.tag === 'link' && n.attrs.rel === 'canonical' && n.attrs.href === CORPORATE_HOME).length === 1
    && home.nodes(n => n.tag === 'a' && n.attrs.href === CORPORATE_BOARD && home.text(n) === 'Search').length > 0,
  'the careers homepage does not declare the public search')

  const opening = parseRoster(await read(CORPORATE_BOARD))
  const countries = [...new Set(opening.rows.flatMap(row => row.countries))]
  ensure(!countries.includes('India'), 'the corporate board has an India posting that needs a verified role detail')
  for (const country of countries) {
    const { value } = oneNative(opening.countryChoices.filter(choice => choice.country === country), country + ' search choice')
    ensure(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value || ''), 'the country filter value is unresolved')
    const url = CORPORATE_BOARD + '?location=' + value
    allowed.add(url)
    const filtered = parseRoster(await read(url), value)
    ensure(isDeepStrictEqual(filtered.rows, opening.rows.filter(row => row.countries.includes(country))), 'country-filtered results do not match the all-locations roster')
  }
  const closing = parseRoster(await read(CORPORATE_BOARD, true))
  ensure(isDeepStrictEqual(opening.rows, closing.rows), 'the all-locations roster changed during verification')

  const jobs = attachSourceObservationEvidence([], {
    source: 'conocophillips', recordKind: 'vacancy-rows', observedRecordCount: opening.rows.length,
    observedVacancyCount: opening.rows.length, sourceScopeComplete: false,
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    ...jobs.nativeCollectionEvidence, surface: CORPORATE_BOARD, rows: opening.rows, countries,
    openingAndClosingMatch: true, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, {
    status: 'verified-empty', surface: CORPORATE_BOARD, firstParty: true, listingComplete: true,
    lifecycleCleanupAllowed: false, pagesFetched: reads, reportedTotal: 0, indiaFacetCount: 0, verifiedAt: now(),
    reason: 'The public corporate roster and its country filters reconciled with zero India worksites.',
  })
}
