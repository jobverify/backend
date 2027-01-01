import { createFirstPartyHTMLScraper, createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { nativeCountryName, oneNative, requireNative } from '../../scraper-support/shared/nativeJobPosting.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { projectJobs } from './native.js'
import { BOARD, CONFIG, parseDetail, parseListing, validateURL } from './parser.js'

export const INDIA_SEARCH = BOARD + 'jobs/search'
const boardOrigin = new URL(BOARD).origin

function readSearchControls(html) {
  const doc = readNativeDocument(html)
  const form = oneNative(doc.nodes(node => node.tag === 'form' && node.attrs.id === 'search'
    && node.attrs.method === 'post' && node.attrs.action === INDIA_SEARCH), 'native vacancy search form')
  const options = name => {
    const select = oneNative(doc.nodes(node => node.tag === 'select' && node.attrs.name === name, form), 'native ' + name + ' selector')
    return doc.nodes(node => node.tag === 'option', select)
  }
  const countries = options('country')
  const india = oneNative(countries.filter(node => doc.text(node) === 'India'), 'native India country option')
  const allCategories = oneNative(options('category').filter(node => doc.text(node) === 'All categories'), 'native all-categories option')
  const locationGeo = oneNative(doc.nodes(node => node.tag === 'input' && node.attrs.name === 'location_geo'
    && node.attrs.type === 'hidden', form), 'native search location control')
  requireNative(/^[1-9]\d*$/.test(india.attrs.value) && allCategories.attrs.value === '-1', 'Native vacancy search options changed')
  return {
    country: india.attrs.value,
    selectedCountries: countries.filter(node => Object.hasOwn(node.attrs, 'selected')).map(node => node.attrs.value),
    body: new URLSearchParams({ keywords: '', country: india.attrs.value, location_geo: locationGeo.attrs.value ?? '',
      location: '', category: allCategories.attrs.value }),
  }
}

export function runCurrentIndia(options = {}) {
  let controls
  const config = {
    ...CONFIG,
    boardURL: INDIA_SEARCH,
    handoffs: [...CONFIG.handoffs, { url: BOARD, verify: html => { controls = readSearchControls(html) } }],
    validateURL: url => url === INDIA_SEARCH ? new URL(url) : validateURL(url),
    sameReadIdentity: (from, to) => from === INDIA_SEARCH || to === INDIA_SEARCH ? from === to : CONFIG.sameReadIdentity(from, to),
    parseListing(html, url) {
      const selection = readSearchControls(html)
      requireNative(selection.selectedCountries.length === 1 && selection.selectedCountries[0] === controls.country,
        'Native vacancy pagination lost its India filter')
      const page = parseListing(html, url === INDIA_SEARCH ? BOARD : url)
      requireNative(page.records.every(row => row.countries.some(country => nativeCountryName(country) === 'India')),
        'India-filtered roster contains an unqualified listing location')
      return page
    },
    parseDetail: (html, row) => parseDetail(html, row, { verifyPublicPostingID: true }),
    candidateForIndia: () => true,
    recheckAllListingPages: true,
    allowPartialOnClosingFailure: true,
    detailConcurrency: 4,
    isCompleteIndiaScope: result => result.jobs.length > 0 && result.jobs.length === result.observedListingCount && result.exclusions.length === 0,
    projectJobs,
  }

  // This board keeps the selected country in its own anonymous search session.
  const cookies = new Map()
  const stop = new AbortController()
  const signal = options.signal ? AbortSignal.any([options.signal, stop.signal]) : stop.signal
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const fetchWithSearchSession = async (url, request) => {
    const target = new URL(url)
    const searchSession = target.origin === boardOrigin && (url === BOARD || target.pathname.startsWith('/jobs/search'))
    const headers = new Headers(request.headers)
    if (searchSession && cookies.size) headers.set('Cookie', [...cookies.values()].join('; '))
    const submit = url === INDIA_SEARCH
    if (submit) requireNative(controls, 'Native India search was not declared by the careers board')
    const response = await fetchImpl(url, { ...request, headers,
      ...(submit ? { method: 'POST', body: controls.body } : {}),
    })
    if (searchSession && response.status === 200) {
      for (const value of response.headers.getSetCookie?.() ?? []) {
        const pair = value.split(';', 1)[0], separator = pair.indexOf('=')
        if (separator > 0) cookies.set(pair.slice(0, separator), pair)
      }
    }
    return response
  }
  const read = createHTMLTransport(config, { signal, fetchImpl: fetchWithSearchSession })
  const transport = async (url, request) => {
    const packet = await read(url, request)
    if ([401, 403, 429].includes(packet.status)) stop.abort(new Error('Buro Happold public vacancy access is unavailable'))
    const headers = { ...packet.headers }
    delete headers['set-cookie']
    return { ...packet, headers, provenance: { method: url === INDIA_SEARCH ? 'POST' : 'GET' } }
  }
  return createFirstPartyHTMLScraper(config).run({ ...options, signal, transport })
}
