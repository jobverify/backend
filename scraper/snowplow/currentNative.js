import {settingsFor,runtime,bounded,failure} from './nativeRuntime20261107.js'
import {nativeTransport,MAX_BYTES} from './nativeTransport20261107.js'
import fs from 'node:fs'
import {types} from 'node:util'
import {createHash} from 'node:crypto'
import {createHiBobNativeInventory} from '../../scraper-support/hibob/nativeInventory.js'
import {readInventoryEvidence, attachInventoryEvidence, normalizeInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {NATIVE_CONFIG} from './catalog.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {reviewSnowplowCorporateChrome} from './corporateChrome20261109.js'
import {validateSnowplowPostingLocations,validateSnowplowApplicationForm} from './nativeContent20261109.js'

const reviewed = JSON.parse(fs.readFileSync(new URL('./reviewedNative.json', import.meta.url), 'utf8'))
const reviewedCurrent = JSON.parse(fs.readFileSync(new URL('./reviewedNative20261105.json', import.meta.url), 'utf8'))
const reviewedNovember6 = JSON.parse(fs.readFileSync(new URL('./reviewedNative20261106.json', import.meta.url), 'utf8'))
const reviewedNovember6Evening = JSON.parse(fs.readFileSync(new URL('./reviewedNative20261106Evening.json', import.meta.url), 'utf8'))
const reviewedNovember9 = JSON.parse(fs.readFileSync(new URL('./reviewedNative20261109.json', import.meta.url), 'utf8'))
const reviewedNovember9Evening = JSON.parse(fs.readFileSync(new URL('./reviewedNative20261109Evening.json', import.meta.url), 'utf8'))
const reviewedNovember10 = JSON.parse(fs.readFileSync(new URL('./reviewedNative20261110.json', import.meta.url), 'utf8'))
const reviewedNovember16 = JSON.parse(fs.readFileSync(new URL('./reviewedNative20261116.json', import.meta.url), 'utf8'))
const reviewedData = JSON.parse(fs.readFileSync(new URL('./reviewedData20261121.json', import.meta.url), 'utf8'))
const reviewedDecemberData = JSON.parse(fs.readFileSync(new URL('./reviewedData20261229.json', import.meta.url), 'utf8'))
const reviewedDataDeployments = [reviewedData, {...reviewedData,...reviewedDecemberData}]
const reviewedDeployments = [reviewed, reviewedCurrent, reviewedNovember6, reviewedNovember6Evening, reviewedNovember9, reviewedNovember9Evening, reviewedNovember10, reviewedNovember16]
// The current board still declares this public alias. November 10 original
// manual GETs proved the exact publisher redirect and the full font-only CSS
// already reviewed in the earlier deployment. Historical unresolved captures
// remain unchanged; each current supplement must acquire both originals again.
const currentTypography = {
  url: 'https://cloud.typography.com/7991694/6984012/css/fonts.css',
  finalUrl: 'https://fonts.hibob.com/870469/CD5654E174C36B3AC.css',
  contentType: 'text/css',
  sha256: '49d5c040ebcab1b54ee2e69e6264e52d54d57ad87c97341ab75d194177daadb6',
  requestHeaders: {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36',
    Accept: 'text/css,*/*;q=0.1', Referer: 'https://snowplow.careers.hibob.com/'},
}
const currentTypographyFor = (review, url) => ['ec96c9b440727c141df06efb91ae34ea34dc734314f2095d7fc40d1d5baaa137',
  'e139384bbfcd7de51b69ab829582a2da96b8ba1fb29821cf036d277f29c101aa'].includes(review.boardBodySha256)
  && url === currentTypography.url && review.unresolvedResources.some(resource => resource.url === url) ? currentTypography : null
const applicationMetadataHashes = new Set(reviewedDeployments.flatMap(review => Object.values(review.forms).map(form => form.metadataSha256)))
const applicationSupportingHashes = new Set(reviewedDeployments.flatMap(review => Object.values(review.forms).map(form => form.otherDataSha256)))
const openingMetadataSha256 = '855ad3bfbcbe8284059b22003ca974281dfbaedb3cb58534bd3f0d6ae6d92fc6'
const hash = text => createHash('sha256').update(text).digest('hex')
const stable = value => {
  assertSafeNumbers(value)
  return JSON.stringify(value, (_, v) => v && !Array.isArray(v) && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v)
}
const keysAre = (value, keys) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k))
const sections = ['description', 'responsibilities', 'requirements', 'benefits', 'payTransparencySalaryAdditionalInfo']
const compensation = ['payTransparencyMinSalary', 'payTransparencyMaxSalary', 'payTransparencySalaryCurrency', 'payTransparencySalaryPayPeriod']
const countries = new Map([['United Kingdom', 'GB'], ['United States', 'US'], ['India', 'IN']])
const requireProof = (ok, message) => { if (!ok) throw Object.assign(new Error('Snowplow native proof: ' + message),{failureKind:'parser_or_contract_error'}) }
const assertSafeNumbers = value => {
  const pending = [value]
  while (pending.length) {
    const item = pending.pop()
    if (typeof item === 'number') requireProof(Number.isFinite(item) && (!Number.isInteger(item) || Number.isSafeInteger(item)), 'unsafe native JSON numeric value')
    else if (item && typeof item === 'object') for (const child of Object.values(item)) pending.push(child)
  }
}
const decimalIdentity = literal => {
  const match = literal.match(/^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/)
  requireProof(match, 'unsafe native JSON numeric token')
  const digits = (match[2] + (match[3] || '')).replace(/^0+/, '')
  if (!digits) return '0'
  const coefficient = digits.replace(/0+$/, ''), exponent = Number(match[4] || 0)
  const power = exponent - (match[3]?.length || 0) + digits.length - coefficient.length
  requireProof(Number.isSafeInteger(exponent) && Number.isSafeInteger(power), 'unsafe native JSON numeric exponent')
  return match[1] + coefficient + 'e' + power
}
const parseNativeJSON = text => {
  const value = JSON.parse(text)
  assertSafeNumbers(value)
  // Inspect literal tokens as well as parsed values. JSON.parse can round an
  // unsafe fractional identity to a reviewed integer or underflow a nonzero
  // criterion to zero; JSON.stringify would then conceal the original change.
  const number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y
  for (let index = 0; index < text.length; index++) {
    if (text[index] === '"') {
      for (index++; index < text.length; index++) {
        if (text[index] === '\\') index++
        else if (text[index] === '"') break
      }
    } else if (text[index] === '-' || /\d/.test(text[index])) {
      number.lastIndex = index
      const literal = number.exec(text)?.[0]
      requireProof(literal && decimalIdentity(literal) === decimalIdentity(String(Number(literal))), 'unsafe native JSON numeric precision loss')
      index = number.lastIndex - 1
    }
  }
  return value
}
const defaultFetchPage = async (url, init) => {
  const response = await fetch(url, init), chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > 8 * 1024 * 1024) { await response.body.cancel().catch(() => {}); throw new Error('Snowplow response byte cap exceeded') }
    chunks.push(chunk)
  }
  // Response.text supplies native BOM/UTF-8 semantics; never Buffer.toString a response.
  return {status: response.status, url: response.url, contentType: response.headers.get('content-type'), body: await new Response(Buffer.concat(chunks)).text()}
}
const calendar = value => {
  if (value == null || value === '') return true
  if (typeof value !== 'string') return false
  const match = value.match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)(?:\.\d{1,9})?(Z|[+-]\d\d:\d\d)$/)
  if (!match) return false
  const [, y, m, d, h, min, sec, zone] = match, max = new Date(Date.UTC(+y, +m, 0)).getUTCDate()
  return +m >= 1 && +m <= 12 && +d >= 1 && +d <= max && +h < 24 && +min < 60 && +sec < 60
    && (zone === 'Z' || +zone.slice(1, 3) <= 23 && +zone.slice(4) <= 59) && Number.isFinite(Date.parse(value))
}
const visibleSection = value => {
  if (value == null || value === '') return null
  requireProof(typeof value === 'string', 'section scalar type changed')
  const document = readVisibleNativeDocument(value, {strict: true}), root = document.nodes(n => n.tag === 'root')[0]
  const fullText = node => typeof node==='string'?node:[node.raw||'',...node.children.map(fullText)].join(' ')
  const hiddenCriteria = node => typeof node!=='string'&&((node.inert&&/[\p{L}\p{N}]/u.test(fullText(node)))
    ||Boolean(node.raw?.trim())||node.children.some(hiddenCriteria))
  const visible = root ? extractActiveDescription(document.text(root)) : null
  requireProof(visible && !hiddenCriteria(root) && visible === extractActiveDescription(value), 'hidden or incomplete role criteria')
  return visible
}
const validateRow = (raw, review = reviewed, noteGap = () => {}, countryMap = countries) => {
  requireProof(keysAre(raw, Object.keys(review.observedRowFieldTypes)), 'native role fields changed')
  for (const [key, allowed] of Object.entries(review.observedRowFieldTypes)) {
    const type = raw[key] === null ? 'null' : Array.isArray(raw[key]) ? 'array' : typeof raw[key]
    requireProof((sections.includes(key) ? ['null','string'] : allowed).includes(type), 'native field type changed: ' + key)
  }
  requireProof(typeof raw.id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(raw.id)
    &&Number.isSafeInteger(raw.siteId)&&raw.siteId>0
    &&['title','department','site','country','language','employmentType','workspaceType'].every(key=>typeof raw[key]==='string'&&raw[key].trim()),'native role identity missing or malformed')
  if (review.version) validateSnowplowPostingLocations(raw.postingLocations)
  requireProof(keysAre(raw.sectionLabels, Object.keys(raw.sectionLabels)) && Object.keys(raw.sectionLabels).every(k => [...sections, 'payTransparencySalary'].includes(k) && typeof raw.sectionLabels[k] === 'string'), 'section label criteria changed')
  requireProof(countryMap.has(raw.country), 'unresolved typed native country')
  requireProof(!countryMap.has(raw.site) || countryMap.get(raw.site) === countryMap.get(raw.country), 'native site country conflict')
  requireProof(['publishedAt', 'validThrough', 'closingDate'].every(k => calendar(raw[k])), 'native calendar date invalid')
  const nativeSections = Object.fromEntries(sections.map(k => [k, visibleSection(raw[k])]))
  requireProof(nativeSections.description, 'full description missing')
  // Preserve valid changing criteria as observations. Full original record pins
  // still decide qualification; a well-formed edit cannot borrow an old proof.
  const reviewedCriteria = review.forms[raw.id]?.fullRawRoleCriteriaSha256 === hash(stable(raw))
  if (!reviewedCriteria) noteGap('unreviewed-complete-native-role-criteria:' + raw.id)
  const rawPostingLocations = review.version ? structuredClone(raw.postingLocations) : []
  requireProof(rawPostingLocations.every(location => countryMap.has(location.country)), 'unresolved typed native posting country')
  const countryCodes = [...new Set([countryMap.get(raw.country), ...rawPostingLocations.map(location => countryMap.get(location.country))])]
  return {jobId: raw.id, countryCode: countryMap.get(raw.country), rawCountry: raw.country, rawSite: raw.site, nativeSections,
    rawPostingLocations, countryCodes, countryDisagreement: countryCodes.length > 1, reviewedCriteria}
}
const validateForm = (payload, raw, row, review = reviewed, noteGap = () => {}) => {
  const pin = review.forms[raw.id], data = payload?.data, job = data?.jobAd
  requireProof(keysAre(payload, ['metadata', 'data']) && keysAre(data, ['jobAd', 'companyLists', 'agency', 'supportedFileTypes']), 'unreviewed role application schema')
  const metadataHash=hash(stable(payload.metadata)),supportingHash=hash(stable(Object.fromEntries(Object.entries(data).filter(([k]) => k !== 'jobAd'))))
  requireProof(applicationMetadataHashes.has(metadataHash), 'unreviewed nested application metadata')
  requireProof(applicationSupportingHashes.has(supportingHash), 'unreviewed application supporting criteria')
  if (review.version) requireProof(Array.isArray(job?.postingLocations)
    && stable(job.postingLocations) === stable(raw.postingLocations), 'unreviewed application posting location alternatives')
  requireProof(keysAre(job, ['applicationForm', 'jobDescription', 'type', 'title', 'site', 'languageCode', 'employmentType', 'workspaceType', ...(review.version ? ['postingLocations'] : [])]) && job.type === 'api'
    && job.title === raw.title && job.site === raw.site + ', ' + raw.country && job.languageCode === raw.language
    && job.employmentType === raw.employmentType && job.workspaceType === raw.workspaceType, 'native role/application identity conflict')
  validateSnowplowApplicationForm(job.applicationForm)
  let reviewedCriteria=Boolean(pin&&metadataHash===pin.metadataSha256&&supportingHash===pin.otherDataSha256
    &&hash(stable(job.applicationForm))===pin.applicationFormSha256)
  if(!reviewedCriteria)noteGap('unreviewed-application-mandatory-fields-questions:' + raw.id)
  const allowed = [...sections, ...compensation, 'sectionLabels'], prefix = '/jobAd/descriptionId./jobDescription/'
  requireProof(job.jobDescription && typeof job.jobDescription === 'object' && !Array.isArray(job.jobDescription)
    && Object.keys(job.jobDescription).every(k => allowed.some(a => k === prefix + a)), 'unknown nested role description criteria')
  for (const key of allowed) {
    const cell = job.jobDescription[prefix + key]
    requireProof(cell == null || keysAre(cell, ['value']), 'unknown nested criteria properties')
    const value=cell?.value??null,type=value===null?'null':Array.isArray(value)?'array':typeof value
    requireProof((sections.includes(key)?['null','string']:review.observedRowFieldTypes[key]||['object']).includes(type),'native detail field type changed: '+key)
    if(key==='sectionLabels'&&value!==null)requireProof(keysAre(value,Object.keys(value))&&Object.keys(value).every(k=>[...sections,'payTransparencySalary'].includes(k)&&typeof value[k]==='string'),'section label criteria changed')
    const matches=stable(value)===stable(raw[key]??null)
    if(sections.includes(key))visibleSection(value)
    if(!matches){reviewedCriteria=false;noteGap('raw-native-detail-criteria-mismatch:'+raw.id+':'+key)}
  }
  return {payload,reviewedCriteria}
}

