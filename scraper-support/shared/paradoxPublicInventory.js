import {disposeResponseBody} from './responseBodyDisposal.js'
import {parse} from 'acorn'
import {readNativeDocument, extractActiveDescription, decodeNativeEntities} from '../utils/activeNativeHtml.js'
import {nativeCountryName} from './nativeJobPosting.js'
import {attachInventoryEvidence} from '../utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../utils/sourceObservationEvidence.js'
import {performance} from 'node:perf_hooks'

const need = (condition, message) => {
  if (!condition) throw Object.assign(new Error(`Paradox native inventory: ${message}`), {
    softFailure: true, abortRetries: true, failureKind: 'parser_or_contract_error',
  })
}
const member = (node, name) => node?.type === 'MemberExpression' && !node.computed
  && node.object?.name === 'window' && node.property?.name === name

const checkJson = node => {
  if (node.type === 'ObjectExpression') {
    const keys = new Set()
    for (const property of node.properties) {
      need(property.type === 'Property' && property.kind === 'init' && !property.computed
        && !property.method && !property.shorthand, 'nonliteral state property')
      const key = String(property.key.value ?? property.key.name)
      need(!keys.has(key), 'duplicate state property')
      keys.add(key)
      checkJson(property.value)
    }
  } else if (node.type === 'ArrayExpression') {
    for (const value of node.elements) { need(value, 'sparse state array'); checkJson(value) }
  } else {
    need(node.type === 'Literal' && !node.regex && typeof node.value !== 'bigint'
      || node.type === 'UnaryExpression' && node.operator === '-'
        && node.argument.type === 'Literal' && typeof node.argument.value === 'number', 'nonliteral state value')
  }
}

// Read the assignment boundary from syntax, never by executing publisher code.
// Current pages append a separate __BUILD__ assignment in the same script.
export const readParadoxPreload = html => {
  const document = readNativeDocument(html)
  const states = []
  for (const script of document.nodes(node => node.tag === 'script' && !node.attrs.src
    && /^(?:|(?:text|application)\/(?:java|ecma)script)$/i.test(node.attrs.type || ''))) {
    if (!(script.raw || '').includes('__PRELOAD_STATE__')) continue
    need(!Object.hasOwn(script.attrs, 'nomodule') && !Object.keys(script.attrs).some(key => /^on/i.test(key)), 'unreviewed state script activation')
    let program
    try { program = parse(script.raw, {ecmaVersion: 'latest'}) } catch { need(false, 'invalid state script') }
    let count = 0
    for (const statement of program.body) {
      const expression = statement.type === 'ExpressionStatement' ? statement.expression : null
      need(expression?.type === 'AssignmentExpression' && expression.operator === '=', 'unreviewed state script statement')
      if (member(expression.left, '__PRELOAD_STATE__')) {
        need(++count === 1, 'duplicate state assignment')
        checkJson(expression.right)
        try { states.push(JSON.parse(script.raw.slice(expression.right.start, expression.right.end))) }
        catch { need(false, 'state is not JSON') }
      } else need(member(expression.left, '__BUILD__') && expression.right.type === 'Literal'
        && typeof expression.right.value === 'string', 'unreviewed state script assignment')
    }
    need(count === 1, 'missing state assignment')
  }
  need(states.length <= 1, 'ambiguous active state')
  return states[0] || null
}

export const paradoxIndiaRows = state => {
  const rows = state?.jobSearch?.jobs
  need(Array.isArray(rows), 'missing native jobs')
  return rows.filter(row => Array.isArray(row?.locations) && row.locations.length
    && row.locations.every(location => nativeCountryName(location.country) === 'India'
      && (!location.countryAbbr || nativeCountryName(location.countryAbbr) === 'India')))
}

