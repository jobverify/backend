import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {countryName} from '../../scraper-support/native-sources/jobPostingData.js'
import {activeHead,readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const PUBLISHER='https://www.simform.com/current-openings/'
const APP='https://www.simform.com/wp-content/plugins/kula-job-board/scripts/app.js'
const API_CLIENT=new URL('./jobboards.js',APP).href
const AJAX='https://www.simform.com/wp-admin/admin-ajax.php'
// These complete, first-party programs were reviewed together. The app displays
// response.data.description and uses the proxy's GET job-posts routes. It also
// contains application writes; this reader implements only the declared reads.
const APP_SHAS=new Set([
 '5c66bf8601fb023d0f59551db356957142b1beaa43ba7152d458f2e9bfa48f97',
 '8edc2365ec3f270cdb839b1c142f98567242f1b845349b0fd7e760c66318bab4',
])
const API_SHA='9ac1eabf21d0ccb380795f702473a447f545dddedb87c435315ab515173540ee'
const sha=value=>createHash('sha256').update(value).digest('hex')
const requireCurrent=(condition,message)=>{if(!condition)throw new Error('Simform current Kula: '+message)}
const norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const bounded=(value,fallback,ceiling)=>{
 const number=value??fallback
 requireCurrent(Number.isInteger(number)&&number>0&&number<=ceiling,'invalid request/detail/page bound')
 return number
}

function publisherContract(html){
 const doc=readNativeDocument(html),heads=activeHead(html).titles
 requireCurrent(heads.length===1&&/^Current openings$/i.test(heads[0]),'publisher identity is unqualified')
 requireCurrent(doc.nodes(n=>/^h[1-3]$/.test(n.tag)&&/Join the Simform family/i.test(doc.text(n))).length===1,'publisher employer heading is unqualified')
 requireCurrent(doc.nodes(n=>n.tag==='script'&&n.attrs.src===APP&&n.attrs.type==='module').length===1,'current native module declaration missing')
 requireCurrent(doc.nodes(n=>n.attrs.id==='jobsContainer').length===1,'publisher jobs mount missing')
 const configs=[]
 for(const node of doc.nodes(n=>n.tag==='script'&&!n.attrs.src&&(!n.attrs.type||['module','text/javascript','application/javascript'].includes(n.attrs.type)))){
  if(!node.raw?.includes('kulaAjax'))continue
  let program
  try{program=parse(node.raw,{ecmaVersion:'latest',sourceType:node.attrs.type==='module'?'module':'script'})}catch{continue}
  for(const statement of program.body){
   const expression=statement.type==='ExpressionStatement'?statement.expression:null,left=expression?.left
   if(expression?.type!=='AssignmentExpression'||expression.operator!=='='||left?.type!=='MemberExpression'||left.computed
    ||left.object?.name!=='window'||left.property?.name!=='kulaAjax')continue
   const object=expression.right
   requireCurrent(object.type==='ObjectExpression'&&object.properties.every(p=>p.type==='Property'&&!p.computed&&!p.method&&p.kind==='init'&&p.value.type==='Literal'&&typeof p.value.value==='string'),'nonliteral publisher configuration')
   const entries=object.properties.map(p=>[p.key.name||p.key.value,p.value.value])
   requireCurrent(new Set(entries.map(([key])=>key)).size===entries.length,'duplicate publisher configuration')
   configs.push(Object.fromEntries(entries))
  }
 }
 requireCurrent(configs.length===1&&configs[0].ajaxurl===AJAX&&/^[a-z0-9]{10}$/i.test(configs[0].nonce||''),'current native proxy declaration is unqualified')
 return configs[0]
}

function envelope(body){
 let data
 try{data=JSON.parse(body)}catch{throw new Error('Simform current Kula: native response is not JSON')}
 requireCurrent(data?.success===true&&data.data&&typeof data.data==='object'&&!Array.isArray(data.data),'native response is not a successful inventory read')
 return data.data
}

function listSignature(rows){
 return JSON.stringify(rows.map(row=>({id:row.id,title:row.title,job_id:row.job_id,job_board_url:row.job_board_url,posted_at:row.posted_at,offices:row.offices,employment_type:row.employment_type,workplace:row.workplace})))
}

function qualifyDetail(row,detail,now){
 requireCurrent(detail&&typeof detail==='object'&&detail.id===row.id&&detail.job_id===row.job_id
  &&norm(detail.title)===norm(row.title)&&detail.job_board_url===row.job_board_url,'detail identity does not match the listing')
 requireCurrent(detail.job_board_url===`https://careers.kula.ai/simform/${row.id}`,'detail employer delegation is unqualified')
 const offices=detail.offices
 requireCurrent(Array.isArray(offices)&&offices.length>0&&offices.every(o=>countryName(o?.country)),'country is unknown')
 requireCurrent(JSON.stringify(offices)===JSON.stringify(row.offices),'listing/detail country or location conflict')
 const india=offices.filter(office=>countryName(office.country)==='India')
 if(!india.length)return null
 const description=extractActiveDescription(detail.description)
 requireCurrent(description&&description.length>=200&&/responsibilit|requirements?|qualifications?|skills?|experience/i.test(description)&&!/lorem ipsum/i.test(description),'full required criteria are unqualified')
 const doc=readNativeDocument(detail.description)
 const locations=doc.nodes(n=>['p','li'].includes(n.tag)).map(n=>doc.text(n)).filter(text=>/^(?:job |work )?location\s*:/i.test(text))
 const foreign=/\b(?:Canada|United States|USA|United Kingdom|UK|Australia|Germany|France|Netherlands|Singapore|United Arab Emirates|UAE)\b/i
 requireCurrent(!locations.some(text=>foreign.test(text)&&! /\bIndia\b/i.test(text)),'country conflict between role location and default office')
 // A dated recruitment event needs separate current event evidence; its presence
 // in this list alone cannot establish that the application window is still open.
 requireCurrent(!/walk[- ]?in\s+drive/i.test(detail.title),'recruitment event lifecycle is unqualified')
 requireCurrent(typeof detail.posted_at==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(detail.posted_at)
  &&Number.isFinite(Date.parse(detail.posted_at))&&Date.parse(detail.posted_at)<=now.getTime(),'posted date is unqualified')
 requireCurrent(row.posted_at==null||Date.parse(detail.posted_at)===Date.parse(row.posted_at),'listing/detail posting date conflict')
 const postedDate=new Date(detail.posted_at).toISOString()
 const jobURL=`${PUBLISHER}?jobId=${row.id}`
 return {
  jobId:String(row.id),title:norm(detail.title),company:'Simform',companyName:'Simform',source:'simform',
  location:india.map(o=>norm(o.location)||[o.city,o.state,o.country].filter(Boolean).join(', ')).join(' | '),
  country:'India',countryCode:'IN',description,jobDescription:description,descriptionHtml:detail.description,sourceDescription:detail.description,
  postedDate,postingDate:postedDate,scrapedAt:now.toISOString(),jobUrl:jobURL,url:jobURL,sourceUrl:jobURL,applyUrl:jobURL,link:jobURL,
  employmentType:detail.employment_type,workplaceType:detail.workplace,department:detail.department?.name,
  sourceDetailUrl:jobURL,sourceListingUrl:PUBLISHER,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
  sourceEmployerVerified:true,sourceCountryVerified:true,sourceDescriptionComplete:true,sourceDetailComplete:true,
  nativeJobBoardUrl:detail.job_board_url,nativeJobId:String(detail.job_id),nativeOffices:offices,
 }
}

export async function runCurrentSimform({fetchImpl=globalThis.fetch,signal,now=new Date(),maxDetails,maxPages,maxRequests,sourceTimeoutMs}={}){
 requireCurrent(now instanceof Date&&Number.isFinite(now.getTime()),'invalid current time')
 const detailLimit=bounded(maxDetails,60,100),pageLimit=bounded(maxPages,8,15),requestLimit=bounded(maxRequests,100,150)
 const deadline=AbortSignal.timeout(bounded(sourceTimeoutMs,90000,180000)),combined=signal?AbortSignal.any([signal,deadline]):deadline
 const receipts=[],heldRecords=[];let requests=0,detailsRead=0
 combined.throwIfAborted()
 async function read(url,body){
  combined.throwIfAborted();requireCurrent(++requests<=requestLimit,'request bound reached')
  const response=await fetchImpl(url,{method:body?'POST':'GET',body,credentials:'omit',redirect:'error',
   headers:{Accept:body?'application/json':'text/html,application/javascript',...(body?{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8'}:{})},
   signal:AbortSignal.any([combined,AbortSignal.timeout(18000)])})
  requireCurrent(response.status===200,`native request HTTP ${response.status}`)
  requireCurrent(!response.url||response.url===url,'native request redirected unexpectedly')
  const text=await response.text();requireCurrent(Buffer.byteLength(text)<=6*1024*1024,'response body bound reached')
  receipts.push({url,method:body?'POST':'GET',...(body?{endpoint:new URLSearchParams(body).get('endpoint')}:{}),status:response.status,bodySHA256:sha(text),bodyBytes:Buffer.byteLength(text)})
  return text
 }
 const config=publisherContract(await read(PUBLISHER))
 requireCurrent(APP_SHAS.has(sha(await read(APP))),'unreviewed app client contract')
 requireCurrent(sha(await read(API_CLIENT))===API_SHA,'unreviewed API client contract')
 const api=async endpoint=>{
  requireCurrent(/^\/v1\/job-boards\/job-posts(?:\?page=\d+&limit=20|\/\d+)$/.test(endpoint),'unreviewed read endpoint')
  return envelope(await read(AJAX,new URLSearchParams({action:'kula_api_proxy',nonce:config.nonce,endpoint,method:'GET',data:''}).toString()))
 }
 async function inventory(){
  const rows=[],ids=new Set();let total,pages
  for(let page=1;page<=(pages||1);page++){
   const data=await api(`/v1/job-boards/job-posts?page=${page}&limit=20`),meta=data.meta
   requireCurrent(Array.isArray(data.data)&&meta&&Number.isInteger(meta.total)&&meta.total>=0&&meta.page===page&&meta.limit===20
    &&Number.isInteger(meta.total_pages)&&meta.total_pages===Math.ceil(meta.total/20),'invalid native pagination metadata')
   if(page===1){total=meta.total;pages=meta.total_pages;requireCurrent(pages<=pageLimit,'pagination bound reached')}
   requireCurrent(meta.total===total&&meta.total_pages===pages,'pagination totals changed')
   requireCurrent(data.data.length===Math.min(20,Math.max(0,total-(page-1)*20)),'pagination row count does not reconcile')
   for(const row of data.data){
    requireCurrent(Number.isInteger(row.id)&&row.id>0&&norm(row.title)&&!ids.has(row.id),'invalid or duplicate pagination identity')
    ids.add(row.id);rows.push(row)
   }
  }
  requireCurrent(rows.length===total,'inventory count does not reconcile')
  return {rows,total,pages}
 }
 const opening=await inventory(),jobs=[]
 for(const row of opening.rows){
  if(detailsRead>=detailLimit){heldRecords.push({id:String(row.id),reason:'detail-bound-reached'});continue}
  const data=await api(`/v1/job-boards/job-posts/${row.id}`);detailsRead++
  try{const job=qualifyDetail(row,data.data,now);if(job)jobs.push(job)}
  catch(error){heldRecords.push({id:String(row.id),reason:error.message})}
 }
 const closing=await inventory()
 requireCurrent(opening.total===closing.total&&listSignature(opening.rows)===listSignature(closing.rows),'closing inventory changed; cannot reconcile current membership')
 publisherContract(await read(PUBLISHER))
 const listingComplete=heldRecords.length===0
 const result=jobs.map(job=>({...job,sourceListingComplete:listingComplete}))
 const evidence={source:'simform',surface:PUBLISHER,nativeContract:'first-party-kula-wordpress-proxy',reportedTotal:opening.total,
  observedRecords:opening.rows.length,observedInventoryComplete:true,qualifiedInventoryComplete:listingComplete,
  detailsRead,detailBoundReached:opening.rows.length>detailLimit,heldRecords,returnedJobs:jobs.length,
  sourceScopeComplete:false,browserEquivalent:false,applicationRouteVerified:false,lifecycleCleanupAllowed:false,
  remainingConditions:['complete-company-scope-unverified','browser-execution-and-application-route-unverified',...(heldRecords.length?['native-records-held']:[])],receipts}
 Object.defineProperty(result,'nativeCollectionEvidence',{value:evidence,configurable:true})
 const status=listingComplete?(opening.total?'complete-inventory':'verified-empty'):result.length?'discovery-only':'coverage-gap'
 return attachInventoryEvidence(result,{status,surface:PUBLISHER,firstParty:true,listingComplete,
  lifecycleCleanupAllowed:false,pagesFetched:requests,reportedTotal:opening.total,indiaFacetCount:listingComplete?result.length:null,
  verifiedAt:new Date().toISOString(),reason:listingComplete?'current-kula-native-board-reconciled':'current-kula-native-records-held'})
}