// The corporate redesign now publishes its own current role inventory. Its
// visible cards must agree with the complete native feed, including countries;
// a reviewed program or a subset of known records cannot prove that agreement.
const reconcileCorporateRoles = (html, rows) => {
  const document = readVisibleNativeDocument(html, {strict: true})
  const lists = document.nodes(n => n.tag === 'ul' && n.attrs.id === 'rlist')
  requireProof(lists.length === 1, 'current corporate role inventory missing or ambiguous')
  const descendants = node => node.children.filter(child => typeof child !== 'string').flatMap(child => [child, ...descendants(child)])
  const cards = lists[0].children.filter(child => typeof child !== 'string')
  requireProof(cards.length === rows.length, 'corporate/native inventory identity mismatch')
  const native = new Map(rows.map(row => [row.id, row])), ids = new Set()
  return cards.map(card => {
    const nodes = descendants(card), anchors = nodes.filter(n => n.tag === 'a')
    const match = anchors.length === 1 && anchors[0].attrs.href?.match(/^https:\/\/snowplow\.careers\.hibob\.com\/jobs\/([a-f0-9-]+)$/)
    const raw = match && native.get(match[1])
    requireProof(card.tag === 'li' && raw && !ids.has(raw.id), 'corporate/native role identity mismatch')
    ids.add(raw.id)
    const field = name => {
      const cells = nodes.filter(n => document.hasClass(n, name))
      requireProof(cells.length === 1, 'corporate role field missing or ambiguous')
      return document.text(cells[0])
    }
    const location = raw.site === raw.country ? raw.country : raw.site + ', ' + raw.country
    requireProof(field('rt') === raw.title && field('rd') === raw.department && field('rl') === location + ' · ' + raw.workspaceType
      && card.attrs['data-d'] === raw.department && card.attrs['data-l'] === location && card.attrs['data-t'] === raw.title.toLowerCase(), 'corporate/native role criteria or country mismatch')
    return {jobId: raw.id, title: raw.title, department: raw.department, location, country: raw.country}
  })
}

