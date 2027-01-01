import { parse } from 'acorn'
import { runApiPortalScraper } from '../../scraper-support/apiPortal/engine.js'
import { expandApiPortalProviderTemplate } from '../../scraper-support/providers/apiPortalTemplates.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { fetchJsonWithRetry } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const CAREERS_URL = 'https://blenheimchalcot.com/careers'
const API = 'https://boards-api.greenhouse.io/v1/boards/'
const BOARD = 'blenheimchalcot'
const INDIA_BOARD = 'blenheimchalcotindia'
const COMPANY = 'Blenheim Chalcot'
const companies = new Map([[BOARD, COMPANY], [INDIA_BOARD, 'Blenheim Chalcot India']])
const listingURL = board => API + board + '/jobs?content=true'
const detailURL = (board, id) => API + board + '/jobs/' + id + '?questions=false'
const check = (ok, message) => { if (!ok) throw new Error(`Blenheim Chalcot native: ${message}`) }
const text = value => typeof value === 'string' && value.trim().length > 0
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b)
const upstream = value => {
  check(value && typeof value === 'object' && !Array.isArray(value), 'malformed upstream payload')
  check(!(value.success === false || value.ok === false || value.failed === true || value.hasError === true || value.error
    || (Array.isArray(value.errors) ? value.errors.length : value.errors)
    || /^(error|failed|failure|unavailable)$/i.test(String(value.status || ''))
    || Number(value.status) >= 400 || Number(value.statusCode) >= 400), 'upstream error response')
}
const instant = (value, field) => {
  if (value == null || value === '') return null
  check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value), `${field} date precision must be a native instant`)
  const [year,month,day] = value.slice(0,10).split('-').map(Number)
  const date = new Date(Date.UTC(year, month-1, day))
  check(date.getUTCFullYear() === year && date.getUTCMonth() === month-1 && date.getUTCDate() === day && Number.isFinite(Date.parse(value)), `${field} date invalid`)
  return value
}
const business = row => {
  check(Array.isArray(row.metadata), 'business metadata missing')
  const matches = row.metadata.filter(m => m?.name === 'Business')
  check(matches.length === 1 && text(matches[0].value), 'business identity missing or conflicting')
  return matches[0].value
}
const regions = new Intl.DisplayNames(['en'], { type: 'region' })
const foreignNames = new Set(['United States of America','USA','U.S.A.','UK','UAE','London','Austin','Toronto'])
for (let a=65;a<=90;a++) for(let b=65;b<=90;b++) {
  const code=String.fromCharCode(a,b),name=regions.of(code)
  if (name && name!==code && code!=='IN' && !['ZZ','EU','UN','XA','XB','QO'].includes(code)) foreignNames.add(name)
}
const foreign = new RegExp(`(?:^|[^\\p{L}])(?:${[...foreignNames].map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')})(?=$|[^\\p{L}])`,'iu')
const india = /\bindia\b|\bmumbai\b|\bnavi mumbai\b|\bbengaluru\b|\bbangalore\b|\bhyderabad\b|\bpune\b|\bchennai\b|\bdelhi\b|\bnoida\b|\bgurugram\b|\bgurgaon\b/i
const normalizedDescription = value => value.replace(/&lt;/g,'<').replace(/&gt;/g,'>')
  .replace(/<[^>]*>/g,' ').replace(/&(?:amp;)?nbsp;/g,' ').replace(/\s+/g,' ').trim()

function publishedIndiaWorksite(row, board) {
  const office = row.offices.length === 1 && row.offices[0]
  if (board !== INDIA_BOARD || row.location.name !== 'Mumbai, India'
    || office?.id !== 84251 || office.name !== 'Accelerate People' || office.location !== 'London, England, United Kingdom'
    || [row, row.location, office].some(value => [value.country, value.country_code].some(field => field != null && !/^(IN|IND|India)$/i.test(field)))
    || !text(row.content)) return null
  const plain = normalizedDescription(row.content)
  const location = /\bLocation:\s*Mumbai, India \(Andheri East\)(?=\s|$)/i.exec(plain)
  return location && /\bWorking within our Engineering Centre of Excellence in Mumbai\b/i.test(plain) ? location[0] : null
}

