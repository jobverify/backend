import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { nativeCountryName, nativeLocationCountryName, plainNativeHTML } from '../../scraper-support/shared/nativeJobPosting.js'
import { normalizeCity } from '../../scraper-support/utils/cityNormalizer.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { collectOracleRequisitionJobs } from '../../scraper-support/utils/oracleRequisitionInventory.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { EXPLEO_CATALOG } from './catalog.js'

const { source, companyName, companyCareerPage } = EXPLEO_CATALOG
const ORIGIN = 'https://iacfgs.fa.ocs.oraclecloud.com'
const SITE_NUMBER = 'CX_1001'
const SITE_PATH = '/hcmUI/CandidateExperience/en/sites/Expleo'
const API = ORIGIN + '/hcmRestApi/resources/latest'
const CLIENT_ROOT = 'https://static.oracle.com/cdn/fa/oj-hcm-ce/2607.28.263010124'
export const EXPLEO_ORACLE_BOARD = ORIGIN + SITE_PATH + '/jobs'
export const EXPLEO_ORACLE_SETTINGS = ORIGIN + '/hcmRestApi/CandidateExperience/en/siteSettings/' + SITE_NUMBER
export const EXPLEO_ORACLE_CLIENT = CLIENT_ROOT + '/js/main-minimal.js'

export const buildExpleoOracleSearchUrl = ({ page = 0 } = {}) =>
  API + '/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations'
    + '&finder=findReqs;siteNumber=' + SITE_NUMBER + ',facetsList=NONE,limit=24,location=India'
    + (page ? ',offset=' + page * 24 : '')

export const buildExpleoOracleDetailUrl = id =>
  API + '/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22'
    + encodeURIComponent(id) + '%22,siteNumber=' + SITE_NUMBER

const contractError = message => Object.assign(new Error('Expleo Oracle: ' + message), {
  failureKind: 'upstream_contract_changed', abortRetries: true, softFailure: true, lifecycleCleanupAllowed: false,
})
const need = (condition, message) => { if (!condition) throw contractError(message) }
const active = node => !node.inert && !node.nativeTagUnqualified
const list = records => Array.isArray(records) ? records : []
const text = value => typeof value === 'string' && value.trim() ? value.trim() : null
const date = value => text(value) && Number.isFinite(Date.parse(value)) ? value : null
const publicRole = id => ORIGIN + SITE_PATH + '/job/' + encodeURIComponent(id)

const bindCareers = html => {
  const doc = readNativeDocument(html)
  const canonicals = doc.nodes(node => active(node) && node.tag === 'link' && node.attrs.rel === 'canonical')
  const titles = activeHead(html).titles
  const links = doc.nodes(node => active(node) && node.tag === 'a'
    && doc.text(node).trim().toLowerCase() === 'find jobs')
  need(titles.length === 1 && titles[0] === 'Expleo | Career : Grow Your Skills and Potential'
    && canonicals.length === 1 && canonicals[0].attrs.href === companyCareerPage
    && !doc.nodes(node => node.tag === 'base' && node.attrs.href).length
    && links.length > 0 && links.every(node => node.attrs.href === EXPLEO_ORACLE_BOARD),
  'the corporate careers page changed its candidate site declaration')
}

const bindBoard = html => {
  const doc = readNativeDocument(html)
  const bases = doc.nodes(node => active(node) && node.tag === 'base')
  const clients = doc.nodes(node => active(node) && node.tag === 'script' && node.attrs.src === EXPLEO_ORACLE_CLIENT)
  const titles = activeHead(html).titles
  need(titles.length === 1 && titles[0] === 'Expleo' && bases.length === 1 && clients.length === 1
    && bases[0].attrs.href === SITE_PATH && bases[0].attrs['data-sitenumber'] === SITE_NUMBER
    && bases[0].attrs['data-apibaseurl'] === ORIGIN + ':443',
  'the native candidate site or its published client changed')
}

const bindSettings = ({ app } = {}) => {
  const settings = new Map(list(app?.settings).map(row => [row.settingKey, row.settingValue]))
  need(app?.siteNumber === SITE_NUMBER && app.siteLang === 'en' && app.siteName === 'Expleo'
    && app.apiBaseUrl === ORIGIN + ':443' && app.cdnUrl === CLIENT_ROOT
    && settings.get('LOCATIONS_FACET_ENABLED') === 'true' && settings.get('ADDRESS_SEARCH_ENABLED') === 'true',
  'the public API site or location search settings changed')
}

const indiaLocation = row => {
  if ((nativeCountryName(row.PrimaryLocationCountry) || nativeLocationCountryName(row.PrimaryLocation)) === 'India') {
    return text(row.PrimaryLocation) || 'India'
  }
  const secondary = list(row.secondaryLocations).find(value =>
    (nativeCountryName(value?.CountryCode) || nativeLocationCountryName(value?.LocationName)) === 'India')
  return secondary ? text(secondary.LocationName) || 'India' : null
}

const listRole = row => {
  const location = indiaLocation(row)
  if (!location) return []
  return [{
    jobId: String(row.Id), requisitionId: String(row.Id), title: row.Title,
    company: companyName, location, country: 'India', sourceUrl: publicRole(row.Id),
    postingDate: date(row.PostedDate),
  }]
}