// Derived from the retained 2026-10-30 original filterGroups envelope.
// Provenance and original hashes: legacy-feed-scope-proof.json in the repair report.
const legacyFeedScopeSha256 = 'a6d4b75f6d60faf5294c16ab8c8d62040435bc274fec06c8cb8dfd05b08607bb'
const canonicalFeed = (feed, review) => stable(review.version
  ? {...feed, jobAdDetails: [...feed.jobAdDetails].sort((a, b) => a.id.localeCompare(b.id))} : feed)
const validateFeedShape = (payload, review, countryMap = countries) => {
  requireProof(keysAre(payload,review.version?['filterGroups','jobAdDetails','jobOpeningMetadata']:['filterGroups','jobAdDetails'])
    &&Array.isArray(payload.jobAdDetails)&&payload.jobAdDetails.length<=2000,'unreviewed native feed envelope schema')
  const groups=['departments','sites','jobTypes','workspaceTypes',...(review.version?['cities','regions','countries']:[])]
  requireProof(keysAre(payload.filterGroups,groups),'unreviewed native filter/opening metadata or geographic scope')
  for(const name of groups){
    const group=payload.filterGroups[name],ids=new Set()
    requireProof(Array.isArray(group)&&group.length<=2000&&group.every(item=>keysAre(item,['serverId','value'])
      &&['string','number'].includes(typeof item.serverId)&&String(item.serverId).trim()&&typeof item.value==='string'&&item.value.trim()
      &&!ids.has(String(item.serverId))&&Boolean(ids.add(String(item.serverId)))),'unknown nested filter identity/criteria')
    if(name==='countries')requireProof(group.every(item=>countryMap.has(item.value)),'unresolved typed native filter country')
  }
 if(review.version)requireProof(hash(stable(payload.jobOpeningMetadata))===(review.openingMetadataSha256??openingMetadataSha256),'unreviewed native filter/opening metadata or geographic scope')
  requireProof(new Set(payload.jobAdDetails.map(row=>row?.id)).size===payload.jobAdDetails.length,'duplicate native role identity')
}
const inspectFeedContent = (payload, review, noteGap) => {
  validateFeedShape(payload,review)
  if(hash(stable(review.version?{filterGroups:payload.filterGroups,jobOpeningMetadata:payload.jobOpeningMetadata}:{filterGroups:payload.filterGroups}))
    !==(review.version?review.feedScopeSha256:legacyFeedScopeSha256))noteGap('unreviewed-native-filter-values')
  const rows=payload.jobAdDetails.map(raw=>validateRow(raw,review,noteGap))
  if((review.feedCanonicalSha256&&hash(canonicalFeed(payload,review))!==review.feedCanonicalSha256)
    ||stable(payload.jobAdDetails.map(raw=>raw.id).sort())!==stable(Object.keys(review.forms).sort()))noteGap('unreviewed-complete-native-feed-cohort')
  return rows
}

