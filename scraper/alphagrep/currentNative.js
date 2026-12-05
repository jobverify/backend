import {setTimeout as delay} from 'node:timers/promises'
import {createHash} from 'node:crypto'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {nativeLocationCountryName} from '../../scraper-support/shared/nativeJobPosting.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'
import CATALOG from './catalog.js'

const HOME=CATALOG.homepageUrl,CAREERS=CATALOG.companyCareerPage,ORIGIN=new URL(HOME).origin
const USER_AGENT='Mozilla/5.0 (compatible; Jobverify scraper)'
const sha=value=>createHash('sha256').update(value).digest('hex')
const norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const check=(ok,message)=>{if(!ok)throw Object.assign(Error('AlphaGrep native source: '+message),{code:'ALPHAGREP_NATIVE_CONTRACT'})}
const one=(nodes,label)=>{check(nodes.length===1,'expected one '+label);return nodes[0]}
const comparable=url=>url.replace(/\/$/,'')
const parse=html=>{
 const doc=readNativeDocument(html,{sourceRanges:true}),model=one(doc.nodes(n=>n.tag==='root'),'native document root')
 return {doc,model,head:activeHead(html)}
}
const canonical=(page,expected,base)=>{
 const node=one(page.doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'native canonical')
 check(comparable(new URL(node.attrs.href,base).href)===comparable(expected),'native canonical identity changed')
}
const countries=label=>{
 const value=norm(label)
 if(/^(?:pan\s+)?india$/i.test(value))return ['India']
 // An untyped location label cannot promote a state abbreviation to ISO.
 return [...new Set(value.split(',').map(norm).filter(part=>part.length>2).map(part=>nativeLocationCountryName(part)).filter(Boolean))]
}
const bounded=(operation,signal,discardLate)=>new Promise((resolve,reject)=>{
 let settled=false
 const discard=value=>{if(discardLate)Promise.resolve().then(()=>discardLate(value)).catch(()=>{})}
 const finish=(failed,value)=>{if(settled){if(!failed)discard(value);return}settled=true;signal.removeEventListener('abort',abort);if(signal.aborted){if(!failed)discard(value);reject(signal.reason)}else if(failed)reject(value);else resolve(value)}
 const abort=()=>finish(true,signal.reason)
 if(signal.aborted)return abort()
 signal.addEventListener('abort',abort,{once:true})
 Promise.resolve().then(()=>{signal.throwIfAborted();return operation()}).then(value=>finish(false,value),error=>finish(true,error))
})