const detailRole = (payload, listing) => {
  const detail = payload.items[0]
  const location = indiaLocation(detail) || listing.location
  const worksite = list(detail.workLocation).find(row => nativeCountryName(row?.Country) === 'India' && text(row.TownOrCity))
  const authoredCity = location.split(',').map(value => value.trim())
    .find(value => value && !/^(?:\d{6}|india|remote|hybrid)$/i.test(value))
  const requirements = plainNativeHTML(detail.ExternalQualificationsStr || '') || null
  const description = [detail.ExternalDescriptionStr, detail.ExternalResponsibilitiesStr, detail.ExternalQualificationsStr]
    .filter(value => typeof value === 'string').map(plainNativeHTML).filter(Boolean)
  return {
    ...listing, location, city: normalizeCity(worksite?.TownOrCity || authoredCity),
    department: text(detail.Department) || text(detail.JobFunction),
    employmentType: text(detail.JobSchedule) || text(detail.JobType),
    postingDate: date(detail.ExternalPostedStartDate) || listing.postingDate,
    closingDate: date(detail.ExternalPostedEndDate),
    minimumQualification: requirements, jobDescription: [...new Set(description)].join('\n\n') || null,
    applyUrl: listing.sourceUrl, applicationAvailability: null,
  }
}

export const runCurrentExpleoOracle = async ({
  fetchImpl = fetch, signal, maxJobs = null, now = () => new Date().toISOString(),
} = {}) => {
  const terminal = new AbortController()
  const scopeSignal = signal ? AbortSignal.any([signal, terminal.signal]) : terminal.signal
  const seen = new Set()
  const read = async (url, kind, readSignal = scopeSignal) => {
    const reply = await boundedDeclaredPublicGet(url, {
      signal: readSignal, overflowError: contractError('the public response exceeds the read limit'),
      fetchImpl: (target, init) => fetchImpl(target, { ...init, credentials: 'omit', cache: 'no-store' }),
    })
    const headers = new Headers(reply.headers)
    const response = { status: reply.status, url: reply.url, headers }
    if (isHttpAccessChallenge(response) || reply.status >= 400) throw buildHttpError(response, url)
    const content = headers.get('content-type') || ''
    need(reply.status === 200 && reply.url === url
      && (kind === 'html' ? /^text\/html(?:;|$)/i.test(content) : /^application\/(?:json|[\w.-]+\+json)(?:;|$)/i.test(content)),
    'the public response changed status, representation, or destination')
    const body = Buffer.from(reply.bodyBase64, 'base64').toString('utf8')
    if (kind === 'html') return body
    try { return JSON.parse(body) } catch { throw contractError('the public response is invalid JSON') }
  }

  bindCareers(await read(companyCareerPage, 'html'))
  bindBoard(await read(EXPLEO_ORACLE_BOARD, 'html'))
  bindSettings(await read(EXPLEO_ORACLE_SETTINGS, 'json'))

  const fetchJson = async (url, { signal: requestSignal } = {}) => {
    const detail = url.startsWith(API + '/recruitingCEJobRequisitionDetails?')
    try {
      if (detail) {
        const id = /;Id=%22(\d{1,32})%22,siteNumber=CX_1001$/.exec(url)?.[1]
        need(seen.has(id) && url === buildExpleoOracleDetailUrl(id), 'a role is outside the verified India query')
      }
      const result = await read(url, 'json', requestSignal)
      if (detail) {
        need(Array.isArray(result?.items) && result.items.length === 1 && result.items[0], 'the native detail envelope changed')
      } else {
        const native = result?.items?.[0]
        need(Array.isArray(result?.items) && result.items.length === 1 && native?.SiteNumber === SITE_NUMBER
          && native.Location === 'India' && native.Facets === 'NONE' && Array.isArray(native.requisitionList),
        'the native listing does not echo the requested India scope')
        for (const role of native.requisitionList) if (/^\d{1,32}$/.test(role?.Id)) seen.add(String(role.Id))
      }
      return result
    } catch (error) {
      if (!detail || error?.accessChallenge || ![404, 410].includes(error?.httpStatus)) terminal.abort(error)
      throw error
    }
  }

  const native = await collectOracleRequisitionJobs({
    source, siteNumber: SITE_NUMBER, buildSearchUrl: buildExpleoOracleSearchUrl,
    buildJobDetailApiUrl: buildExpleoOracleDetailUrl, fetchJson, signal: scopeSignal, maxJobs,
    extractSearchResults: payload => payload.items[0].requisitionList.flatMap(listRole),
    extractJobDetail: detailRole,
  })
  const jobs = native.filter(job => job.sourceDetailComplete).map(job => ({
    ...job, sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  }))
  attachInventoryEvidence(jobs, {
    status: jobs.length ? 'discovery-only' : 'coverage-gap', surface: EXPLEO_ORACLE_BOARD,
    firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
    pagesFetched: readInventoryEvidence(native)?.pagesFetched,
    reportedTotal: null, indiaFacetCount: null, verifiedAt: now(), reason: 'expleo-oracle-india-query',
  })
  return attachSourceObservationEvidence(jobs, {
    source, recordKind: 'vacancy-rows', observedRecordCount: seen.size, observedVacancyCount: seen.size,
    sourceScopeComplete: false,
  })
}