// The original engine always receives the original responses. Archived proof
// supplements only its obsolete-client guard. The current deployment separately
// validates its new metadata/location schema before supplementing exactly those
// reviewed gaps. Resource bodies, MIME and redirects stay independently bound.
const createReviewedSnowplowScraper = (defaults = {}, mode = {}) => ({async run(options = {}) {
  const settings = {...defaults, ...options}, load = settings.fetchPage || defaultFetchPage, receipts = []
  let review = reviewed, employerDeployments = []
  const gaps = []
  const noteGap = reason => { if (!gaps.includes(reason)) gaps.push(reason) }
  const inspectCorporate = (html, rows, phase) => {
    try { return reconcileCorporateRoles(html, rows) }
    catch (error) {
      // Employer bytes stay pinned. A well-formed changing native vacancy may
      // disagree with those stale corporate cards without changing ownership.
      requireProof(['corporate/native inventory identity mismatch','corporate/native role identity mismatch','corporate/native role criteria or country mismatch']
        .some(reason=>error.message==='Snowplow native proof: '+reason),
        'unreviewed corporate/native inventory disagreement: ' + error.message)
      noteGap(phase + '-corporate-scope-unresolved:' + error.message)
      return null
    }
  }
  const fetchPage = async (url, init) => {
    settings.signal?.throwIfAborted()
    const resource=review.resources.find(item=>item.url===url)||(!mode.diagnostic&&currentTypographyFor(review,url))
    let response = await load(url, init)
    settings.signal?.throwIfAborted()
    if(!mode.diagnostic&&resource?.finalUrl&&resource.finalUrl!==url&&[301,302,303,307,308].includes(response?.status)){
      requireProof(response.url===url&&response.redirected!==true,'original intermediate redirect identity changed')
      const location=response.headers?.location
      requireProof(typeof location==='string'&&location===location.trim()&&new URL(location,url).href===resource.finalUrl,'unreviewed publisher resource redirect')
      // The canonical target is the exact independently retained publisher
      // declaration. This second GET passes the same outer admission budget.
      response=await load(resource.finalUrl,init)
      settings.signal?.throwIfAborted()
    }
    receipts.push({url, response})
    if (!mode.diagnostic) {
      if (response?.status !== 200) throw Object.assign(failure('Snowplow public HTTP '+response?.status,'SNOWPLOW_HTTP_ERROR'),{status:response?.status??null,abortRetries:true,...([401,403,429,451].includes(response?.status)?{failureKind:'blocked_or_access_denied',softFailure:true,upstreamOutage:true}:{})})
      requireProof(response.url === (resource?.finalUrl||url) && typeof response.body === 'string' && Buffer.byteLength(response.body) <= MAX_BYTES && response.bodyComplete !== false,'original response identity/body availability changed')
      if(resource)requireProof(response.contentType===resource.contentType&&hash(response.body)===resource.sha256,'declared native renderer/style/program changed: '+url)
    }
    if (url === NATIVE_CONFIG.careers || url === NATIVE_CONFIG.board) {
      const corporateDOM = url === NATIVE_CONFIG.careers ? reviewSnowplowCorporateChrome(response.body) : null
      // Selection binds one complete independently reviewed deployment; never
      // mix an archived employer page with a current native renderer/cohort.
      if (url === NATIVE_CONFIG.careers && receipts.length === 1 && typeof response?.body === 'string') {
        employerDeployments = reviewedDeployments.filter(candidate => (corporateDOM?.reviewedBodySha256 || hash(response.body)) === candidate.corporateBodySha256)
        review = employerDeployments[0] || reviewed
      }
      // One employer page can survive multiple native deployments. Select only
      // an exact reviewed employer/board pair, then bind that pair at closing.
      if (url === NATIVE_CONFIG.board && receipts.length === 2 && typeof response?.body === 'string') {
        review = employerDeployments.find(candidate => hash(response.body) === candidate.boardBodySha256) || review
      }
      const expected = url === NATIVE_CONFIG.careers ? review.corporateBodySha256 : review.boardBodySha256
      const readable = response?.status === 200 && response.url === url && /^text\/html\b/i.test(response.contentType || '')
        && typeof response.body === 'string' && response.body.trim().length > 0
      const accepted = readable && (corporateDOM?.reviewedBodySha256 || hash(response.body)) === expected
      if (!accepted) {
        const reason = 'unreviewed complete raw employer/native DOM or activation'
        throw Object.assign(Error('Snowplow native proof: ' + reason), {code:'SNOWPLOW_NATIVE_UNREVIEWED',
          abortRetries:true,failureKind:'incomplete_listing',source:'snowplow',sourceListingComplete:false,sourceScopeComplete:false,
          ...(readable ? {softFailure:true,upstreamOutage:false} : {}),
          status:response?.status??null,requestUrl:url,finalUrl:response?.url??null,retainedNativeResponses:receipts,
          inventoryEvidence:normalizeInventoryEvidence({status:'coverage-gap',surface:url,firstParty:true,listingComplete:false,
            pagesFetched:receipts.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:new Date().toISOString(),reason})})
      }
      if (url === NATIVE_CONFIG.careers) {
        const document = readVisibleNativeDocument(response.body, {strict: true})
        requireProof(document.nodes(n => n.tag === 'a' && n.attrs.href === NATIVE_CONFIG.board && document.text(n)).length > 0, 'visible first-party handoff missing')
        if (corporateDOM) mode.onCorporateDOMEquivalent?.(corporateDOM)
        mode.onHome?.()
      }
    }
    if(!mode.diagnostic&&url===NATIVE_CONFIG.board+'api/career-site'){
      requireProof(/^application\/json\b/i.test(response.contentType||'')&&hash(stable(parseNativeJSON(response.body)))===review.siteCanonicalSha256,'native site configuration or scope changed')
    }
    if(!mode.diagnostic&&url===NATIVE_CONFIG.board+'api/job-ad'){
      const payload=parseNativeJSON(response.body)
      requireProof(Array.isArray(payload?.jobAdDetails),'invalid native feed rows')
      requireProof(/^application\/json\b/i.test(response.contentType||''),'native feed MIME changed')
      validateFeedShape(payload,review)
      // One exact employer/board deployment can publish separately reviewed
      // native cohorts. Select only on the first feed, with the already-bound
      // site and full geographic/filter metadata; closing reads cannot switch.
      if(review.version&&receipts.filter(item=>item.url===url).length===1){
        const boardBodySha256=hash(receipts.find(item=>item.url===NATIVE_CONFIG.board).response.body)
        const compatible=employerDeployments.filter(candidate=>candidate.boardBodySha256===boardBodySha256
          &&candidate.siteCanonicalSha256===review.siteCanonicalSha256&&stable(candidate.resources)===stable(review.resources))
        const matches=candidate=>payload.jobAdDetails.filter(raw=>candidate.forms[raw?.id]?.fullRawRoleCriteriaSha256===hash(stable(raw))).length
        review=compatible.sort((a,b)=>matches(b)-matches(a))[0]||review
      }
      const rows=inspectFeedContent(payload,review,noteGap)
      mode.onFeed?.({payload,rows})
      if(review.version)inspectCorporate(receipts.find(r=>r.url===NATIVE_CONFIG.careers).response.body,payload.jobAdDetails,'native-read')
    }
    return response
  }
  let jobs = await createHiBobNativeInventory(NATIVE_CONFIG, {...settings, fetchPage}).run()
  const originalEngineEvidence = readInventoryEvidence(jobs), detailProofs = [], countryProofs = []
  const audit = {originalEngineEvidence, nativeInventoryCount: null, canonicalCountryCounts: {}, countryProofs, detailProofs, gaps,
    rawOpeningFeed: null, rawClosingFeed: null, rawOpeningSite: null, rawClosingSite: null, receipts, sourceScopeComplete: false}
  if (review.rendererScopeComplete === false) noteGap('current-native-renderer-complete-scope-unverified')
  const retainedNative = url => receipts.filter(r => r.url === url).map(r => JSON.parse(r.response.body))
  const feedUrl = NATIVE_CONFIG.board + 'api/job-ad', siteUrl = NATIVE_CONFIG.board + 'api/career-site'
  audit.rawOpeningFeed = retainedNative(feedUrl)[0]
  audit.rawClosingFeed = retainedNative(feedUrl).at(-1)
  audit.rawOpeningSite = retainedNative(siteUrl)[0]
  audit.rawClosingSite = retainedNative(siteUrl).at(-1)
  const get = async (url, kind, resource = null) => {
    const response = await fetchPage(url, {method: 'GET', headers: {Accept: kind === 'json' ? 'application/json' : '*/*', ...(kind === 'json' ? {companyIdentifier: 'snowplow'} : {}), ...resource?.requestHeaders},
      signal: settings.signal ? AbortSignal.any([settings.signal, AbortSignal.timeout(25000)]) : AbortSignal.timeout(25000)})
    requireProof(response?.status === 200 && response.url === (resource?.finalUrl || url) && typeof response.body === 'string' && Buffer.byteLength(response.body) <= 8 * 1024 * 1024
      && (!resource || response.contentType === resource.contentType)
      && (kind === 'json' ? /^application\/json\b/i : kind === 'html' ? /^text\/html\b/i : /^(?:text|application)\/(?:javascript|css)\b/i).test(response.contentType || ''), 'public response status/identity/MIME/cap changed')
    return kind === 'json' ? parseNativeJSON(response.body) : response.body
  }
  const reconcileCorporate = (html, rows, phase) => { audit.corporateRoleProofs = inspectCorporate(html, rows, phase) }
  try {
    // Preserve the originals in receipts/audit, then validate every original
    // engine JSON response before any supplemental type, hash or pin claims.
    for (const receipt of receipts) if (receipt.url.startsWith(NATIVE_CONFIG.board + 'api/')) parseNativeJSON(receipt.response.body)
    const engineFeeds = retainedNative(feedUrl)
    for(const feed of engineFeeds)inspectFeedContent(feed,review,noteGap)
    const observedRows = new Map(engineFeeds.flatMap(feed => feed.jobAdDetails).map(raw => [raw.id,raw]))
    const rawRows = [...observedRows.values()]
    if (review.version) {
      reconcileCorporate(receipts.find(r => r.url === NATIVE_CONFIG.careers).response.body, rawRows, 'opening')
      const expected = [...review.supplementedBaseEngineGaps, ...rawRows.map(raw => 'unverified-native-role-fields:' + raw.id)]
      const dynamic = ['closing-native-inventory-changed','closing-native-application-changed']
      const allowed = new Set([...expected,...(review.preservedBaseEngineGaps||[]),...dynamic])
      const actual = originalEngineEvidence?.reason?.startsWith('hibob-native-incomplete:')
        ? originalEngineEvidence.reason.slice('hibob-native-incomplete:'.length).split(';') : null
      requireProof(actual&&expected.every(reason=>actual.includes(reason))&&actual.every(reason=>allowed.has(reason)), 'original engine has additional unresolved guards: ' + originalEngineEvidence?.reason)
      for(const reason of actual)if(dynamic.includes(reason)||(review.preservedBaseEngineGaps||[]).includes(reason))noteGap('base-engine-scope-unresolved:'+reason)
    } else {
      const actual=originalEngineEvidence?.reason?.slice('hibob-native-incomplete:'.length).split(';')
      requireProof(originalEngineEvidence?.reason?.startsWith('hibob-native-incomplete:')&&actual.includes('public-client-contract-changed')
        &&actual.every(reason=>['public-client-contract-changed','closing-native-inventory-changed','closing-native-application-changed','unreconciled-native-role-reference'].includes(reason)), 'original engine has additional unresolved guards: ' + originalEngineEvidence?.reason)
      for(const reason of actual)if(reason!=='public-client-contract-changed')noteGap('base-engine-scope-unresolved:'+reason)
    }
    for (const resource of review.resources) requireProof(hash(await get(resource.url, 'program', resource)) === resource.sha256, 'declared native renderer/style/program changed: ' + resource.url)
    const resolvedStylesheets = []
    for (const resource of review.unresolvedResources) {
      const supplement = !mode.diagnostic && currentTypographyFor(review,resource.url)
      if (supplement) {
        try {
          await get(supplement.url,'program',supplement)
          resolvedStylesheets.push(supplement)
          continue
        } catch (error) {
          // An unavailable formerly unresolved declaration stays an explicit
          // gap with its original response. Contract/redirect/body changes and
          // caller bounds still fail closed; they never borrow the old proof.
          if(error.code!=='SNOWPLOW_HTTP_ERROR'||![401,403,404,429,451].includes(error.status))throw error
        }
      }
      noteGap('unreviewed-declared-stylesheet:' + resource.url)
    }
    requireProof(hash(stable(audit.rawOpeningSite)) === review.siteCanonicalSha256, 'native employer configuration/side channels changed')
    for (const group of Object.values(audit.rawOpeningFeed.filterGroups)) requireProof(Array.isArray(group)
      && group.every(item => keysAre(item, ['serverId', 'value']) && ['string', 'number'].includes(typeof item.serverId)
        && typeof item.value === 'string'), 'unknown nested filter identity/criteria')
    const rows = rawRows.map(raw => validateRow(raw, review, noteGap))
    audit.nativeInventoryCount = rawRows.length
    audit.openingNativeInventoryCount = audit.rawOpeningFeed.jobAdDetails.length
    audit.closingNativeInventoryCount = audit.rawClosingFeed.jobAdDetails.length
    const proofFor = raw => {
      let proof=detailProofs.find(item=>item.jobId===raw.id)
      if(!proof){proof={jobId:raw.id,url:NATIVE_CONFIG.board+'api/job-ad/'+raw.id+'/application-form',rawOpening:null,rawClosing:null,rawOpeningRole:null,rawClosingRole:null,criteriaReviewed:false};detailProofs.push(proof)}
      return proof
    }
    const readForm = async(raw,phase)=>{
      try{return validateForm(await get(NATIVE_CONFIG.board+'api/job-ad/'+raw.id+'/application-form','json'),raw,validateRow(raw,review,noteGap),review,noteGap)}
      catch(error){
        if(error.code==='SNOWPLOW_HTTP_ERROR'&&error.status===404){noteGap('native-application-unavailable:'+raw.id+':'+phase);return null}
        throw error
      }
    }
    for (const row of rows) {
      countryProofs.push(row)
      audit.canonicalCountryCounts[row.countryCode] = (audit.canonicalCountryCounts[row.countryCode] || 0) + 1
      // Retain both original geographies. A reviewed conflict is an observation
      // with an explicit gap, never permission to choose one country or clean up.
      if (row.countryDisagreement) noteGap('native-posting-country-disagreement:' + row.jobId)
    }
    const latestOpeningRows = engineFeeds.at(-1).jobAdDetails
    for(const raw of rawRows)proofFor(raw)
    for (const raw of latestOpeningRows) {
      const proof=proofFor(raw),checked=await readForm(raw,'opening')
      proof.rawOpeningRole=raw
      proof.rawOpening=checked?.payload??null
      proof.openingReviewed=Boolean(validateRow(raw,review,noteGap).reviewedCriteria&&checked?.reviewedCriteria)
    }
    await get(NATIVE_CONFIG.careers, 'html')
    await get(NATIVE_CONFIG.board, 'html')
    audit.rawClosingSite = await get(siteUrl, 'json')
    audit.rawClosingFeed = await get(feedUrl, 'json')
    inspectFeedContent(audit.rawClosingFeed,review,noteGap)
    requireProof(stable(audit.rawOpeningSite) === stable(audit.rawClosingSite), 'full raw closing employer configuration changed')
    if(canonicalFeed(audit.rawOpeningFeed,review)!==canonicalFeed(audit.rawClosingFeed,review))noteGap('full raw closing cohort/criteria changed')
    audit.closingNativeInventoryCount=audit.rawClosingFeed.jobAdDetails.length
    audit.rawObservedFeeds=retainedNative(feedUrl)
    if (review.version) reconcileCorporate(receipts.filter(r => r.url === NATIVE_CONFIG.careers).at(-1).response.body, audit.rawClosingFeed.jobAdDetails, 'closing')
    for(const raw of audit.rawClosingFeed.jobAdDetails){
      if(!observedRows.has(raw.id)){
        observedRows.set(raw.id,raw)
        const row=validateRow(raw,review,noteGap)
        countryProofs.push(row)
        audit.canonicalCountryCounts[row.countryCode]=(audit.canonicalCountryCounts[row.countryCode]||0)+1
        if(row.countryDisagreement)noteGap('native-posting-country-disagreement:'+row.jobId)
      }
      const proof=proofFor(raw),checked=await readForm(raw,'closing')
      proof.rawClosingRole=raw
      proof.rawClosing=checked?.payload??null
      proof.closingReviewed=Boolean(validateRow(raw,review,noteGap).reviewedCriteria&&checked?.reviewedCriteria)
    }
    audit.nativeInventoryCount=observedRows.size
    for(const proof of detailProofs){
      if(!proof.rawOpeningRole||!proof.rawClosingRole)noteGap('native-role-not-present-in-both-passes:'+proof.jobId)
      if(proof.rawOpening&&proof.rawClosing&&stable(proof.rawOpening)!==stable(proof.rawClosing))noteGap('full raw closing application criteria changed:'+proof.jobId)
      proof.criteriaReviewed=Boolean(proof.openingReviewed&&proof.closingReviewed&&proof.rawOpening&&proof.rawClosing
        &&stable(proof.rawOpeningRole)===stable(proof.rawClosingRole)&&stable(proof.rawOpening)===stable(proof.rawClosing))
    }
    audit.reviewedNativeRecordCount=detailProofs.filter(proof=>proof.criteriaReviewed).length
    audit.unreviewedNativeRecordCount=audit.nativeInventoryCount-audit.reviewedNativeRecordCount
    const qualified=new Set(detailProofs.filter(proof=>proof.criteriaReviewed&&!validateRow(proof.rawClosingRole,review).countryDisagreement).map(proof=>proof.jobId))
    jobs=jobs.filter(job=>qualified.has(job.jobId))
    // Re-read the actual complete activated/reachable cohort, including the
    // unversioned typography alias. Version-looking URLs are not freshness proof.
    for (const resource of review.resources) requireProof(hash(await get(resource.url, 'program', resource)) === resource.sha256, 'closing declared native renderer/style/program changed: ' + resource.url)
    for (const resource of resolvedStylesheets) requireProof(hash(await get(resource.url, 'program', resource)) === resource.sha256, 'closing declared native renderer/style/program changed: ' + resource.url)
    // Positive India jobs need the strongest engine's current application proof
    // plus a separately reviewed criteria projection before supplementing scope.
    if (countryProofs.some(row => row.countryCodes.includes('IN'))) noteGap('India-application-criteria-projection-unreviewed')
  } catch (error) {
    settings.signal?.throwIfAborted()
    if(!mode.diagnostic)throw error
    gaps.push(error.message)
  }
  settings.signal?.throwIfAborted()
  const complete = gaps.length === 0 && audit.rawClosingFeed !== null
  audit.sourceScopeComplete = complete
  for (const job of jobs) if (!complete) Object.assign(job, {sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    sourceDetailComplete: false, sourceDetailFailureKind: 'snowplow-current-native-proof-incomplete'})
  await settings.onAudit?.(audit)
  settings.signal?.throwIfAborted()
  const result = attachInventoryEvidence(jobs, {...originalEngineEvidence, listingComplete: complete, status: complete ? audit.nativeInventoryCount ? 'complete-inventory' : 'verified-empty' : 'discovery-only',
    reportedTotal: complete ? audit.nativeInventoryCount : null, indiaFacetCount: complete ? jobs.length : null, pagesFetched: receipts.length,
    reason: complete ? 'snowplow-current-declared-client-and-full-native-cohort-reconciled' : 'snowplow-current-native-partial:' + gaps.join(';')})
  return audit.nativeInventoryCount == null ? result : attachSourceObservationEvidence(result, {source:'snowplow',recordKind:'vacancy-rows',
    observedRecordCount:audit.nativeInventoryCount,observedVacancyCount:audit.nativeInventoryCount,sourceScopeComplete:false})
}})


