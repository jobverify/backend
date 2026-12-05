import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {nativeLocationCountryName} from '../../scraper-support/shared/nativeJobPosting.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const CAREERS='https://www.emtensor.com/about-us/recruitment/',ORIGIN='https://www.emtensor.com'
const USER_AGENT='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'
const sha=value=>createHash('sha256').update(value).digest('hex')
const norm=value=>String(value??'').replace(/â€”|â€“|[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim()
const check=(ok,message)=>{if(!ok)throw Object.assign(Error('EMTensor current native source: '+message),{code:'EMTENSOR_CURRENT_NATIVE_CONTRACT',sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
const one=(nodes,label)=>{check(nodes.length===1,'expected one '+label);return nodes[0]}
const bounded=(operation,signal,discardLate)=>new Promise((resolve,reject)=>{
 let settled=false
 const discard=value=>{if(discardLate)Promise.resolve().then(()=>discardLate(value)).catch(()=>{})}
 const finish=(failed,value)=>{if(settled){if(!failed)discard(value);return}settled=true;signal.removeEventListener('abort',abort);if(signal.aborted){if(!failed)discard(value);reject(signal.reason)}else if(failed)reject(value);else resolve(value)}
 const abort=()=>finish(true,signal.reason)
 if(signal.aborted)return abort()
 signal.addEventListener('abort',abort,{once:true})
 Promise.resolve().then(()=>{signal.throwIfAborted();return operation()}).then(value=>finish(false,value),error=>finish(true,error))
})
const publicStatus=(status,url,finalUrl)=>{
 if(Number.isInteger(status)&&status>=100&&status<=599&&status!==200)throw Object.assign(Error('EMTensor public HTTP '+status+'; stopped without retry'),{
  code:'EMTENSOR_PUBLIC_HTTP',status,httpStatus:status,requestedUrl:url,responseUrl:finalUrl,abortRetries:true,softFailure:true,upstreamOutage:true,
  failureKind:[401,403,407,429].includes(status)?'public_access_denied':'upstream_http_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false,
 })
}
const page=(html,url)=>{
 const doc=readNativeDocument(html,{sourceRanges:true}),head=activeHead(html)
 const canonical=one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'active canonical')
 check(canonical.attrs.href===url,'active canonical identity changed')
 check(doc.nodes(n=>n.tag==='base'||n.tag==='meta'&&n.attrs['http-equiv']?.toLowerCase()==='refresh').length===0,'active base or refresh changed')
 const heading=one(doc.nodes(n=>n.tag==='h1'),'active page title'),title=norm(doc.text(heading))
 check(title&&head.titles.length===1&&norm(head.titles[0])===title+' - EMTensor','active publisher title changed')
 const schemas=doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')
 check(schemas.length===1,'active publisher schema changed')
 let graph
 try{graph=JSON.parse(schemas[0].raw)['@graph']}catch{check(false,'active publisher schema changed')}
 check(Array.isArray(graph),'active publisher graph changed')
 const website=one(graph.filter(n=>n['@type']==='WebSite'),'native publisher website'),webpage=one(graph.filter(n=>n['@type']==='WebPage'),'native publisher webpage')
 check(website['@id']===ORIGIN+'/#website'&&website.url===ORIGIN+'/'&&website.name==='EMTensor'
  &&webpage.url===url&&webpage.isPartOf?.['@id']===website['@id'],'native publisher identity changed')
 const body=one(doc.nodes(n=>n.tag==='body'),'active document body'),ids=(body.attrs.class||'').split(/\s+/).filter(c=>/^page-id-\d+$/.test(c))
 check(ids.length===1,'native page post identity changed')
 const nativeId=ids[0].slice('page-id-'.length),main=one(doc.nodes(n=>doc.hasClass(n,'main-content')),'active main content')
 const post=one(doc.nodes(n=>n.attrs.id==='post-'+nativeId,main),'native post identity')
 check(doc.hasClass(post,'status-publish')&&Number.isSafeInteger(post.sourceOpenEnd)&&Number.isSafeInteger(post.sourceCloseStart),'native published post identity changed')
 return{doc,model:one(doc.nodes(n=>n.tag==='root'),'complete document model'),title,heading,nativeId,post}
}
const countryFromLabel=label=>{
 if(!label)return null
 const countries=[...new Set(label.split(/[,/;|]/).map(norm).filter(part=>part.length>2).map(part=>nativeLocationCountryName(part)).filter(Boolean))]
 return countries.length===1?countries[0]:null
}

export async function run(options={}){
 const caller=options.signal
 caller?.throwIfAborted()
 const checked=operation=>{caller?.throwIfAborted();try{return operation()}finally{caller?.throwIfAborted()}}
 const timeout=checked(()=>options.timeoutMs??180000),interval=checked(()=>options.requestIntervalMs??1000)
 const textReader=checked(()=>options.fetchText),fetchImpl=checked(()=>options.fetchImpl??globalThis.fetch)
 const metadataFreeControl=typeof textReader==='function',custom=metadataFreeControl||checked(()=>options.fetchImpl!==undefined)
 check(Number.isSafeInteger(timeout)&&timeout>0&&timeout<=300000,'invalid bounded source deadline')
 check(Number.isSafeInteger(interval)&&interval>=0&&(custom||interval>=1000),'invalid public request interval')
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(Error('EMTensor bounded source deadline exceeded')),timeout)
 const signal=caller?AbortSignal.any([caller,controller.signal]):controller.signal
 const guarded=operation=>{signal.throwIfAborted();try{return operation()}finally{signal.throwIfAborted()}}
 const allowed=new Set([CAREERS]),responses=[];let lastRequest=0
 const read=async url=>{
  signal.throwIfAborted();check(allowed.has(url),'request outside the native declared GET graph')
  const wait=interval-(Date.now()-lastRequest);if(wait>0)await delay(wait,undefined,{signal});lastRequest=Date.now()
  let html,status=null,finalUrl=null,contentType=null
  if(metadataFreeControl){
   const value=await bounded(()=>Reflect.apply(textReader,undefined,[url,{signal}]),signal)
   if(typeof value==='string')html=value
   else{status=guarded(()=>value?.status??null);publicStatus(status,url,null);finalUrl=guarded(()=>value?.url??null);check(status===200&&finalUrl===url,'native response status or final URL changed');html=guarded(()=>value?.html)}
  }else{
   const response=await bounded(()=>Reflect.apply(fetchImpl,undefined,[url,{method:'GET',headers:{'User-Agent':USER_AGENT,Accept:'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'},redirect:'manual',signal}]),signal,response=>disposeResponseBody(response,{bestEffort:true}))
   try{
    status=guarded(()=>response.status);publicStatus(status,url,null);finalUrl=guarded(()=>response.url||null)
    check(status===200&&finalUrl===url,'native response status or final URL changed')
    const headers=guarded(()=>response.headers),getHeader=guarded(()=>headers?.get)
    contentType=typeof getHeader==='function'?guarded(()=>Reflect.apply(getHeader,headers,['content-type'])):null
    check(typeof contentType==='string'&&/^text\/html(?:\s*;|$)/i.test(contentType),'native response MIME changed')
    html=await bounded(()=>{const text=guarded(()=>response.text);return guarded(()=>Reflect.apply(text,response,[]))},signal)
   }catch(error){try{await disposeResponseBody(response,{bestEffort:true})}finally{signal.throwIfAborted()}throw error}
  }
  signal.throwIfAborted();check(typeof html==='string'&&Buffer.byteLength(html)<=2000000,'incomplete or oversized native HTML')
  responses.push({url,method:'GET',status,finalUrl,contentType,bodyBytes:Buffer.byteLength(html),bodySHA256:sha(html),metadataFreeControl})
  return html
 }
 try{
  const listingHTML=await read(CAREERS),listing=page(listingHTML,CAREERS)
  check(listing.title==='Recruitment','active recruitment title changed')
  const headings=listing.doc.nodes(n=>n.tag==='h3'&&/^job-\d+$/.test(n.attrs.id||''),listing.post)
  const anchors=listing.doc.nodes(n=>n.tag==='a'&&/^Learn More\b/i.test(listing.doc.text(n))&&n.attrs.href,listing.post)
  check(headings.length>0&&headings.length<=100&&headings.length===anchors.length,'active role heading/link ownership changed')
  const rows=[],seenIds=new Set(),seenUrls=new Set()
  for(const [index,heading]of headings.entries()){
   const end=headings[index+1]?.sourceStart??listing.post.sourceCloseStart
   const anchor=one(anchors.filter(n=>n.sourceStart>=heading.sourceEnd&&n.sourceStart<end),'active role detail link')
   const url=new URL(anchor.attrs.href,CAREERS)
   check(url.origin===ORIGIN&&/^\/about-us\/recruitment\/[a-z0-9-]+\/$/.test(url.pathname)&&!url.search&&!url.hash&&!url.username&&!url.password,'native detail link outside the current employer identity')
   const nativeId=heading.attrs.id.slice(4),title=norm(listing.doc.text(heading)),jobId=url.pathname.split('/').filter(Boolean).at(-1)
   check(title&&!seenIds.has(nativeId)&&!seenUrls.has(url.href),'duplicate or missing native role identity');seenIds.add(nativeId);seenUrls.add(url.href)
   rows.push({nativeId,jobId,title,url:url.href,headingModel:heading,anchorModel:anchor,originalCardHTML:listingHTML.slice(heading.sourceStart,end)});allowed.add(url.href)
  }
  const records=[]
  for(const row of rows){
   const originalHTML=await read(row.url),detail=page(originalHTML,row.url)
   check(detail.nativeId===row.nativeId,'listing/detail post identity changed')
   check(detail.title===row.title,'listing/detail title identity changed')
   const fields=detail.doc.nodes(n=>['p','li'].includes(n.tag)&&/^Location\s*:/i.test(detail.doc.text(n)),detail.post)
   check(fields.length<=1,'conflicting role-owned Location fields')
   const location=fields.length?norm(detail.doc.text(fields[0]).replace(/^Location\s*:\s*/i,'')):null,country=countryFromLabel(location)
   const descriptionHTML=originalHTML.slice(detail.post.sourceOpenEnd,detail.post.sourceCloseStart)
   check(descriptionHTML.length>100,'native role description missing')
   records.push({jobId:row.jobId,requisitionId:row.jobId,title:row.title,company:'EMTensor',source:'emtensor',location,city:null,country,
    sourceCountryScopeUnresolved:country===null,sourceDetailComplete:false,sourceRenderedCriteriaComplete:false,sourceEmployerQualified:false,
    sourceAvailabilityVerified:false,sourceApplicationQualificationComplete:false,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
    sourceNativeListingRecord:row,sourceNativeRecord:{url:row.url,nativeId:detail.nativeId,originalHTML,model:detail.model,postModel:detail.post,descriptionHTML,descriptionText:detail.doc.text(detail.post),roleLocationModel:fields[0]??null,bodySHA256:sha(originalHTML)},
    reasons:['role-owned-explicit-location-country-required','corporate-office-and-footer-locations-do-not-establish-role-country','whole-programme-visibility-employer-criteria-availability-application-and-company-scopes-unqualified']})
  }
  const now=checked(()=>options.now),verifiedAt=guarded(()=>typeof now==='function'?Reflect.apply(now,undefined,[]):now??new Date().toISOString())
  check(typeof verifiedAt==='string'&&Number.isFinite(Date.parse(verifiedAt)),'invalid observation clock')
  const audit={source:'emtensor',recordKind:'role-candidates',observedRecordCount:records.length,observedVacancyCount:records.length,
   countryVerifiedIndiaObservations:records.filter(r=>r.country==='India').length,unknownCountryObservations:records.filter(r=>r.country===null).length,
   companyGlobalTotal:null,companyIndiaTotal:null,companyScopeComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
   verifiedEmpty:false,nativeCurrentClientQualified:false,metadataFreeControl,separatelyCapturedClosingSnapshot:false,verifiedAt,
   records,nativeEntryModels:{careers:{url:CAREERS,originalHTML:listingHTML,model:listing.model}},retainedResponses:responses,
   publisherJavaScriptExecuted:false,applicationSubmitted:false,applicationActions:0,
   reasons:['complete-native-observations-do-not-establish-country-employer-criteria-availability-application-visibility-or-company-inventory']}
  const jobs=[];attachSourceObservationEvidence(jobs,audit);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  const observer=checked(()=>options.onNativeAudit)
  if(observer!==undefined&&observer!==null){const clone=guarded(()=>structuredClone(audit));await bounded(()=>Reflect.apply(observer,undefined,[clone]),signal)}
  signal.throwIfAborted()
  return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:CAREERS,firstParty:!metadataFreeControl,listingComplete:false,pagesFetched:responses.length,reportedTotal:null,indiaFacetCount:null,verifiedAt,
   reason:'whole-current-rendering-role-country-employer-criteria-availability-application-and-company-scope-unqualified'})
 }finally{clearTimeout(timer);caller?.throwIfAborted()}
}
