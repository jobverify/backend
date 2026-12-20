import { readNativeDocument, activeHead } from '../../scraper-support/utils/activeNativeHtml.js'
import { collectOracleRequisitionJobs } from '../../scraper-support/utils/oracleRequisitionInventory.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { createCurrentReader, need } from './currentRead20261220.js'

const CAREERS = 'https://www.jpmorganchase.com/careers'
const CANDIDATE = 'https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/requisitions'
const JOBS = 'https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/jobs'
const CLIENT = 'https://static.oracle.com/cdn/fa/oj-hcm-ce/2610.20.263210604/js/main-minimal.js'
const CLIENT_SHA = '546d3a82996d28a2255f51937848fd5577bce99d17359e20cb412808d933bbcd'
const SETTINGS = 'https://jpmc.fa.oraclecloud.com/hcmRestApi/CandidateExperience/en/siteSettings/CX_1001'
const API = 'https://jpmc.fa.oraclecloud.com/hcmRestApi/resources/latest'
const SCOPE = 'Completeness covers the configured public Oracle India query and validated native job details. Global company totals and browser activation are not claimed.'

// These GET templates and the truthy-only finder serializer are bound to the
// complete published client captured on 2026-12-20, not inferred from a vendor.
export function currentSearchURL({ page = 0 } = {}) {
  need(Number.isSafeInteger(page) && page >= 0 && page < 4167, 'invalid native query page')
  return `${API}/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=CX_1001,facetsList=NONE,limit=24,location=India${page ? ',offset=' + page * 24 : ''}`
}
const detailURL = id => `${API}/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22${id}%22,siteNumber=CX_1001`
const qualified = node => !node.inert && !node.nativeTagUnqualified
function careersDeclaration(text) {
  const document = readNativeDocument(text), titles = activeHead(text).titles
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel?.toLowerCase() === 'canonical')
  need(titles.length === 1 && titles[0] === 'Careers | JPMorganChase' && canonicals.length === 1
    && qualified(canonicals[0]) && canonicals[0].attrs.href === CAREERS
    && !document.nodes(node => node.tag === 'base' && node.attrs.href).length, 'current corporate careers identity changed')
  const declarations = document.nodes(node => node.tag === 'a' && node.attrs.href === CANDIDATE)
  need(declarations.length > 0 && declarations.every(node => qualified(node) && document.text(node)
    && !Object.keys(node.attrs).some(key => /^on/i.test(key))), 'current first-party Oracle declaration changed')
  return declarations.map(node => ({ href: node.attrs.href, label: document.text(node) }))
}
function shellDeclaration(text) {
  const document = readNativeDocument(text), titles = activeHead(text).titles
  const bases = document.nodes(node => node.tag === 'base'), html = document.nodes(node => node.tag === 'html')
  const scripts = document.nodes(node => node.tag === 'script' && node.attrs.src === CLIENT)
  need(titles.length === 1 && titles[0] === 'JPMC Candidate Experience page' && bases.length === 1
    && qualified(bases[0]) && bases[0].attrs.href === '/hcmUI/CandidateExperience/en/sites/CX_1001'
    && bases[0].attrs['data-apibaseurl'] === 'https://jpmc.fa.oraclecloud.com:443'
    && bases[0].attrs['data-sitenumber'] === 'CX_1001' && html.length === 1 && html[0].attrs.lang === 'en'
    && scripts.length === 1 && qualified(scripts[0]), 'current Oracle site/client declaration changed')
  return { siteNumber: 'CX_1001', apiBaseUrl: bases[0].attrs['data-apibaseurl'], language: 'en', client: CLIENT, settings: SETTINGS }
}
function settingsDeclaration(payload) {
  const app = payload?.app
  need(app?.apiBaseUrl === 'https://jpmc.fa.oraclecloud.com:443' && app.uiBaseUrl === 'https://jpmc.fa.oraclecloud.com:443/hcmUI'
    && app.siteNumber === 'CX_1001' && app.siteLang === 'en' && app.siteName === 'JPMC Candidate Experience page'
    && app.cdnUrl === CLIENT.slice(0, -'/js/main-minimal.js'.length) && Array.isArray(app.settings)
    && !app.settings.some(setting => ['ORA_IRC_CE_USE_JERSEY_ENDPOINT_FOR_REQ_SEARCH', 'IRC_ELASTIC_SEARCH_ENABLED'].includes(setting.settingKey) && setting.settingValue === 'true'), 'current Oracle settings identity or search variant changed')
  return { apiBaseUrl: app.apiBaseUrl, siteNumber: app.siteNumber, siteLang: app.siteLang, siteName: app.siteName, cdnUrl: app.cdnUrl, searchSettings: app.settings.filter(setting => /SEARCH|JERSEY|ELASTIC/.test(setting.settingKey)).sort((a, b) => a.settingKey.localeCompare(b.settingKey)) }
}
function visibleText(value) {
  if (typeof value !== 'string' || !value.trim()) return null
  const document = readNativeDocument(value)
  return document.text(document.nodes(node => node.tag === 'root')[0]) || null
}