const errorValue=(error,key)=>{for(let item=error,depth=0;item&&typeof item==='object'&&depth<5;item=Object.getPrototypeOf(item),depth++){const field=Object.getOwnPropertyDescriptor(item,key);if(field)return field.value}}
const safeFailure=error=>({name:errorValue(error,'name')??null,code:errorValue(error,'code')??null,message:typeof errorValue(error,'message')==='string'?errorValue(error,'message').slice(0,500):typeof error==='string'?error.slice(0,500):null})
const inventory=(receipts,firstParty=false,reason='Snowplow native incomplete')=>normalizeInventoryEvidence({status:'coverage-gap',surface:NATIVE_CONFIG.careers,firstParty,listingComplete:false,pagesFetched:receipts.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason})

// This exact public DATA deployment is independent of the unqualified renderer
// and application-form programmes. It never activates the archived diagnostic,
// adds countries to legacy profiles, or turns finite foreign observations into
// India/company zero. All original records survive in the audit; none become
// publishable jobs without the separately held application/criteria projection.
const currentDataCorporateProfile = body => {
 if(typeof body!=='string')return null
 const bodySHA256=hash(body)
 for(const dataReview of reviewedDataDeployments){
  const corporateProfile=[dataReview.requests[0],...(dataReview.additionalCorporateProfiles??[])].find(profile=>profile.bodySHA256===bodySHA256)
  if(corporateProfile)return {corporateProfile,dataReview}
 }
 return null
}

