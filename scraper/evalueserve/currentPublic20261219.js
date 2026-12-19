import{createHash}from'node:crypto'
import{isDeepStrictEqual}from'node:util'
import{activeHead,readNativeDocument}from'../../scraper-support/utils/activeNativeHtml.js'
import{readVisibleNativeDocument}from'../../scraper-support/utils/visibleNativeHtml.js'
import{createCorporateFeedReader}from'../../scraper-support/utils/currentCorporateFeed20261118.js'
import{disposeResponseBody}from'../../scraper-support/shared/responseBodyDisposal.js'
import{attachInventoryEvidence}from'../../scraper-support/utils/inventoryEvidence.js'
import{attachSourceObservationEvidence}from'../../scraper-support/utils/sourceObservationEvidence.js'
const entry='https://www.evalueserve.com/careers/',listing='https://www.evalueserve.com/jobs/'
const need=(ok,reason)=>{if(!ok)throw Object.assign(Error('Evalueserve current public contract: '+reason),{abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
const cls=(n,c)=>(n.attrs.class||'').split(/\s+/).includes(c),norm=s=>s.replace(/\s+/g,' ').trim(),sha=s=>createHash('sha256').update(s).digest('hex')
function document(html,url,title){
 const doc=readVisibleNativeDocument(html,{strict:true}),canonical=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical')
 need(isDeepStrictEqual(activeHead(html).titles,[title])&&canonical.length===1&&canonical[0].attrs.href===url&&!doc.nodes(n=>n.tag==='base').length,'current publisher identity changed')
 const global=doc.nodes,visible=new Set(global(()=>true)),inside=(n,p)=>!visible.has(n)?[]:[...(p(n)?[n]:[]),...n.children.filter(n=>typeof n!=='string').flatMap(n=>inside(n,p))]
 return{...doc,nodes:(p,root)=>root?inside(root,p):global(p)}
}
function publisher(html){
 const doc=document(html,entry,'Careers - Evalueserve')
 need(doc.nodes(n=>n.tag==='a'&&['/jobs/',listing].includes(n.attrs.href)).some(n=>/Open Positions/i.test(doc.text(n))),'active first-party jobs handoff unavailable')
 return{url:entry,jobsURL:listing}
}
function cards(html){
 const doc=document(html,listing,'Grow Your Career with Evalueserve'),all=doc.nodes(n=>cls(n,'db-single-job-wrap')),seen=new Set(),result=[]
 need(all.length>0&&all.length<=500,'current native card inventory unavailable')
 // A collapsed filter panel grants no role authority. Country evidence comes
 // from each active card's explicit location and matching native country class.
 for(const card of all){
  const field=c=>{const n=doc.nodes(n=>cls(n,c),card);need(n.length===1,'card '+c+' changed');const text=doc.text(n[0]);need(text,'card '+c+' unavailable');return text}
  const location=field('db-location-country'),country=location.split(',').at(-1).trim(),title=field('db-job-title'),summary=field('db-busniess-unit'),experience=field('db-experience-level')
  need(cls(card,country.replace(/[^A-Za-z]/g,'')),'explicit native country and filter class conflict')
  const links=doc.nodes(n=>cls(n,'db-job-link'),card).flatMap(n=>doc.nodes(n=>n.tag==='a',n));need(links.length===1&&doc.text(links[0])==='Learn More','card native handoff changed')
  const raw=links[0].attrs.href;need(typeof raw==='string'&&!/[\u0000-\u0020\\]/.test(raw),'unqualified raw native link')
  let id=null
  if(country==='India'||raw.startsWith('https://lighthouse.darwinbox.com/')){
   // No URL normalization, path rewriting or guessed native company ID.
   const m=raw.match(/^https:\/\/lighthouse\.darwinbox\.com\/ms\/candidatev2\/main\/careers\/jobDetails\/(a[a-f0-9]{13})$/)
   need(m,'native employer origin, company or raw role path changed');id=m[1]
  }else{
   const u=new URL(raw);need(u.protocol==='https:'&&!u.username&&!u.password,'foreign observed native link is malformed')
  }
  const key=id||raw;need(!seen.has(key),'duplicate native role identity');seen.add(key)
  result.push({id,title,location,country,summary,experience,url:raw,sourceDetailComplete:false})
 }
 return result
}
async function notify(callback,audit,signal){
 signal.throwIfAborted();if(!callback)return
 await new Promise((resolve,reject)=>{let ended=false;const finish=(fn,v)=>{if(ended)return;ended=true;signal.removeEventListener('abort',abort);fn(v)},abort=()=>finish(reject,signal.reason);signal.addEventListener('abort',abort,{once:true});Promise.resolve().then(()=>{signal.throwIfAborted();return callback(structuredClone(audit))}).then(v=>finish(resolve,v),e=>finish(reject,e))});signal.throwIfAborted()
}
export async function runCurrentEvalueservePublic(options={}){
 options.signal?.throwIfAborted();need(!options.fetchText&&!options.fetchPage&&!options.fetchJson,'complete native HTTP metadata required')
 const maxRequests=options.maxRequests??8;need(Number.isSafeInteger(maxRequests)&&maxRequests>0&&maxRequests<=128,'invalid caller request budget')
 need(options.maxJobs==null||Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0,'invalid caller job limit')
 const permitted=new Set([entry,listing]),denied=new Set(),fetchImpl=options.fetchImpl||globalThis.fetch
 const reader=createCorporateFeedReader('evalueserve',{signal:options.signal,sourceTimeoutMs:120000,maxRequests:Math.min(maxRequests,16),fetchImpl:async(url,init)=>{
  need(permitted.has(url)&&!denied.has(new URL(url).origin),'request outside current declared public routes');const r=await fetchImpl(url,{...init,redirect:'manual'})
  if(init.signal.aborted){await disposeResponseBody(r,{bestEffort:true});init.signal.throwIfAborted()}
  if([401,403,429].includes(r.status)){denied.add(new URL(url).origin);await disposeResponseBody(r,{bestEffort:true});throw Object.assign(Error('Evalueserve public origin denied'),{status:r.status,abortRetries:true,softFailure:true,failureKind:'blocked_or_access_denied',sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
  if(r.status!==200||r.url!==url||!/^text\/html(?:;|$)/i.test(r.headers.get('content-type')||'')){await disposeResponseBody(r,{bestEffort:true});need(false,'response status, origin/path or MIME changed')}return r
 }})
 const openingPublisher=publisher((await reader.readPage(entry)).html),opening=cards((await reader.readPage(listing)).html),india=opening.filter(r=>r.country==='India'),failures=[]
 let nativeSample=null
 // The declared role route currently serves an unfurl document, not an app
 // client. Inspect one real declared role, retain that fact and do not invent
 // a candidate API or promote corporate teaser summaries to full criteria.
 if(india.length){
  const row=india[0];permitted.add(row.url);const sample=await reader.readPage(row.url),doc=readNativeDocument(sample.html),titles=activeHead(sample.html).titles,og=doc.nodes(n=>n.tag==='meta'&&n.attrs.property==='og:title')
  need(titles.length===1&&titles[0]==='Evalueserve'&&og.length===1&&norm(og[0].attrs.content||'')===`Evalueserve | ${row.title} (${row.location})`,'native public role metadata conflicts with corporate listing')
  const clientCount=doc.nodes(n=>n.tag==='script'&&n.attrs.src).length
  nativeSample={id:row.id,url:row.url,bodySHA256:sha(sample.html),bytes:Buffer.byteLength(sample.html),declaredClientCount:clientCount,fullCriteriaQualified:false}
  for(const candidate of india)failures.push({id:candidate.id,reason:candidate.id===row.id&&clientCount===0?'native-unfurl-without-full-criteria-or-client':'native-full-criteria-unqualified',nativeRecord:candidate})
 }
 const closing=cards((await reader.readPage(listing)).html),closingPublisher=publisher((await reader.readPage(entry)).html)
 need(isDeepStrictEqual(opening,closing)&&isDeepStrictEqual(openingPublisher,closingPublisher),'closing native membership, summary fields or corporate handoff changed')
 const jobs=[],stamp=(options.now||(()=>new Date().toISOString()))(),audit={source:'evalueserve',observedListingCount:opening.length,observedIndiaListingCount:india.length,nativeOpeningRecords:opening,nativeClosingRecords:closing,nativeSample,failures,closingMatches:true,receipts:reader.receipts,sourceScopeComplete:false,lifecycleCleanupAllowed:false,websiteJavaScriptExecuted:false,applicationSubmitted:false,companyGlobalTotal:null,companyIndiaTotal:null}
 attachSourceObservationEvidence(jobs,{source:'evalueserve',recordKind:'vacancy-rows',observedRecordCount:opening.length,observedVacancyCount:opening.length,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null});Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 await notify(options.onAudit,audit,reader.signal);options.signal?.throwIfAborted()
 return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:listing,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:reader.receipts.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:stamp,reason:'current-corporate-cards-and-declared-v2-role-handoff-observed;native-unfurl-no-full-criteria-or-client;company-scope-unverified'})
}