const profiles = {
  fedex: {origin: 'https://careers.fedex.com', company: 'FedEx', nativeCompany: 'paradox-fedexapi.paradox.ai-FedEx',
    nativeWorkdayCompany: 'Federal Express Corporation - PROD external', nativeWorkdayCompanyID: '25_2634_external',
    descriptionClass: 'c-job-details-content__description', countryFilter: true},
  gevernova: {origin: 'https://careers.gevernova.com', company: 'GE Vernova', nativeCompany: 'GE Vernova - PROD',
    descriptionClass: 'description', employer: 'GE Vernova', unorderedFacetFields: ['city', 'state']},
}
const text = value => typeof value === 'string' ? decodeNativeEntities(value).replace(/\s+/g, ' ').trim() : ''
const stable = value => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item)
// GE's filter renderer keys these bucket choices by custom_value. Case-distinct
// labels with equal display sort order can exchange positions between reads.
// Compare their complete objects as a multiset; retain duplicates and every
// field, and keep jobs, page state and all other arrays in their original order.
const listingSnapshot = (search, profile) => stable({...search,
  ...(Array.isArray(search.facets) ? {facets: search.facets.map(facet => {
    const buckets = facet?.facet_field_keyvalue
    if (!profile.unorderedFacetFields?.includes(facet?.field) || !Array.isArray(buckets)
      || !buckets.every(bucket => bucket && typeof bucket === 'object' && !Array.isArray(bucket)
        && typeof bucket.original_value === 'string' && typeof bucket.custom_value === 'string'
        && Number.isSafeInteger(bucket.doc_count) && bucket.doc_count >= 0)) return facet
    const sorted = buckets.map(bucket => ({bucket, key: stable(bucket)}))
      .sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
    return {...facet, facet_field_keyvalue: sorted.map(item => item.bucket)}
  })} : {}),
})
const hasClass = (node, value) => (node.attrs.class || '').split(/\s+/).includes(value)
const httpURL = value => {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password && !url.port ? url.href : null }
  catch { return null }
}
const pageURL = (profile, page) => profile.origin + '/jobs' + (page > 1 ? '/page/' + page : '')
  + (profile.countryFilter ? '?filter[country][0]=India' : '')
const nativeDate = value => {
  if (value == null || value === '') return null
  need(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?$/.test(value)
    && Number.isFinite(Date.parse(value)), 'invalid native date')
  const day = new Date(value.slice(0,10) + 'T00:00:00Z')
  need(Number.isFinite(day.getTime()) && day.toISOString().slice(0,10) === value.slice(0,10), 'invalid native date')
  return value
}

const readNativeJson = raw => {
  let program
  try { program = parse('(' + raw + '\n)', {ecmaVersion: 'latest'}) }
  catch { need(false, 'invalid native JSON') }
  need(program.body.length === 1 && program.body[0].type === 'ExpressionStatement', 'invalid native JSON expression')
  checkJson(program.body[0].expression)
  try { return JSON.parse(raw) }
  catch { need(false, 'native data is not JSON') }
}