const readCurrentSnowplowData = async(settings, firstCorporate, mode, {corporateProfile,dataReview}) => {
 const resources=dataReview.requests,ids=['corporate','entry','main','runtime','routes','site','feed']
 requireProof(resources.length===ids.length&&resources.every((row,index)=>row.id===ids[index]),'current native DATA profile structure changed')
 const closingIds=dataReview.closingRequestIds??ids
 const closingResources=resources.filter(row=>closingIds.includes(row.id))
 requireProof(stable(closingResources.map(row=>row.id))===stable(closingIds)
  &&(closingIds.length===ids.length||stable(closingIds)===stable(['corporate','entry','site','feed'])),'current native DATA closing profile structure changed')
 const requiredReads=resources.length+closingResources.length
 const displayedReads=requiredReads===14?'fourteen':requiredReads
 const audit={source:'snowplow',status:'partial',nativeDataOnly:true,nativeInventoryCount:null,
  currentCorporateProfileSHA256:corporateProfile.bodySHA256,
  rawOpeningSite:null,rawClosingSite:null,rawOpeningFeed:null,rawClosingFeed:null,
  nativeDataObservations:[],countryProofs:[],canonicalCountryCounts:{},corporateRoleProofs:[],
  reviewedNativeDataRecordCount:0,reviewedNativeRecordCount:0,unreviewedNativeRecordCount:null,
  applicationCriteriaReviewed:false,nativeDataClosingReconciled:false,sourceScopeComplete:false,cleanupAllowed:false,
  gaps:['current-native-renderer-complete-scope-unverified','current-native-application-criteria-unreviewed','company-and-India-inventory-scope-unresolved']}
 await settings.onAudit?.(audit)
 const noteGap=reason=>{if(!audit.gaps.includes(reason))audit.gaps.push(reason)}
 const currentCountries=new Map([...countries,['Australia','AU'],['Colombia','CO'],['Greece','GR']])
 const openingBodies=new Map()
 const read=async(resource,phase)=>{
  const json=resource.id==='site'||resource.id==='feed'
  const expected=resource.id==='corporate'?corporateProfile:resource
  const response=phase==='opening'&&resource.id==='corporate'?firstCorporate:await settings.fetchPage(resource.requestUrl,
   {method:'GET',headers:{Accept:json?'application/json':'*/*',...(json?{companyIdentifier:'snowplow'}:{})},signal:settings.signal})
  const accessChallenge=['cf-mitigated','x-amzn-waf-action'].some(key=>response?.headers?.[key]?.toLowerCase()==='challenge')
  if(accessChallenge||[401,402,403,406,407,429,451].includes(response?.status))throw Object.assign(Error('Snowplow current native DATA access held: '+resource.id),{
   status:response?.status,accessChallenge,failureKind:'blocked_or_access_denied',softFailure:true,upstreamOutage:true,
  })
  requireProof(response?.status===200&&response.url===resource.requestUrl&&response.bodyComplete===true
   &&response.contentType===expected.contentType&&typeof response.body==='string'
   &&Buffer.byteLength(response.body)===expected.bodyBytes&&hash(response.body)===expected.bodySHA256,
  'current native DATA '+phase+' original response requires review: '+resource.id)
  if(resource.id==='entry')requireProof(response.headers?.['content-security-policy']===dataReview.entryCSP,
   'current native DATA entry security policy requires review')
  if(phase==='opening')openingBodies.set(resource.id,response.body)
  else requireProof(response.body===openingBodies.get(resource.id),'current native DATA closing channel changed: '+resource.id)
  return json?parseNativeJSON(response.body):response.body
 }
 const first=await read(resources[0],'opening')
 mode.onHome?.()
 if(settings.maxPages!==null&&settings.maxPages<requiredReads)throw failure(`Current Snowplow DATA needs ${displayedReads} observations`,'SNOWPLOW_PAGE_BUDGET')
 if(settings.maxRequests<requiredReads)throw failure(`Current Snowplow DATA needs ${displayedReads} observations`,'SNOWPLOW_REQUEST_BUDGET')
 const visible=readVisibleNativeDocument(first,{strict:true})
 requireProof(visible.nodes(node=>node.tag==='a'&&node.attrs.href===resources[1].requestUrl).length===1,
  'current native DATA published role entry missing or ambiguous')
 const corporateBindings=(html,rawRows)=>{
  const document=readVisibleNativeDocument(html,{strict:true}),lists=document.nodes(node=>node.tag==='ul'&&node.attrs.id==='rlist')
  requireProof(lists.length===1,'current native DATA corporate list missing or ambiguous')
  const cards=lists[0].children.filter(node=>typeof node!=='string'),native=new Map(rawRows.map(raw=>[raw.id,raw])),seen=new Set()
  requireProof(cards.length===native.size,'current native DATA corporate membership changed')
  const descendants=node=>node.children.filter(child=>typeof child!=='string').flatMap(child=>[child,...descendants(child)])
  return cards.map(card=>{
   const nodes=descendants(card),links=nodes.filter(node=>node.tag==='a')
   const match=links.length===1&&links[0].attrs.href?.match(/^https:\/\/snowplow\.careers\.hibob\.com\/jobs\/([a-f0-9-]{36})$/)
   const raw=match&&native.get(match[1])
   requireProof(card.tag==='li'&&raw&&!seen.has(raw.id),'current native DATA corporate/native identity changed')
   seen.add(raw.id)
   const field=name=>{const cells=nodes.filter(node=>document.hasClass(node,name));requireProof(cells.length===1,'current native DATA corporate field missing');return document.text(cells[0])}
   const nativeLocation=raw.site===raw.country?raw.country:raw.site+', '+raw.country,corporateLocation=card.attrs['data-l']
   if(corporateLocation!==nativeLocation){
    const known=dataReview.countryConflicts.find(item=>item.jobId===raw.id)
    requireProof(known&&known.rawCountry===raw.country&&known.rawSite===raw.site&&known.corporateLocation===corporateLocation
     &&raw.postingLocations.some(location=>location.country===known.postingCountry),'current native DATA corporate/native geography changed')
    noteGap('corporate-native-country-disagreement:'+raw.id)
   }
   requireProof(field('rt')===raw.title&&field('rd')===raw.department&&field('rl')===corporateLocation+' · '+raw.workspaceType
    &&card.attrs['data-d']===raw.department&&card.attrs['data-t']===raw.title.toLowerCase(),
   'current native DATA corporate/native role criteria changed')
   return{jobId:raw.id,title:raw.title,department:raw.department,corporateLocation,rawNativeLocation:nativeLocation}
  })
 }
 for(const phase of ['opening','closing']){
  let corporate=first
  for(const resource of phase==='opening'?resources:closingResources){
   if(phase==='opening'&&resource.id==='corporate')continue
   const value=await read(resource,phase)
   if(resource.id==='corporate')corporate=value
   if(resource.id==='site'){
    requireProof(keysAre(value,['color','typography','sections','companyName','isPublished','isBobCareerSite','language'])
     &&value.companyName==='Snowplow'&&value.isPublished===true&&value.isBobCareerSite===true&&value.language==='en-GB',
    'current native DATA employer publication or identity changed')
    audit[phase==='opening'?'rawOpeningSite':'rawClosingSite']=value
   }
   if(resource.id==='feed'){
    validateFeedShape(value,dataReview,currentCountries)
    const rows=value.jobAdDetails.map(raw=>{
     requireProof(raw.hideLocationInformation===null,'current native DATA native location visibility changed')
     const proof=validateRow(raw,dataReview,noteGap,currentCountries)
     requireProof(proof.reviewedCriteria,'current native DATA complete original criteria changed')
     return proof
    })
    audit[phase==='opening'?'rawOpeningFeed':'rawClosingFeed']=value
    audit.corporateRoleProofs=corporateBindings(corporate,value.jobAdDetails)
    if(phase==='opening'){
     audit.nativeInventoryCount=value.jobAdDetails.length
     audit.unreviewedNativeRecordCount=value.jobAdDetails.length
     audit.countryProofs=rows
     audit.nativeDataObservations=value.jobAdDetails.map((raw,index)=>({...rows[index],rawNativeRecord:raw,
      publishedAt:raw.publishedAt,validThrough:raw.validThrough,closingDate:raw.closingDate,
      dataCriteriaReviewed:true,applicationCriteriaReviewed:false,sourceDetailComplete:false,nativeDataClosingReconciled:false}))
     for(const row of rows){audit.canonicalCountryCounts[row.countryCode]=(audit.canonicalCountryCounts[row.countryCode]||0)+1
      if(row.countryDisagreement)noteGap('native-posting-country-disagreement:'+row.jobId)}
     mode.onFeed?.({payload:value,rows})
    }else requireProof(stable(value)===stable(audit.rawOpeningFeed),'current native DATA complete closing cohort changed')
   }
  }
 }
 settings.signal?.throwIfAborted()
 audit.nativeDataClosingReconciled=true
 audit.reviewedNativeDataRecordCount=audit.nativeInventoryCount
 for(const observation of audit.nativeDataObservations)observation.nativeDataClosingReconciled=true
 const jobs=attachSourceObservationEvidence(attachInventoryEvidence([],{
  ...inventory([],true,'snowplow-current-native-DATA-partial;application-renderer-company-and-India-scope-unresolved'),lifecycleCleanupAllowed:false,
 }),
  {source:'snowplow',recordKind:'vacancy-rows',observedRecordCount:audit.nativeInventoryCount,observedVacancyCount:audit.nativeInventoryCount,sourceScopeComplete:false})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{source:'snowplow',nativeDataOnly:true,nativeInventoryCount:audit.nativeInventoryCount,
   currentCorporateProfileSHA256:corporateProfile.bodySHA256,
  nativeDataClosingReconciled:true,nativeDataObservations:audit.nativeDataObservations,
  applicationCriteriaReviewed:false,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,
  companyGlobalTotal:null,companyIndiaTotal:null,gaps:[...audit.gaps]},enumerable:false})
 return jobs
}

