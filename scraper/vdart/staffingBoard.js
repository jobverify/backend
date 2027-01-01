import { createHash } from 'node:crypto'
import { activeIframeDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { nativeCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { CAREERS_URL, HOMEPAGE_URL, SOURCE } from './internalVacancies.js'

export const STAFFING_URL = new URL('careers/current-opportunities/', HOMEPAGE_URL).href
const EMBED_ORIGIN = 'https://jobsapi.ceipal.com'
const EMBED_PATH = '/APISource/v3/index.html'
const APP_PATH = '/APISource/v3/js/app.min.js'
const WIDGET_SCRIPT = EMBED_ORIGIN + '/APISource/widget.js'
const API_ORIGIN = 'https://careerapi.ceipal.com'
const SEARCH = 'CareerPortalJobPostings'
const MAX_PAGES = 75
const MAX_ROWS = 1500
const DATE_ORDER = { value: 'asc', label: 'Date Posted - Old' }
const PUBLIC_WIDGET_VALUE = /^[a-z\d_=-]{10,140}$/i
const EMPTY_FIELDS = ['chatbot_job_title', 'chatbot_skills', 'chatbot_city', 'chatbot_state', 'chatbot_country',
  'searchkey', 'sortby', 'remote_opportunities', 'industry', 'country', 'state', 'city', 'postal_code',
  'radius', 'offering', 'profession', 'speciality', 'job_type', 'state']

const requireShape = (condition, message) => {
  if (!condition) throw new Error('VDart staffing: ' + message)
}

function publisherPage(html, canonical) {
  const document = readNativeDocument(html)
  const links = document.nodes(node => node.tag === 'link' && (node.attrs.rel || '').split(/\s+/).includes('canonical'))
  requireShape(links.length === 1 && links[0].attrs.href === canonical, 'publisher canonical changed')
  return document
}

function declaresStaffingPage(html) {
  const page = publisherPage(html, CAREERS_URL)
  return page.nodes(node => node.tag === 'a' && page.text(node) === 'View all current opportunities')
    .some(node => {
      if (!node.attrs.href || !URL.canParse(node.attrs.href, CAREERS_URL)) return false
      const url = new URL(node.attrs.href, CAREERS_URL)
      return ['http:', 'https:'].includes(url.protocol) && ['vdart.com', 'www.vdart.com'].includes(url.hostname)
        && !url.port && !url.username && !url.password && !url.search && !url.hash
        && url.pathname === new URL(STAFFING_URL).pathname
    })
}

function staffingWidget(html) {
  const page = publisherPage(html, STAFFING_URL)
  const frames = activeIframeDeclarations(html, { allowLazySrc: true })
    .map(entry => URL.canParse(entry.href, STAFFING_URL) ? new URL(entry.href, STAFFING_URL) : null)
    .filter(url => url?.origin === EMBED_ORIGIN && url.pathname === EMBED_PATH)
  const frame = frames[0]
  const apiKey = frame?.searchParams.get('api_key')
  const portal = frame?.searchParams.get('cp_id')
  requireShape(frames.length === 1 && !frame.username && !frame.password && !frame.hash
    && frame.searchParams.getAll('api_key').length === 1 && frame.searchParams.getAll('cp_id').length === 1
    && PUBLIC_WIDGET_VALUE.test(apiKey || '') && PUBLIC_WIDGET_VALUE.test(portal || ''),
  'the public CEIPAL widget declaration changed')
  requireShape(page.nodes(node => node.tag === 'script' && node.attrs.src === WIDGET_SCRIPT
    && node.attrs['data-ceipal-api-key'] === apiKey && node.attrs['data-ceipal-career-portal-id'] === portal).length === 1,
  'the published CEIPAL widget and frame do not match')
  return { frame: frame.href, apiKey, portal }
}

function publicListingClient(html, frame) {
  const document = readNativeDocument(html)
  const form = document.nodes(node => node.tag === 'form' && node.attrs.id === 'job_postings_filter'
    && node.attrs.method?.toLowerCase() === 'post')
  const sort = document.nodes(node => node.tag === 'select' && node.attrs.name === 'sortorder', form[0])
  requireShape(form.length === 1 && sort.length === 1 && document.nodes(node =>
    node.tag === 'option' && node.attrs.value === DATE_ORDER.value && document.text(node) === DATE_ORDER.label, sort[0]).length === 1,
  'the public staffing listing form changed')
  const scripts = document.nodes(node => node.tag === 'script' && node.attrs.src && URL.canParse(node.attrs.src, frame))
    .map(node => new URL(node.attrs.src, frame)).filter(url => url.origin === EMBED_ORIGIN && url.pathname === APP_PATH
      && !url.username && !url.password && !url.hash)
  requireShape(scripts.length === 1, 'the public listing client declaration changed')
  return scripts[0].href
}

function requireListingContract(script) {
  const start = script.indexOf('function loadJobPostings(')
  const end = script.indexOf('\nfunction ', start + 1)
  const listing = start < 0 ? '' : script.slice(start, end < 0 ? script.length : end)
  requireShape(/^\s*const\s+api_url\s*=\s*["']https:\/\/careerapi\.ceipal\.com\/["']/m.test(script)
    && /var\s+ajax_url\s*=\s*api_url\s*\+\s*api_key\s*\+\s*["']\/["']/.test(script)
    && /url:\s*api_prerequisites\s*\+\s*["']CareerPortalJobPostings\/\?page=["']\s*\+\s*page/.test(listing)
    && /type:\s*["']POST["']/.test(listing) && /fdata\.append\('from_career_portal',\s*1\)/.test(listing),
  'the publisher-declared public listing request changed')
}

function listingForm(widget, page) {
  const fields = new FormData()
  fields.append('from_chatbot', '0')
  for (const field of EMPTY_FIELDS) fields.append(field, '')
  fields.append('sortorder', DATE_ORDER.value)
  fields.append('page', String(page))
  fields.append('api_key', widget.apiKey)
  fields.append('method', SEARCH)
  fields.append('cp_id', widget.portal)
  fields.append('from_career_portal', '1')
  return fields
}

function continuation(value, endpoint, page) {
  if (page === null) return value === null
  if (typeof value !== 'string' || !URL.canParse(value)) return false
  const href = new URL(value).href
  return href === endpoint + '?page=' + page || page === 1 && href === endpoint
}

async function reconcilePass(read, endpoint) {
  const listings = new Map()
  let rowCount = 0, total, limit, pages, duplicateRows = 0
  for (let page = 1; page <= (pages || 1); page++) {
    const reply = await read(page)
    requireShape(Number.isSafeInteger(reply?.count) && reply.count >= 0 && reply.count <= MAX_ROWS
      && Number.isSafeInteger(reply.limit) && reply.limit > 0 && reply.limit <= 100
      && Number.isSafeInteger(reply.num_pages) && reply.num_pages >= 0 && reply.num_pages <= MAX_PAGES
      && (reply.count === 0 ? reply.num_pages <= 1 : reply.num_pages === Math.ceil(reply.count / reply.limit)),
    'staffing totals or pagination are invalid')
    total ??= reply.count
    limit ??= reply.limit
    pages ??= reply.num_pages
    const expectedSize = Math.min(limit, Math.max(0, total - (page - 1) * limit))
    requireShape(reply.count === total && reply.limit === limit && reply.num_pages === pages && reply.page_number === page
      && reply.page_count === expectedSize && Array.isArray(reply.results) && reply.results.length === expectedSize
      && continuation(reply.next, endpoint, page < pages ? page + 1 : null)
      && continuation(reply.previous, endpoint, page > 1 ? page - 1 : null), 'staffing pagination changed during collection')

    for (const row of reply.results) {
      requireShape(typeof row?.id === 'string' && row.id.trim() && typeof row.public_job_title === 'string'
        && row.public_job_title.trim(), 'staffing row identity is missing')
      rowCount++
      if (listings.has(row.id)) { duplicateRows++; continue }
      listings.set(row.id, {
        code: row.job_code ?? null, title: row.public_job_title,
        country: typeof row.country === 'string' ? row.country : null,
        state: typeof row.state === 'string' ? row.state : null,
        additionalLocations: typeof row.multpile_job_location === 'string' ? row.multpile_job_location : null,
        workMode: row.remote_opportunities ?? null,
      })
    }
  }
  requireShape(rowCount === total, 'staffing roster disagrees with the reported total')
  const signature = createHash('sha256').update(JSON.stringify([...listings].sort(([a], [b]) => a.localeCompare(b)))).digest('hex')
  return { listings, total, pages, duplicateRows, signature }
}

function summarizeStaffingRoster(pass, reconciled) {
  const countryCounts = new Map()
  let advertisedIndia = 0, unknownCountry = 0, additionalLocationRows = 0
  for (const row of pass.listings.values()) {
    const country = nativeCountryName(row.country)
    if (country) countryCounts.set(country, (countryCounts.get(country) || 0) + 1)
    else unknownCountry++
    if (row.additionalLocations?.trim()) additionalLocationRows++
    if (country === 'India' || /\bIndia\b/i.test(row.additionalLocations || '')) advertisedIndia++
  }
  return {
    status: reconciled ? 'reconciled' : 'partial',
    publiclyReportedStaffingRows: pass.total, uniqueStaffingRows: pass.listings.size, duplicateStaffingRows: pass.duplicateRows,
    countryCounts: Object.fromEntries(countryCounts), observedAdvertisedIndiaRows: advertisedIndia,
    unknownCountryRows: unknownCountry, additionalLocationRows,
  }
}

export async function collectStaffingBoard({ fetchImpl, signal, requestIntervalMs, careersPage } = {}) {
  const allowedGets = new Set([CAREERS_URL, STAFFING_URL])
  let widget, endpoint, pagesRead = 0
  const transport = createBoundedPublicCareerTransport({ source: SOURCE, fetchImpl, signal, requestIntervalMs,
    allowedURL(url, method, body) {
      if (method === 'GET') return allowedGets.has(url)
      return method === 'POST' && endpoint && body instanceof FormData && /^[1-9]\d*$/.test(body.get('page') || '')
        && Number(body.get('page')) <= MAX_PAGES && url === endpoint + '?page=' + body.get('page')
        && body.get('api_key') === widget.apiKey && body.get('cp_id') === widget.portal
        && body.get('method') === SEARCH && body.get('from_career_portal') === '1'
    },
  })
  try {
    if (!declaresStaffingPage(careersPage ?? await transport.fetchText(CAREERS_URL))) return { status: 'undeclared', pagesRead }
    widget = staffingWidget(await transport.fetchText(STAFFING_URL))
    allowedGets.add(widget.frame)
    const script = publicListingClient(await transport.fetchText(widget.frame), widget.frame)
    allowedGets.add(script)
    requireListingContract(await transport.fetchScript(script))
    endpoint = API_ORIGIN + '/' + encodeURIComponent(widget.apiKey) + '/' + SEARCH + '/'

    const read = async page => {
      const reply = await transport.fetchJson(endpoint + '?page=' + page, {
        method: 'POST', body: listingForm(widget, page),
        // The published iframe's anonymous client uses these same CORS headers.
        headers: { Accept: 'text/html, */*; q=0.01', Origin: EMBED_ORIGIN, Referer: EMBED_ORIGIN + '/' },
      })
      pagesRead++
      return reply
    }
    const opening = await reconcilePass(read, endpoint)
    const closing = opening.duplicateRows ? null : await reconcilePass(read, endpoint)
    const reconciled = Boolean(closing && !closing.duplicateRows && opening.total === closing.total
      && opening.pages === closing.pages && opening.signature === closing.signature)
    return { ...summarizeStaffingRoster(closing ?? opening, reconciled), pagesRead, surface: STAFFING_URL }
  } catch (error) {
    signal?.throwIfAborted()
    // Native URLs contain the widget value. Expose status and contract failures without it.
    const checkedMessage = typeof error?.message === 'string' && error.message.startsWith('VDart staffing:')
      ? error.message : 'the declared public staffing board could not be verified'
    return { status: 'unverified', reason: checkedMessage, httpStatus: error?.status ?? null, pagesRead, surface: STAFFING_URL }
  } finally {
    transport.close()
  }
}