function scope(row, board) {
  check(row.location && text(row.location.name) && Array.isArray(row.offices), 'country/location contract missing')
  const labels=[row.location.name,...row.offices.map(o=>{check(o && typeof o==='object' && !Array.isArray(o) && (o.location==null || typeof o.location==='string'), 'office country/location malformed');return o.location}).filter(text)]
  const hasIndia=labels.some(l=>india.test(l)), hasForeign=labels.some(l=>foreign.test(l))
  const countries=[row.country,row.country_code,row.location.country,row.location.country_code,...row.offices.flatMap(o=>[o.country,o.country_code])].filter(v=>v!=null)
  check(countries.every(text), 'country type invalid')
  const nativeIndia=countries.some(v=>/^(IN|IND|India)$/i.test(v))
  const nativeForeign=countries.some(v=>!/^(IN|IND|India)$/i.test(v))
  if ((hasIndia||nativeIndia) && (hasForeign||nativeForeign)) return publishedIndiaWorksite(row, board) ? 'india' : 'country-conflict'
  if (hasIndia||nativeIndia) return row.offices.some(o=>!text(o.location)) ? 'country-unknown' : 'india'
  return hasForeign||nativeForeign ? 'foreign' : 'country-unknown'
}
function identity(row, board) {
  check(!['active','published','is_published'].some(k=>row[k]===false)
    && !(row.visibility!=null && !/^(public|published)$/i.test(String(row.visibility)))
    && !(row.status!=null && !/^(open|active|published)$/i.test(String(row.status))), 'native public visibility/status conflict')
  check(row.company_name===companies.get(board), 'listing/detail native company identity conflict')
  check(Number.isSafeInteger(row.id) && row.id>0 && text(row.title), 'posting identity/title invalid')
  check(Number.isSafeInteger(row.internal_job_id) && row.internal_job_id>0 && text(row.requisition_id), 'internal/requisition identity missing')
  check(text(row.absolute_url), 'URL identity missing')
  const url=new URL(row.absolute_url)
  check(url.protocol==='https:' && ['boards.greenhouse.io','job-boards.greenhouse.io'].includes(url.hostname)
    && !url.username && !url.password && !url.search && !url.hash
    && url.pathname===`/${board}/jobs/${row.id}`, 'URL board/posting identity mismatch')
  business(row)
}
function description(value) {
  check(text(value), 'role description missing')
  const plain=normalizedDescription(value)
  check(plain.length>=200 && /the role|key responsibilities|about you|what (?:are we|we.?re) looking for/i.test(plain)
    && !/^(?:machine learning placeholder|description unavailable|job description pending)/i.test(plain)
    && !/(?:\.\.\.|…|read more|view full description)\s*$/i.test(plain), 'role content missing, boilerplate or truncated')
}
function listing(value, board) {
  upstream(value)
  check(Array.isArray(value.jobs) && value.jobs.length<=500, 'listing inventory missing or exceeds bounded board limit')
  check(Number.isSafeInteger(value.meta?.total) && value.meta.total>=0 && value.meta.total===value.jobs.length, 'listing total/count incomplete')
  check(!['next','next_page','has_more','hasMore','pagination'].some(k=>value[k]!=null || value.meta[k]!=null)
    && !value.links?.next, 'unsupported pagination continuation')
  const ids=new Map()
  for(const row of value.jobs) {
    check(row && typeof row==='object' && !Array.isArray(row), 'malformed listing row')
    identity(row,board)
    check(!ids.has(row.id) || equal(ids.get(row.id),row), 'duplicate posting identity conflict')
    ids.set(row.id,row)
    scope(row,board)
  }
  return value
}
function detail(value,row,board,company) {
  upstream(value); identity(value,board)
  check(value.company_name===company, 'company identity conflict')
  for(const field of ['id','title','absolute_url','internal_job_id','requisition_id','location','offices','metadata']) check(equal(value[field],row[field]), `${field} identity/business/country conflict`)
  check(scope(value,board)==='india', 'detail country conflict')
  description(value.content)
  check(value.content===row.content, 'listing/detail role content changed')
  for(const field of ['first_published','updated_at','created_at','application_deadline']) instant(value[field],field)
  return value
}
function portfolioAssignments(row) {
  const assignments=[]
  const add=(name,evidence)=>{if(!assignments.some(a=>a.name===name))assignments.push({name,evidence,legalEmployerQualified:false})}
  const label=business(row)
  if (label!==row.company_name) add(label, 'native metadata.Business')
  for(const [name,pattern] of [['Agilisys',/join our growing team at Agilisys/i],['Salary Finance',/As a Customer Service Associate at Salary Finance|One of our FinTech ventures, Salary Finance/i]]) {
    const match=row.content.match(pattern)
    if(match)add(name,match[0])
  }
  return assignments
}