export const createCurrentSnowplowScraper=(defaults={})=>({async run(options={}){
 const settings=settingsFor(defaults,options),control=runtime(settings),receipts=[],attempts=[]
 let audit,result,firstError,failureObserved=false,feedFacts=null,homeQualified=false
 const corporateDOMEquivalences=[]
 const fetchPage=async(url,init)=>{
  control.admit();attempts.push({url,method:'GET',redirect:'manual',credentials:'omit'})
  // One record per admitted GET. Native streaming updates this occurrence;
  // a caller reusing its response object cannot overwrite an earlier response.
  let receipt
  const retain=response=>{
   if(!response||typeof response!=='object')return
   if(!receipt){receipt={url,response:null};receipts.push(receipt)}
   const bytes=typeof response.body==='string'?Buffer.byteLength(response.body):null,oversized=bytes!==null&&bytes>MAX_BYTES
   receipt.response={...response,headers:response.headers?{...response.headers}:response.headers,body:oversized?null:response.body,bodyComplete:oversized?false:response.bodyComplete??typeof response.body==='string',receivedBodyBytes:Math.max(bytes??0,response.receivedBodyBytes??0),bodyBytes:oversized?null:response.bodyBytes??bytes,rawBodyBase64:oversized?null:response.rawBodyBase64??null,...(oversized?{bodyUnavailableReason:'Returned entity exceeded8MiB bound'}:{})}
   return receipt.response
  }
  const load=settings.fetchPage??nativeTransport({timeoutMs:settings.readTimeoutMs,onReceipt:retain})
  return control.read(async signal=>{const value=await load(url,{...init,method:'GET',redirect:'manual',credentials:'omit',signal});const snapshot=retain(value);if(typeof value?.body==='string'&&Buffer.byteLength(value.body)>MAX_BYTES)throw failure('Snowplow response exceeds8MiB','SNOWPLOW_BODY_LIMIT');return snapshot??value})
 }
 try{
  if(settings.maxJobs===0||settings.maxPages===0){audit={source:'snowplow',status:'skipped',nativeInventoryCount:null,receipts,attempts,gaps:[],sourceScopeComplete:false};result=attachInventoryEvidence([],inventory(receipts,false,'caller-zero-cap-no-source-observation'))}
  else{
   const firstCorporate=await fetchPage(NATIVE_CONFIG.careers,{method:'GET',headers:{Accept:'text/html'},signal:control.signal})
   const mode={onFeed:value=>{feedFacts=value},onHome:()=>{homeQualified=true},onCorporateDOMEquivalent:proof=>{corporateDOMEquivalences.push(proof)}}
   const common={...settings,signal:control.signal,onAudit:value=>{audit=value},now:()=>{control.check();const value=(settings.now??(()=>new Date().toISOString()))();control.check();return value}}
   const dataProfile=currentDataCorporateProfile(firstCorporate?.body)
   if(dataProfile)
    result=await readCurrentSnowplowData({...common,fetchPage},firstCorporate,mode,dataProfile)
   else{
    let replayed=false
    const legacyFetch=async(url,init)=>{if(!replayed&&url===NATIVE_CONFIG.careers){replayed=true;return firstCorporate}return fetchPage(url,init)}
    result=await createReviewedSnowplowScraper({...common,fetchPage:legacyFetch},mode).run()
   }
  }
 }catch(error){firstError=error;failureObserved=true}
 try{
  settings.signal?.throwIfAborted()
  audit??={source:'snowplow',status:'partial',nativeInventoryCount:feedFacts?.rows.length??null,rawOpeningFeed:feedFacts?.payload??null,countryProofs:feedFacts?.rows??[],gaps:failureObserved?[safeFailure(firstError)]:[],receipts,attempts,sourceScopeComplete:false}
  Object.assign(audit,{attempts,retainedNativeResponses:receipts,cleanupAllowed:false,sourceScopeComplete:false,requestCount:control.requests,corporateDOMEquivalences})
  if(settings.onAudit)try{await bounded(()=>settings.onAudit(structuredClone(audit)),{signal:control.signal,timeoutMs:settings.auditTimeoutMs,code:'SNOWPLOW_AUDIT_TIMEOUT'});control.check()}catch(error){settings.signal?.throwIfAborted();if(failureObserved)audit.auditSinkFailure=safeFailure(error);else{firstError=error;failureObserved=true}}
  if(failureObserved){
   const originalCode=errorValue(firstError,'code'),code=typeof originalCode==='string'&&originalCode.startsWith('SNOWPLOW_')&&originalCode!=='SNOWPLOW_NATIVE_UNREVIEWED'?originalCode:'SNOWPLOW_NATIVE_INCOMPLETE'
   const error=Object.assign(Error(safeFailure(firstError).message??'Snowplow native collection incomplete'),{name:'SnowplowNativeIncompleteError',code,cause:firstError,source:'snowplow',abortRetries:true,sourceScopeComplete:false,sourceListingComplete:false,retainedNativeResponses:receipts,nativeEvidence:audit,inventoryEvidence:inventory(receipts,homeQualified,'first-primary-failure;company-scope-unresolved')})
   for(const key of ['status','accessChallenge','failureKind','softFailure','upstreamOutage']){const value=errorValue(firstError,key);if(value!==undefined)error[key]=value}
   const returnedStatus=receipts.at(-1)?.response.status
   if(error.status===undefined&&Number.isInteger(returnedStatus)&&returnedStatus!==200)error.status=returnedStatus
   if([401,403,429,451].includes(error.status))Object.assign(error,{failureKind:'blocked_or_access_denied',softFailure:true,upstreamOutage:true})
   throw error
  }
  return attachInventoryEvidence(result,{...readInventoryEvidence(result),pagesFetched:receipts.length})
 }finally{control.close()}
}})