export async function runCurrentOracle(options, entry, legacy) {
  need(options.detailConcurrency === undefined || options.detailConcurrency === 1, 'current native reads require serial detail concurrency')
  const authorized = new Set([CAREERS]), knownIds = new Set()
  const io = createCurrentReader(options, [[CAREERS, 'html']], { entry, maxReads: 600, roleURL: url => authorized.has(url), redirects: { [CANDIDATE]: { status: 302, target: JOBS } } })
  const audit = {
    source: 'chaseindia', configuredEntry: CAREERS, originalDocuments: [], listingPages: [], detailIdentities: [],
    currentClientSHA256: null, queryInventoryComplete: false, queryReportedTotal: null,
    observedIndiaJobs: 0, companyGlobalTotal: null, companyIndiaTotal: null,
    sourceScopeComplete: false, sourceListingComplete: false, companyInventoryQualified: false,
    lifecycleCleanupAllowed: false, inventoryCleanupAllowed: false, browserActivationVerified: false,
    publisherProgrammesExecuted: false, applicationEndpointFetched: false, applicationsSubmitted: false,
    closingDelegationMatched: false, inventoryScope: 'configured-native-india-query', scopeDescription: SCOPE,
  }
  const admit = (url, kind) => { authorized.add(url); io.allowNativeDetail(url, kind) }
  const read = async (url, kind, purpose) => {
    const page = await io.read(url)
    audit.originalDocuments.push({ url, purpose, kind, status: page.status, location: page.location, bodyNotRead: page.bodyNotRead ?? false, originalText: page.text, bodySHA256: page.sha256 })
    return page
  }
  const parseJSON = page => { try { return JSON.parse(page.text) } catch { need(false, 'declared native JSON is invalid') } }
  const delegation = async phase => {
    const first = await read(CAREERS, 'html', phase + '-careers'), careers = careersDeclaration(first.text)
    admit(CANDIDATE, 'html'); const redirect = await read(CANDIDATE, 'html', phase + '-declared-redirect')
    need(redirect.status === 302 && redirect.location === JOBS && redirect.bodyNotRead === true, 'declared candidate redirect changed')
    admit(JOBS, 'html'); const shellPage = await read(JOBS, 'html', phase + '-jobs-shell'), shell = shellDeclaration(shellPage.text)
    admit(CLIENT, 'script'); const programme = await read(CLIENT, 'script', phase + '-public-client')
    need(programme.sha256 === CLIENT_SHA, 'complete declared Oracle client changed; current request contract needs review')
    audit.currentClientSHA256 = programme.sha256
    admit(SETTINGS, 'json'); const settingsPage = await read(SETTINGS, 'json', phase + '-site-settings'), settings = settingsDeclaration(parseJSON(settingsPage))
    return { careers, shell, clientSHA256: programme.sha256, settings }
  }
  let ready = false
  try {
    const openingDelegation = await delegation('opening')
    const pageReads = new Map()
    const fetchJson = async url => {
      try {
        const listingMatch = url === currentSearchURL() ? 0 : url.startsWith(currentSearchURL() + ',offset=') ? Number(url.slice(url.lastIndexOf('=') + 1)) / 24 : null
        const isListing = listingMatch !== null && Number.isSafeInteger(listingMatch) && listingMatch >= 0 && url === currentSearchURL({ page: listingMatch })
        const detailId = /^\d{1,32}$/.test(url.split('Id=%22')[1]?.split('%22,')[0] ?? '') ? url.split('Id=%22')[1].split('%22,')[0] : null
        need(isListing || detailId && knownIds.has(detailId) && url === detailURL(detailId), 'undeclared native requisition request')
        admit(url, 'json'); const page = await read(url, 'json', isListing ? 'query-listing' : 'job-detail'), payload = parseJSON(page)
        if (isListing) {
          const collection = payload?.items?.[0]
          need(Array.isArray(payload?.items) && payload.items.length === 1 && collection.Location === 'India'
            && collection.SiteNumber === 'CX_1001' && collection.Facets === 'NONE' && Array.isArray(collection.requisitionList), 'current India query scope changed')
          const pass = (pageReads.get(url) ?? 0) + 1; pageReads.set(url, pass)
          audit.listingPages.push({ url, pass, offset: collection.Offset, limit: collection.Limit, total: collection.TotalJobsCount, ids: collection.requisitionList.map(row => row.Id) })
          audit.queryReportedTotal ??= collection.TotalJobsCount
          for (const row of collection.requisitionList) if (/^\d{1,32}$/.test(row.Id)) knownIds.add(String(row.Id))
        } else audit.detailIdentities.push({ requestedId: detailId, returnedIds: payload?.items?.map(row => row.Id) ?? null })
        io.check(); return payload
      } catch (error) {
        // A denied or failed detail owns the source. The legacy collector must
        // not absorb it and proceed to the next requisition.
        io.abort(error); throw error
      }
    }
    const jobs = await collectOracleRequisitionJobs({
      source: 'chaseindia', siteNumber: 'CX_1001', buildSearchUrl: currentSearchURL, buildJobDetailApiUrl: detailURL,
      extractSearchResults: legacy.extractSearchResults,
      extractJobDetail(payload, listing) {
        const detail = payload?.items?.[0] ?? {}, job = legacy.extractJobDetail(payload, listing)
        const text = ['ExternalDescriptionStr', 'ExternalResponsibilitiesStr', 'ExternalQualificationsStr'].map(key => visibleText(detail[key])).filter(Boolean).join('\n')
        return { ...job, jobDescription: text || null, minimumQualification: visibleText(detail.StudyLevel || detail.ExternalQualificationsStr), preferredQualification: null }
      },
      maxPages: options.maxPages ?? Infinity, maxJobs: options.maxJobs ?? null, signal: io.signal, detailConcurrency: 1, fetchJson,
    })
    const queryEvidence = readInventoryEvidence(jobs)
    audit.queryInventoryComplete = queryEvidence.listingComplete === true
    audit.queryEvidence = queryEvidence
    const closingDelegation = await delegation('closing')
    need(JSON.stringify(openingDelegation) === JSON.stringify(closingDelegation), 'closing first-party Oracle delegation changed')
    audit.closingDelegationMatched = true; audit.observedIndiaJobs = jobs.length
    const cleanupAllowed = audit.queryInventoryComplete && jobs.length > 0 && jobs.every(job => job.sourceDetailComplete === true)
    Object.assign(audit, { sourceScopeComplete: audit.queryInventoryComplete, sourceListingComplete: audit.queryInventoryComplete,
      lifecycleCleanupAllowed: cleanupAllowed, inventoryCleanupAllowed: cleanupAllowed })
    for (const job of jobs) {
      io.check(); const scrapedAt = typeof options.now === 'function' ? options.now() : new Date().toISOString(); io.check()
      Object.assign(job, { scrapedAt, companyCareerPage: CAREERS, companyDomain: 'jpmorganchase.com', atsPlatform: 'oracle-cloud', lifecycleCleanupAllowed: cleanupAllowed, inventoryCleanupAllowed: cleanupAllowed })
    }
    Object.assign(audit, io.stats())
    if (!audit.queryInventoryComplete) attachSourceObservationEvidence(jobs, { source: 'chaseindia', recordKind: 'vacancy-rows', observedRecordCount: knownIds.size, observedVacancyCount: knownIds.size, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    attachInventoryEvidence(jobs, { ...queryEvidence, lifecycleCleanupAllowed: cleanupAllowed })
    io.check(); ready = true; return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.assign(error, { softFailure: error.softFailure ?? true, abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false, inventoryCleanupAllowed: false })
      Object.defineProperty(error, 'nativeCollectionEvidence', { value: { ...audit, ...io.stats() }, configurable: true })
    }
    throw error
  } finally { io.close({ checkCompletion: ready }) }
}