export async function run(options={}){
 const caller=options.signal
 const checked=operation=>{caller?.throwIfAborted();try{return operation()}finally{caller?.throwIfAborted()}}
 caller?.throwIfAborted()
 const now=checked(()=>typeof options.now==='function'?options.now():options.now||new Date().toISOString())
 check(typeof now==='string'&&Number.isFinite(+new Date(now)),'invalid observation clock')
 const metadataFreeControl=typeof options.fetchText==='function',custom=metadataFreeControl||typeof options.fetchImpl==='function'
 const interval=options.requestIntervalMs??1000,timeout=options.timeoutMs??240000
 check(Number.isSafeInteger(interval)&&interval>=0&&(custom||interval>=1000),'invalid public request interval')
 check(Number.isSafeInteger(timeout)&&timeout>0&&timeout<=300000,'invalid bounded source deadline')
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(Error('AlphaGrep bounded source deadline exceeded')),timeout)
 const signal=caller?AbortSignal.any([caller,controller.signal]):controller.signal
 const allowed=new Set([HOME,CAREERS]),responses=[];let lastRequest=0
 const get=async url=>{
  signal.throwIfAborted();check(allowed.has(url),'request outside the current declared native GET graph')
  const wait=interval-(Date.now()-lastRequest);if(wait>0)await delay(wait,undefined,{signal});lastRequest=Date.now()
  let html,status=null,finalUrl=null,contentType=null
  if(metadataFreeControl)html=await bounded(()=>options.fetchText(url,{signal}),signal)
  else{
   const response=await bounded(()=>(options.fetchImpl||globalThis.fetch)(url,{method:'GET',headers:{'User-Agent':USER_AGENT,Accept:'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'},redirect:'manual',signal}),signal,response=>disposeResponseBody(response,{bestEffort:true}))
   try{
    status=response.status;finalUrl=response.url||response.finalUrl||url;contentType=response.headers?.get?.('content-type')||null
    if(status!==200)throw Object.assign(Error('AlphaGrep public HTTP '+status+'; stopped without retry'),{code:'ALPHAGREP_PUBLIC_HTTP',status,httpStatus:status,abortRetries:true,softFailure:true,upstreamOutage:true,failureKind:[401,403,407,429].includes(status)?'public_access_denied':'upstream_http_error',requestedUrl:url,responseUrl:finalUrl,sourceScopeComplete:false,lifecycleCleanupAllowed:false})
    check(finalUrl===url,'public response final URL changed')
    check(contentType&&/text\/html/i.test(contentType),'public native response MIME changed')
    html=await bounded(()=>response.text(),signal)
   }catch(error){
    try{await disposeResponseBody(response,{bestEffort:true})}finally{signal.throwIfAborted()}
    throw error
   }
  }
  signal.throwIfAborted();check(typeof html==='string'&&Buffer.byteLength(html)<=2000000,'incomplete or oversized native HTML')
  responses.push({url,method:'GET',status,finalUrl,contentType,bodyBytes:Buffer.byteLength(html),bodySHA256:sha(html),metadataFreeControl})
  return html
 }
 try{
  const homepageHTML=await get(HOME),homepage=parse(homepageHTML)
  check(homepage.head.titles.length===1&&homepage.head.titles[0]==='AlphaGrep | Global Quantitative Trading, Market Making & Investment Firm','native homepage title changed')
  canonical(homepage,HOME,HOME)
  check(homepage.doc.nodes(n=>n.tag==='a'&&n.attrs.href&&new URL(n.attrs.href,HOME).href===CAREERS).length>0,'native homepage careers delegation changed')
  const careersHTML=await get(CAREERS),careers=parse(careersHTML)
  check(careers.head.titles.length===1&&careers.head.titles[0]==='Quantitative Trading Careers | Quant Research & Trading Jobs at AlphaGrep','native careers title changed')
  canonical(careers,CAREERS,CAREERS)
  const list=one(careers.doc.nodes(n=>n.tag==='ul'&&careers.doc.hasClass(n,'result-list')),'native role list')
  const anchors=careers.doc.nodes(n=>n.tag==='a'&&n.attrs.href,list),seen=new Set(),rows=[]
  check(anchors.length>0&&anchors.length<=500,'native role list empty or unbounded')
  for(const anchor of anchors){
   const url=new URL(anchor.attrs.href,CAREERS)
   check(url.origin===ORIGIN&&url.pathname==='/career-opportunity/'&&/^\?jid=\d+$/.test(url.search)&&!url.hash,'native role link outside the current origin or identity contract')
   const id=url.searchParams.get('jid');check(!seen.has(id),'duplicate native role identity');seen.add(id)
   const title=careers.doc.text(one(careers.doc.nodes(n=>careers.doc.hasClass(n,'eut-job-title'),anchor),'native listing title'))
   const location=careers.doc.text(one(careers.doc.nodes(n=>careers.doc.hasClass(n,'jobLocation'),anchor),'native listing workplace'))
   check(title&&location,'native listing title or workplace missing')
   rows.push({id,title,location,url:url.href,model:structuredClone(anchor)});allowed.add(url.href)
  }
  const records=[]
  for(const row of rows){
   signal.throwIfAborted()
   const originalHTML=await get(row.url),page=parse(originalHTML);canonical(page,ORIGIN+'/career-opportunity/',row.url)
   const detail=one(page.doc.nodes(n=>page.doc.hasClass(n,'jobDet')),'native detail identity container')
   const title=page.doc.text(one(page.doc.nodes(n=>page.doc.hasClass(n,'jobTitle'),detail),'native detail title'))
   check(title===row.title,'native listing/detail title identity changed')
   const location=page.doc.text(one(page.doc.nodes(n=>page.doc.hasClass(n,'location'),detail),'native detail workplace'))
   check(location.startsWith('AlphaGrep - '),'native detail workplace brand changed')
   const label=norm(location.slice('AlphaGrep - '.length)),listingCountries=countries(row.location),detailCountries=countries(label)
   const listingCountry=listingCountries.length===1?listingCountries[0]:null,detailCountry=detailCountries.length===1?detailCountries[0]:null
   check(!listingCountry||!detailCountry||listingCountry===detailCountry,'native listing/detail explicit country conflict')
   const nativeCountry=listingCountries.length>1||detailCountries.length>1?null:detailCountry||listingCountry
   const description=one(page.doc.nodes(n=>page.doc.hasClass(n,'contentJD')),'complete native description section')
   check(Number.isSafeInteger(description.sourceOpenEnd)&&Number.isSafeInteger(description.sourceCloseStart),'native description source bounds missing')
   const descriptionHTML=originalHTML.slice(description.sourceOpenEnd,description.sourceCloseStart)
   records.push({jobId:row.id,title,location:label,city:null,country:nativeCountry,sourceCountryScopeUnresolved:nativeCountry===null,
    recordKind:/^general technology submissions:/i.test(title)?'general-submissions':'role-candidate',
    sourceDetailComplete:false,sourceRenderedCriteriaComplete:false,sourceEmployerQualified:false,
    sourceAvailabilityVerified:false,sourceApplicationQualificationComplete:false,
    sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
    sourceNativeListingRecord:row,
    sourceNativeRecord:{url:row.url,originalHTML,model:page.model,title,workplaceLabel:location,descriptionHTML,descriptionText:page.doc.text(description),bodySHA256:sha(originalHTML)},
    reasons:['native-workplace-country-required','whole-corporate-client-and-visibility-unqualified','native-criteria-rendering-and-availability-unqualified','role-owned-legal-employer-unqualified','application-context-and-company-scope-unqualified']})
  }
  const generalSubmissionRecords=records.filter(row=>row.recordKind==='general-submissions').length
  const audit={source:'alphagrep',recordKind:generalSubmissionRecords?'mixed':'vacancy-rows',observedRecordCount:records.length,observedVacancyCount:records.length-generalSubmissionRecords,
   generalSubmissionRecords,unknownCountryObservations:records.filter(row=>row.country===null).length,countryVerifiedIndiaObservations:records.filter(row=>row.country==='India').length,
   sourceScopeComplete:false,companyScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,
   nativeCurrentClientQualified:false,metadataFreeControl,separatelyCapturedClosingSnapshot:false,verifiedAt:now,
   records,nativeEntryModels:{homepage:{url:HOME,originalHTML:homepageHTML,model:homepage.model},careers:{url:CAREERS,originalHTML:careersHTML,model:careers.model}},retainedResponses:responses,
   publisherJavaScriptExecuted:false,applicationSubmitted:false,applicationActions:0,
   reasons:['country-not-inferred-from-city','whole-client-visibility-employer-criteria-availability-application-and-company-scopes-unqualified']}
  const jobs=[]
  attachSourceObservationEvidence(jobs,audit)
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  const observer=checked(()=>options.onNativeAudit)
  if(observer!==undefined&&observer!==null){
   try{await bounded(()=>Reflect.apply(observer,options,[structuredClone(audit)]),signal)}finally{caller?.throwIfAborted()}
  }
  signal.throwIfAborted()
  return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:CAREERS,firstParty:!metadataFreeControl,listingComplete:false,
   pagesFetched:responses.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:now,
   reason:'native-workplace-country-and-complete-current-role-rendering-employer-availability-application-company-scope-unqualified'})
 }finally{clearTimeout(timer);caller?.throwIfAborted()}
}