// Data-only inspection of already-retained originals. No transport/callback
// input and no registered option can activate this diagnostic continuation.
export async function diagnoseArchivedSnowplow(packets){
 if(types.isProxy(packets)||!Array.isArray(packets)||packets.length>2048)throw Error('Bounded retained packet array required')
 let total=0
 const copies=[]
 for(let index=0;index<packets.length;index++){
  const entry=Object.getOwnPropertyDescriptor(packets,String(index))
  if(!entry||!Object.hasOwn(entry,'value'))throw Error('Data-only diagnostic rejects accessor input')
  const packet=entry.value
  if(!packet||typeof packet!=='object'||types.isProxy(packet))throw Error('Invalid retained data-only packet')
  const descriptors=Object.getOwnPropertyDescriptors(packet)
  if(Object.values(descriptors).some(d=>!Object.hasOwn(d,'value')||typeof d.value==='function'))throw Error('Data-only diagnostic rejects accessor or callable input')
  const data=Object.fromEntries(['requestUrl','status','url','contentType','body'].map(key=>[key,descriptors[key]?.value]))
  if(typeof data.requestUrl!=='string'||typeof data.url!=='string'||typeof data.contentType!=='string'||!Number.isSafeInteger(data.status)||data.status<100||data.status>599||typeof data.body!=='string'||Buffer.byteLength(data.body)>MAX_BYTES)throw Error('Invalid retained data-only packet')
  total+=Buffer.byteLength(data.body);if(total>256*1024*1024)throw Error('Retained diagnostic byte bound')
  copies.push(data)
 }
 const grouped=new Map(),cursors=new Map(),calls=[],requests=[]
 for(const p of copies){const values=grouped.get(p.requestUrl)??[];values.push(p);grouped.set(p.requestUrl,values)}
 let audit
 const jobs=await createReviewedSnowplowScraper({fetchPage:async(url,init)=>{calls.push(url);requests.push({url,init:{method:init.method,headers:{...init.headers}}});const values=grouped.get(url);if(!values)throw Error('No retained original for '+url);const at=cursors.get(url)??0;cursors.set(url,at+1);return{...values[Math.min(at,values.length-1)]}},onAudit:value=>{audit=value}},{diagnostic:true}).run()
 const modelEvidence={...readInventoryEvidence(jobs),firstParty:false,verifiedAt:null,diagnosticOnly:true}
 const evidence=inventory(audit?.receipts??[],false,'archived-data-only-diagnostic;no-live-source-or-zero-proof')
 attachInventoryEvidence(jobs,evidence)
 for(const job of jobs)Object.assign(job,{sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,diagnosticOnly:true})
 if(audit)Object.assign(audit,{diagnosticOnly:true,sourceScopeComplete:false,cleanupAllowed:false})
 return{diagnosticOnly:true,publicRequests:0,calls,requests,audit,evidence,modelEvidence,modelJobs:jobs,observedNativeRows:audit?.nativeInventoryCount??null}
}