// Only the native HTTP reader can witness this exact terminal listing response.
// Caller/body-only errors cannot supply redirect authority by matching fields.
const nativeRootRedirects = new WeakMap()
const fetchNativeText = async (url, {signal, callerSignal} = {}) => {
  signal?.throwIfAborted()
  const requestSignal = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(20000)])
  const response = await fetch(url, {signal: requestSignal, redirect: 'manual',
    headers: {Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 (compatible; Jobverify careers inventory check)'}})
  if (response.status !== 200) {
    const redirect = {requestedUrl: url, responseUrl: response.url,
      status: response.status, location: response.headers.get('location')}
    await disposeResponseBody(response, {signal: callerSignal, bestEffort: true})
    const error = Object.assign(new Error(`Paradox public response HTTP ${response.status}`), {
      status: response.status, abortRetries: true, softFailure: true,
      failureKind: [401,403,429].includes(response.status) ? 'blocked_or_access_denied' : 'network_or_timeout',
    })
    if (redirect.status === 302 && redirect.responseUrl === url && redirect.location === '/') {
      nativeRootRedirects.set(error, redirect)
    }
    throw error
  }
  const chunks = []; let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    need(size <= 4 * 1024 * 1024, 'public response exceeds body limit')
    chunks.push(chunk)
  }
  signal?.throwIfAborted()
  return Buffer.concat(chunks).toString('utf8')
}

const role = (html, row, profile) => {
  const document = readNativeDocument(html)
  const postings = document.nodes(node => node.tag === 'script' && !node.attrs.src && node.attrs.type === 'application/ld+json')
    .map(node => readNativeJson(node.raw)).filter(value => value?.['@type'] === 'JobPosting')
  need(postings.length === 1, 'missing or ambiguous native JobPosting')
  const posting = postings[0], sourceURL = new URL(row.originalURL, profile.origin + '/').href
  need(posting.url === sourceURL && text(posting.title) === text(row.title)
    && posting.identifier?.value === row.reference && posting.identifier?.name === 'Job ID', 'native listing/detail identity changed')
  need(document.nodes(node => node.tag === 'h1' && document.text(node) === text(row.title)).length === 1, 'native visible role title changed')
  const employer = profile.employer || row.brandName
  const workdayMirror = Boolean(profile.nativeWorkdayCompany && row.companyName === profile.nativeWorkdayCompany
    && row.companyID === profile.nativeWorkdayCompanyID)
  need(text(employer) && text(posting.hiringOrganization?.name) === text(employer)
    && (row.companyName === profile.nativeCompany || workdayMirror)
    && (!profile.countryFilter || workdayMirror || row.accountName === 'FedEx'), 'native employer changed')
  const locations = Array.isArray(posting.jobLocation) ? posting.jobLocation : [posting.jobLocation]
  need(locations.length && locations.every(location => nativeCountryName(location?.address?.addressCountry) === 'India'), 'native role country is unresolved or contradictory')
  const containers = document.nodes(node => hasClass(node, profile.descriptionClass))
  need(containers.length === 1, 'missing or ambiguous full native description')
  const container = profile.countryFilter ? {...containers[0], children: containers[0].children.filter(child =>
    typeof child === 'string' || child.tag !== 'h2' || document.text(child) !== 'Description')} : containers[0]
  const visibleDescription = document.text(container), schemaDescription = extractActiveDescription(posting.description)
  need(schemaDescription?.length >= 100 && visibleDescription.length >= 100
    && visibleDescription.replace(/\s/g, '') === schemaDescription.replace(/\s/g, ''), 'full native criteria differ from the visible role')
  const applyURL = httpURL(row.applyURL)
  need(applyURL && document.nodes(node => node.tag === 'a' && httpURL(node.attrs.href) === applyURL).length > 0, 'native role application binding changed')
  need(!/\b(?:this (?:job|position) is no longer available|position has been filled)\b/i.test(document.text(container)), 'native role is unavailable')
  const fields = new Map((row.customFields || []).map(field => [field.cfKey, field.value]))
  need(!['1',true].includes(fields.get('cf_workday_closed')), 'native role is closed')
  const posted = nativeDate(posting.datePosted)
  const closing = nativeDate(posting.validThrough || fields.get('cf_posting_end_date'))
  return {posting, description: visibleDescription, sourceURL, applyURL, posted, closing}
}

export const createParadoxPublicScraper = (source, options = {}) => {
  const profile = profiles[source]
  need(profile, 'unreviewed source profile')
  need(options && Object.getPrototypeOf(options) === Object.prototype
    && Object.keys(options).every(key => ['partialInventoryComparison', 'preservePartialOnNativeRootRedirect'].includes(key)), 'invalid comparison options')
  const comparison = options.partialInventoryComparison
  need(comparison === undefined || source === 'gevernova' && typeof comparison === 'function', 'invalid comparison source or function')
  const preservePartialOnNativeRootRedirect = options.preservePartialOnNativeRootRedirect
  need(preservePartialOnNativeRootRedirect === undefined || source === 'gevernova'
    && preservePartialOnNativeRootRedirect === true, 'invalid native root redirect source or option')
  return {async run({fetchText = fetchNativeText, signal: callerSignal, maxPages = 10, maxJobs = 250,
    sourceTimeoutMs = 120000, now = new Date()} = {}) {
    const sourceStartedAt = comparison ? performance.now() : null
    callerSignal?.throwIfAborted()
    need(Number.isSafeInteger(maxPages) && maxPages > 0 && maxPages <= 1000
      && Number.isSafeInteger(maxJobs) && maxJobs > 0 && maxJobs <= 10000, 'invalid collection bounds')
    need(Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 120000, 'invalid source deadline')
    const workAbort = new AbortController()
    const signal = AbortSignal.any([workAbort.signal, AbortSignal.timeout(sourceTimeoutMs), ...(callerSignal ? [callerSignal] : [])])
    // Timers cannot fire during synchronous source-owned comparison/reader work.
    // Keep the existing default path, but bound the opt-in path by elapsed time.
    const checkBudget = () => {
      callerSignal?.throwIfAborted(); signal.throwIfAborted()
      if (comparison && performance.now() - sourceStartedAt >= sourceTimeoutMs) {
        throw new DOMException('The operation was aborted due to timeout', 'TimeoutError')
      }
    }
    let totalBytes = 0
    const checkedAt = new Date(typeof now === 'function' ? now() : now).toISOString()
    const read = async url => {
      if (comparison) checkBudget()
      else signal?.throwIfAborted()
      let html
      try { html = await fetchText(url, {signal, callerSignal, cache: 'no-store'}) }
      catch (error) { callerSignal?.throwIfAborted(); signal.throwIfAborted(); throw error }
      if (comparison) checkBudget()
      else signal?.throwIfAborted()
      need(typeof html === 'string', 'native reader did not return HTML')
      const bytes = Buffer.byteLength(html, 'utf8')
      totalBytes += bytes
      need(bytes <= 4 * 1024 * 1024 && totalBytes <= 64 * 1024 * 1024, 'native response byte bound exceeded')
      if (/<title[^>]*>\s*(?:Just a moment|Radware Captcha Page|Access Denied|Robot Check)|cf-chl-|sucuri_cloudproxy_js|_Incapsula_Resource/i.test(html)) {
        throw Object.assign(new Error('Paradox public access challenge'), {softFailure: true, abortRetries: true, failureKind: 'blocked_or_access_denied'})
      }
      return html
    }
    const jobs = [], pages = [], ids = new Set(), requisitions = new Set(), selectedNativeRecords = [], heldNativeRecords = []
    const countDriftEvents = []
    const comparePartial = (opening, closing, context) => {
      if (!comparison) return false
      checkBudget()
      // A source hook cannot admit changed selected cards or search directives.
      const projection = search => ({...search, totalJob: null, facets: null,
        ...(context.phase === 'pagination' ? {jobs: null, params: {...search.params, page_number: null}} : {})})
      if (stable(projection(opening)) !== stable(projection(closing))) return false
      const before = structuredClone(opening), after = structuredClone(closing)
      checkBudget()
      let result
      try { result = comparison(before, after, Object.freeze({...context})) }
      catch (error) { callerSignal?.throwIfAborted(); signal.throwIfAborted(); throw error }
      if (result && typeof result.then === 'function') {
        Promise.resolve(result).catch(() => {})
        checkBudget()
        need(false, 'comparison must be synchronous')
      }
      checkBudget()
      need(result === null || result && Object.getPrototypeOf(result) === Object.prototype
        && Object.keys(result).length === 1 && result.kind === 'native-total-and-facet-count-drift', 'invalid comparison result')
      if (!result) return false
      countDriftEvents.push({...context, openingTotal: opening.totalJob, closingTotal: closing.totalJob})
      return true
    }
    let total = null, observed = 0, complete = false, paginationStop = null
    const searchPage = (html, page) => {
      const state = readParadoxPreload(html), search = state?.jobSearch
      need(Array.isArray(search?.jobs) && Number.isSafeInteger(search.totalJob) && search.totalJob >= 0
        && search.isLoading === false && Number(search.params?.page_number || 1) === page, 'native search envelope changed')
      need(!profile.countryFilter || stable(search.params?.filter?.country) === '["India"]', 'native India filter changed')
      return {state, search}
    }
    for (let page = 1; page <= maxPages && jobs.length < maxJobs; page++) {
      const url = pageURL(profile, page)
      let html
      try { html = await read(url) }
      catch (error) {
        callerSignal?.throwIfAborted(); signal.throwIfAborted()
        const redirect = nativeRootRedirects.get(error)
        // Reviewed FedEx and opted-in GE Vernova pagination redirect to root
        // despite a larger reported total. Recheck every accepted listing page
        // below and retain only already twice-qualified roles as a partial
        // observation. No root/alternate URL is followed, or zero inferred.
        if (source !== 'fedex' && !preservePartialOnNativeRootRedirect || !pages.length || observed <= 0 || observed >= total
          || !redirect || redirect.requestedUrl !== url) throw error
        paginationStop = {reason: 'native-listing-redirected-to-root', ...redirect,
          reportedTotal: total, observedRecords: observed}
        break
      }
      const {state, search} = searchPage(html, page)
      if (total === null) total = search.totalJob
      need((search.totalJob === total || comparePartial(pages[0].opening, search, {phase: 'pagination', page, url}))
        && observed + search.jobs.length <= search.totalJob, 'native total changed during pagination')
      need(search.jobs.length || observed === total, 'native pagination ended early')
      pages.push({url, page, snapshot: listingSnapshot(search, profile), ...(comparison ? {opening: structuredClone(search)} : {})})
      for (const row of search.jobs) {
        need(typeof row?.uniqueID === 'string' && row.uniqueID && !ids.has(row.uniqueID), 'duplicate or missing native posting identity')
        ids.add(row.uniqueID)
        selectedNativeRecords.push(structuredClone(row))
      }
      observed += search.jobs.length
      const ready = []
      for (const row of paradoxIndiaRows(state)) {
        if (requisitions.has(row.reference)) continue
        need(typeof row.reference === 'string' && row.reference && row.title && row.originalURL, 'missing public native role identity')
        if (![false,'false'].includes(row.isInternal) || String(row.postingType) !== '1') {
          heldNativeRecords.push({reason: 'native-publication-state-unqualified', record: structuredClone(row)})
          continue
        }
        const workdayMirror = profile.nativeWorkdayCompany && row.companyName === profile.nativeWorkdayCompany
          && row.companyID === profile.nativeWorkdayCompanyID
        if (row.companyName !== profile.nativeCompany && !workdayMirror) {
          heldNativeRecords.push({reason: 'native-employer-contract-unqualified', record: structuredClone(row)})
          continue
        }
        if (!text(profile.employer || row.brandName)) {
          heldNativeRecords.push({reason: 'native-employer-name-unqualified', record: structuredClone(row)})
          continue
        }
        const url = new URL(row.originalURL, profile.origin + '/')
        need(url.origin === profile.origin && !url.search && !url.hash
          && url.pathname.endsWith('/job/' + (workdayMirror ? row.uniqueID : row.reference)), 'native role URL changed')
        ready.push({row, url})
        requisitions.add(row.reference)
      }
      const qualify = async ({row, url}) => {
        const opening = role(await read(url.href), row, profile)
        const closing = role(await read(url.href), row, profile)
        need(stable(opening) === stable(closing), 'closing native role changed')
        if (opening.closing && Date.parse(opening.closing.includes('T') ? opening.closing : opening.closing + 'T23:59:59.999Z') < Date.parse(checkedAt)) {
          heldNativeRecords.push({reason: 'native-expiry-passed', record: structuredClone(row), jobPosting: structuredClone(opening.posting)})
          return null
        }
        const location = row.locations[0]
        return {source, company: profile.company, title: text(row.title), jobId: row.reference,
          requisitionId: row.requisitionID || row.reference, country: 'India', city: location.city || null,
          location: location.locationText || [location.city,location.state,'India'].filter(Boolean).join(', '),
          locations: row.locations.map(location => location.locationText), sourceUrl: opening.sourceURL,
          applyUrl: opening.applyURL, link: opening.applyURL, employmentType: (row.employmentType || []).join(', ') || null,
          jobDescription: opening.description, sourceDescription: opening.posting.description,
          postingDate: opening.posted, closingDate: opening.closing, sourceClosingDateIsExact: Boolean(opening.closing?.includes('T')),
          sourcePostedDateRaw: opening.posted, firstEverPostedAt: null,
          remoteStatus: row.isRemote ? 'Remote' : 'On-site', scrapedAt: checkedAt,
          nativeListingRecord: structuredClone(row), nativeJobPosting: structuredClone(opening.posting),
          nativeClosingJobPosting: structuredClone(closing.posting),
          sourceDetailComplete: true, sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
          sourceNativeClosingContext: {fullRoleRechecked: true, selectedListingPagesRechecked: true, companyScopeComplete: false},
        }
      }
      // Keep each role's opening/closing reads paired. A fatal role/access error
      // cancels its peers and is observed before any later page is requested.
      for (let cursor = 0; cursor < ready.length && jobs.length < maxJobs;) {
        signal.throwIfAborted()
        const batch = ready.slice(cursor, cursor + Math.min(4, maxJobs - jobs.length))
        cursor += batch.length
        const settled = await Promise.allSettled(batch.map(candidate => qualify(candidate).catch(error => {
          if (!workAbort.signal.aborted) workAbort.abort(error)
          throw error
        })))
        const failed = settled.find(item => item.status === 'rejected')
        if (failed) { callerSignal?.throwIfAborted(); throw failed.reason }
        jobs.push(...settled.map(item => item.value).filter(Boolean))
      }
      complete = observed === total
      if (complete) break
    }
    for (const page of pages) {
      const {search} = searchPage(await read(page.url), page.page)
      need(listingSnapshot(search, profile) === page.snapshot
        || comparePartial(page.opening, search, {phase: 'closing', page: page.page, url: page.url}), 'closing native listing changed')
      if (comparison) page.closing = structuredClone(search)
    }
    if (countDriftEvents.length) complete = false
    if (jobs.length) jobs[0].nativeInventoryContext = {selectedNativeRecords, heldNativeRecords,
      observedRecordCount: observed, selectedPaginationComplete: complete, companyScopeComplete: false,
      ...(paginationStop ? {paginationStop} : {})}
    attachInventoryEvidence(jobs, {status: 'coverage-gap', surface: pageURL(profile,1), firstParty: true,
      listingComplete: false, pagesFetched: pages.length * 2, reportedTotal: null, indiaFacetCount: null,
      verifiedAt: checkedAt, reason: `qualified-native-India-roles=${jobs.length};held-native-India-roles=${heldNativeRecords.length};selected-native-rows=${observed};selected-pagination-complete=${complete};whole-company-scope-unqualified;cleanup-forbidden${paginationStop ? ';pagination-stop=' + paginationStop.reason : ''}`})
    attachSourceObservationEvidence(jobs, {source, recordKind: 'vacancy-rows', observedRecordCount: observed,
      observedVacancyCount: observed, sourceScopeComplete: false})
    if (paginationStop || comparison) Object.defineProperty(jobs, 'nativeCollectionEvidence', {value: {
      source, recordKind: 'vacancy-rows', selectedNativeRecords, heldNativeRecords,
      observedRecordCount: observed, observedVacancyCount: observed, selectedPaginationComplete: false,
      ...(paginationStop ? {paginationStop} : {}), sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null,
      ...(comparison ? {selectedListingPages: pages.map(({url, page, opening, closing}) => ({url, page, opening, closing})), countDriftEvents} : {}),
      lifecycleCleanupAllowed: false,
    }, configurable: true})
    if (comparison) checkBudget()
    return jobs
  }}
}