async function readPublisher(get, fresh = false) {
  const html = await get(CAREERS_URL, 'text', fresh)
  check(text(html) && html.length <= 3000000, 'official corporate HTML missing')
  const page = readNativeDocument(html)
  check(page.nodes(node => node.attrs.id === 'job-listings').length === 1, 'active publisher listings container missing')
  const modules = page.nodes(node => node.tag === 'script'
    && /^https:\/\/blenheimchalcot\.com\/hubfs\/hub_generated\/module_assets\/[\w/-]+\/module_Job_Listings\.min\.js$/.test(node.attrs.src ?? ''))
  check(modules.length === 1, 'official module handoff missing or ambiguous')
  const moduleURL = modules[0].attrs.src
  const module = await get(moduleURL, 'text', fresh)
  check(text(module) && module.length <= 800000, 'official listings module missing')
  const urls = new Map()
  const fetches = new Set()
  function visit(node) {
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && typeof node.init?.value === 'string'
      && /^https:\/\/boards-api\.greenhouse\.io\/v1\/boards\/[a-z0-9]+\/jobs\?content=true$/.test(node.init.value)) {
      check(!urls.has(node.id.name), 'ambiguous publisher board binding')
      urls.set(node.id.name, node.init.value)
    }
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'fetch'
      && node.arguments.length === 1 && node.arguments[0].type === 'Identifier') fetches.add(node.arguments[0].name)
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) child.filter(value => value?.type).forEach(visit)
      else if (child?.type) visit(child)
    }
  }
  visit(parse(module, { ecmaVersion: 'latest' }))
  const endpoints = [...new Set([...fetches].map(name => urls.get(name)).filter(Boolean))].sort()
  check(endpoints.includes(listingURL(BOARD)), 'official module board handoff changed')
  const boards = [...companies.keys()].filter(board => endpoints.includes(listingURL(board)))
  const complete = boards.length === companies.size && boards.length === endpoints.length
  return { moduleURL, endpoints, boards, complete }
}

async function collectBoard(get, board, now) {
  const company = companies.get(board)
  const jobs = [], reasons = []
  const boardMeta=await get(`${API}${board}`);upstream(boardMeta);check(boardMeta.name===company,'board company identity conflict')
  let rawList
  const details=new Map()
  const provider=expandApiPortalProviderTemplate({source:'blenheimchalcot',companyName:company,companyCareerPage:CAREERS_URL,countryFilter:'India',atsPlatform:'greenhouse',template:'greenhouse',templateOptions:{boardToken:board},config:{
    pagination:{maxPages:1},mapping:{postingDate:'first_published'},recordFilter:{include:[{field:'_selected',pattern:'^true$'}]},
    detail:{enabled:true,required:true,concurrency:1,urlTemplate:detailURL(board, '{{jobId}}'),mapping:{jobDescription:'content'}}
  }})
  const boardJobs=await runApiPortalScraper({provider,fetchJson:async url=>{
    if(url===listingURL(board)) {
      rawList=listing(await get(url),board)
      return {...rawList,jobs:rawList.jobs.map(row=>{const country=scope(row,board);if(!['india','foreign'].includes(country))reasons.push(`${board}:${row.id}:${country}`);return {...row,_selected:country==='india'}})}
    }
    const id=Number(new URL(url).pathname.split('/').at(-1)),row=rawList.jobs.find(r=>r.id===id)
    check(row && url===detailURL(board,id),'unexpected role URL')
    const value=detail(await get(url),row,board,company);details.set(id,value);return value
  }})
  const evidence=readInventoryEvidence(boardJobs)
  if(!evidence?.listingComplete)reasons.push(`${board}:shared-inventory-incomplete`)
  const reportedTotal=rawList.meta.total
  const boardEvidence={board,company,reportedTotal,publicPostingIDs:rawList.jobs.map(r=>r.id),selectedPublicPostingIDs:[...details.keys()]}
  const seenPostingIDs=new Set()
  for(const job of boardJobs) {
    if(seenPostingIDs.has(job.jobId))continue
    seenPostingIDs.add(job.jobId)
    const value=details.get(job.jobId)
    const published=instant(value.first_published,'first_published'),closing=instant(value.application_deadline,'application_deadline')
    const verifiedWorksite=publishedIndiaWorksite(value,board)
    jobs.push({...job,postingDate:published??undefined,company:value.company_name,sourceDescription:value.content,jobDescription:value.content,scrapedAt:now,
      nativeBoard:board,nativeCompanyName:value.company_name,nativeBusiness:business(value),nativePortfolioAssignments:portfolioAssignments(value),nativeLegalEmployer:null,
      ...(verifiedWorksite?{nativeOfficeLocationDiscrepancy:true,nativePublishedWorksiteEvidence:verifiedWorksite}:{}),
      nativeInternalJobId:value.internal_job_id,nativeRequisitionId:value.requisition_id,nativeLocationOriginal:value.location,nativeOfficesOriginal:value.offices,nativeListingOriginal:rawList.jobs.find(r=>r.id===job.jobId),
      nativeFirstPublicationDate:published,nativePublicationDate:published,nativePublicationDateSource:published?'Greenhouse.first_published':null,nativePublicationDatePrecision:published?'instant':null,
      nativeCreatedAt:value.created_at??null,nativeUpdatedAt:value.updated_at??null,nativeClosingDate:closing,nativeClosingDatePrecision:closing?'instant':null,closingDate:closing,
      ...(published?{postedAt:published}:{}),publicationDateQualified:Boolean(published),nativeDateUnknown:!published,nativePostingStatus:'listed-public-Job-Board-API',
      sourceDetailComplete:true,sourceDetailStatus:'public-native-full-JD',sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
      applicationAccessValidated:false,applicationEligibilityQualified:false,applicationSubmitted:false,applicationAccess:'configured-native-URL-only',
    })
  }
  return { board, company, rawList, details, boardEvidence, reasons, jobs }
}

export async function runNative({
  fetchJson=(url,options)=>fetchJsonWithRetry(url,{...options,timeoutMs:20000,label:'blenheimchalcot'}),
  fetchText=async (url,options)=>{
    const timeout=AbortSignal.timeout(20000)
    const response=await fetch(url,{...options,redirect:'error',signal:options.signal?AbortSignal.any([options.signal,timeout]):timeout})
    check(response.ok&&response.url===url,`official handoff HTTP ${response.status}`);return response.text()
  }, now=new Date().toISOString(), signal,
}={}) {
  instant(now,'observation')
  const get=async (url,type='json',fresh=false)=>{
    signal?.throwIfAborted()
    const result=await (type==='text'?fetchText:fetchJson)(url,{method:'GET',signal,...(fresh?{cache:'no-store'}:{})})
    signal?.throwIfAborted()
    return result
  }
  const opening=await readPublisher(get)
  const results=await Promise.all(opening.boards.map(board=>collectBoard(get,board,now)))
  await Promise.all(results.map(async ({ board, company, rawList, details })=>{
    const closing=listing(await get(listingURL(board),'json',true),board)
    check(equal(rawList,closing), 'listing changed during closure')
    for(const [id,value] of details) {
      const current=detail(await get(detailURL(board,id),'json',true),rawList.jobs.find(row=>row.id===id),board,company)
      check(equal(value,current), 'role detail changed during closure')
    }
  }))
  check(equal(opening,await readPublisher(get,true)), 'official board handoff changed during closure')
  const jobs=results.flatMap(result=>result.jobs)
  const reasons=results.flatMap(result=>result.reasons)
  const boardEvidence=results.map(result=>result.boardEvidence)
  const postingBoards=new Map()
  for(const { board, publicPostingIDs } of boardEvidence) {
    for(const id of publicPostingIDs) {
      check(!postingBoards.has(id)||postingBoards.get(id)===board, 'public posting ID belongs to more than one board')
      postingBoards.set(id,board)
    }
  }
  const ids=boardEvidence.flatMap(board=>board.publicPostingIDs)
  if(!opening.complete) reasons.push('publisher-board-set-unresolved')
  if(new Set(ids).size!==ids.length) reasons.push('duplicate-publisher-posting-id')
  const listingComplete=reasons.length===0
  const reportedTotal=boardEvidence.reduce((total,board)=>total+board.reportedTotal,0)
  for(const job of jobs)Object.assign(job,{
    sourceListingComplete:listingComplete,sourceObservedNativeRecords:reportedTotal,sourceObservedNativeIndiaRecords:jobs.length,
    sourceCheckedNativeEnumerationComplete:listingComplete,sourceNativeBoardEvidence:boardEvidence,sourceNativeScopeConflicts:reasons,
  })
  return attachInventoryEvidence(jobs,{
    status:listingComplete?(reportedTotal?'complete-inventory':'verified-empty'):'coverage-gap',
    surface:CAREERS_URL,firstParty:true,listingComplete,lifecycleCleanupAllowed:false,pagesFetched:results.length*2,
    reportedTotal,indiaFacetCount:listingComplete?jobs.length:null,verifiedAt:listingComplete?now:null,
    reason:listingComplete?'Both declared Greenhouse boards and their published India worksite listings reconciled.':reasons.join(';'),
  })
}
