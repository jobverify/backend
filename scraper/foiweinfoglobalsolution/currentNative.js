import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {activeHead,readNativeDocument,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {nativeLocationCountryName} from '../../scraper-support/shared/nativeJobPosting.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const ORIGIN='https://www.foiwe.com',CAREERS=ORIGIN+'/career/',BRAND='Foiwe | Content Moderation and Management'
const REDIRECT_FROM=ORIGIN+'/technical-lead-frontend-and-backend/',REDIRECT_TO=ORIGIN+'/technical-lead-frontend-backend/'
const sha=value=>createHash('sha256').update(value).digest('hex'),norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const check=(ok,message)=>{if(!ok)throw Object.assign(Error('Foiwe Info Global Solution verified first-party careers page: '+message),{code:'FOIWE_CURRENT_NATIVE_CONTRACT',sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
const one=(nodes,label)=>{check(nodes.length===1,'expected one '+label);return nodes[0]}
const rawNodes=(node,predicate)=>[...(predicate(node)?[node]:[]),...node.children.filter(n=>typeof n!=='string').flatMap(n=>rawNodes(n,predicate))]
const bounded=(operation,signal,discardLate)=>new Promise((resolve,reject)=>{
 let settled=false
 const discard=value=>{if(discardLate)Promise.resolve().then(()=>discardLate(value)).catch(()=>{})}
 const finish=(failed,value)=>{if(settled){if(!failed)discard(value);return}settled=true;signal.removeEventListener('abort',abort);if(signal.aborted){if(!failed)discard(value);reject(signal.reason)}else if(failed)reject(value);else resolve(value)}
 const abort=()=>finish(true,signal.reason)
 if(signal.aborted)return abort()
 signal.addEventListener('abort',abort,{once:true})
 Promise.resolve().then(()=>{signal.throwIfAborted();return operation()}).then(value=>finish(false,value),error=>finish(true,error))
})
const publicStatus=(status,url)=>{
 if(Number.isInteger(status)&&status>=100&&status<=599&&status!==200)throw Object.assign(Error('Foiwe public HTTP '+status+'; stopped without retry'),{
  code:'FOIWE_PUBLIC_HTTP',status,httpStatus:status,requestedUrl:url,abortRetries:true,softFailure:true,upstreamOutage:true,
  failureKind:[401,403,407,429].includes(status)?'public_access_denied':'upstream_http_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false,
 })
}
const page=(html,url)=>{
 const doc=readNativeDocument(html,{sourceRanges:true}),head=activeHead(html),model=one(doc.nodes(n=>n.tag==='root'),'complete document model')
 check(doc.nodes(n=>n.tag==='base'||n.tag==='meta'&&n.attrs['http-equiv']?.toLowerCase()==='refresh').length===0,'active base or refresh changed')
 const ogUrl=one(head.metas.filter(n=>n.property==='og:url'),'active publisher OG URL'),ogTitle=one(head.metas.filter(n=>n.property==='og:title'),'active publisher OG title')
 check(ogUrl.content===url&&head.titles.length===1,'active publisher identity changed')
 const schema=one(doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json'&&doc.hasClass(n,'yoast-schema-graph')),'native publisher schema')
 let graph;try{graph=JSON.parse(schema.raw)['@graph']}catch{check(false,'native publisher schema changed')}
 check(Array.isArray(graph),'native publisher graph changed')
 const website=one(graph.filter(n=>n['@type']==='WebSite'),'publisher website'),organization=one(graph.filter(n=>n['@type']==='Organization'),'publisher organization'),webpage=one(graph.filter(n=>n['@type']==='WebPage'),'publisher webpage')
 check(organization['@id']===ORIGIN+'/#organization'&&organization.url===ORIGIN+'/'&&organization.name==='Foiwe Info Global Solutions'
  &&website['@id']===ORIGIN+'/#website'&&website.url===ORIGIN+'/'&&website.publisher?.['@id']===organization['@id']
  &&webpage['@id']===url&&webpage.url===url&&webpage.isPartOf?.['@id']===website['@id'],'native publisher organization or page identity changed')
 const article=one(doc.nodes(n=>n.tag==='article'&&doc.hasClass(n,'single-content-article')),'native page article'),body=one(doc.nodes(n=>n.tag==='body'),'document body')
 const listing=url===CAREERS,classes=(body.attrs.class||'').split(/\s+/),ids=classes.filter(c=>(listing?/^page-id-\d+$/:/^postid-\d+$/).test(c))
 check(ids.length===1,'native WordPress post identity changed')
 const nativePostId=ids[0].replace(listing?'page-id-':'postid-',''),post=one(doc.nodes(n=>n.attrs['data-elementor-type']===(listing?'wp-page':'wp-post'),article),'native role post')
 check(post.attrs['data-elementor-id']===nativePostId,'native WordPress/Elementor post identity changed')
 check(webpage.name===head.titles[0]&&ogTitle.content&&(listing?head.titles[0]==='Career':head.titles[0]===ogTitle.content+' - '+BRAND),'native publisher title identity changed')
 return{doc,head,model,article,post,nativePostId,title:norm(ogTitle.content),graph}
}
const countryFromLabel=label=>{
 if(!label)return null
 const countryLabel=label.replace(/\s*\(Remote option is available\)\s*$/,'')
 const countries=[...new Set(countryLabel.split(/[,/;|]/).map(norm).filter(part=>part.length>2).map(part=>nativeLocationCountryName(part)).filter(Boolean))]
 return countries.length===1?countries[0]:null
}

export async function run(options={}){
 const caller=options.signal;caller?.throwIfAborted()
 const checked=operation=>{caller?.throwIfAborted();try{return operation()}finally{caller?.throwIfAborted()}}
 const timeout=checked(()=>options.timeoutMs??180000),interval=checked(()=>options.requestIntervalMs??1000)
 const textReader=checked(()=>options.fetchText),fetchImpl=checked(()=>options.fetchImpl??globalThis.fetch),metadataFreeControl=typeof textReader==='function',custom=metadataFreeControl||checked(()=>options.fetchImpl!==undefined)
 check(Number.isSafeInteger(timeout)&&timeout>0&&timeout<=300000,'invalid bounded source deadline')
 check(Number.isSafeInteger(interval)&&interval>=0&&(custom||interval>=1000),'invalid public request interval')
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(Error('Foiwe bounded source deadline exceeded')),timeout)
 const signal=caller?AbortSignal.any([caller,controller.signal]):controller.signal
 const guarded=operation=>{signal.throwIfAborted();try{return operation()}finally{signal.throwIfAborted()}}
 const allowed=new Set([CAREERS]),responses=[];let lastRequest=0
 const read=async url=>{
  signal.throwIfAborted();check(allowed.has(url),'request outside the native declared GET graph')
  const wait=interval-(Date.now()-lastRequest);if(wait>0)await delay(wait,undefined,{signal});lastRequest=Date.now()
  let html,status=null,finalUrl=null,contentType=null,location=null,followReviewedRedirect=false
  if(metadataFreeControl){
   const value=await bounded(()=>Reflect.apply(textReader,undefined,[url,{signal}]),signal)
   if(typeof value==='string')html=value
   else{
    status=guarded(()=>value?.status??null)
    if(status!==301||url!==REDIRECT_FROM)publicStatus(status,url)
    finalUrl=guarded(()=>value?.url??null)
    if(status===301){location=guarded(()=>value?.location??null);followReviewedRedirect=url===REDIRECT_FROM&&finalUrl===url&&location===REDIRECT_TO;if(!followReviewedRedirect)publicStatus(status,url)}
    check((status===200||followReviewedRedirect)&&finalUrl===url,'native response status or final URL changed');html=guarded(()=>value?.html)
   }
  }else{
   const response=await bounded(()=>Reflect.apply(fetchImpl,undefined,[url,{method:'GET',headers:{'User-Agent':'Mozilla/5.0 (compatible; Jobverify scraper)',Accept:'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'},redirect:'manual',signal}]),signal,response=>disposeResponseBody(response,{bestEffort:true}))
   try{
    status=guarded(()=>response.status)
    if(status!==301||url!==REDIRECT_FROM)publicStatus(status,url)
    finalUrl=guarded(()=>response.url||null)
    const headers=guarded(()=>response.headers),getHeader=guarded(()=>headers?.get)
    contentType=typeof getHeader==='function'?guarded(()=>Reflect.apply(getHeader,headers,['content-type'])):null
    if(status===301){location=typeof getHeader==='function'?guarded(()=>Reflect.apply(getHeader,headers,['location'])):null;followReviewedRedirect=url===REDIRECT_FROM&&finalUrl===url&&location===REDIRECT_TO;if(!followReviewedRedirect)publicStatus(status,url)}
    check((status===200||followReviewedRedirect)&&finalUrl===url,'native response status or final URL changed')
    check(typeof contentType==='string'&&/^text\/html(?:\s*;|$)/i.test(contentType),'native response MIME changed')
    html=await bounded(()=>{const text=guarded(()=>response.text);return guarded(()=>Reflect.apply(text,response,[]))},signal)
   }catch(error){try{await disposeResponseBody(response,{bestEffort:true})}finally{signal.throwIfAborted()}throw error}
  }
  signal.throwIfAborted();check(typeof html==='string'&&Buffer.byteLength(html)<=2000000,'incomplete or oversized native HTML')
  responses.push({url,method:'GET',status,finalUrl,contentType,bodyBytes:Buffer.byteLength(html),bodySHA256:sha(html),metadataFreeControl,...(followReviewedRedirect?{location,originalHTML:html}: {})})
  if(followReviewedRedirect){allowed.add(REDIRECT_TO);return read(REDIRECT_TO)}
  return{html,finalUrl:finalUrl??url}
 }
 try{
  const listingResponse=await read(CAREERS),listingHTML=listingResponse.html,listing=page(listingHTML,CAREERS)
  check(listing.title==='Career'&&listing.doc.nodes(n=>n.tag==='h1'&&listing.doc.text(n)==='Career',listing.post).length===1,'active careers heading changed')
  const accordion=one(listing.doc.nodes(n=>listing.doc.hasClass(n,'elementor-accordion'),listing.post),'native openings accordion')
  const items=listing.doc.nodes(n=>listing.doc.hasClass(n,'elementor-accordion-item'),accordion)
  check(items.length>0&&items.length<=100,'native role panels unavailable or oversized')
  const records=[],seenIds=new Set(),seenUrls=new Set()
  for(const item of items){
   const heading=one(listing.doc.nodes(n=>n.tag==='h4'&&listing.doc.hasClass(n,'elementor-tab-title'),item),'native panel heading'),panel=one(listing.doc.nodes(n=>n.tag==='div'&&listing.doc.hasClass(n,'elementor-tab-content'),item),'native role panel')
   const nativePanelId=panel.attrs.id,title=norm(listing.doc.text(heading))
   check(title&&/^elementor-tab-content-\d+$/.test(nativePanelId||'')&&/^elementor-tab-title-\d+$/.test(heading.attrs.id||'')
    &&heading.attrs.role==='button'&&panel.attrs.role==='region'&&heading.attrs['aria-controls']===nativePanelId&&panel.attrs['aria-labelledby']===heading.attrs.id
    &&heading.attrs['data-tab']===panel.attrs['data-tab']&&!seenIds.has(nativePanelId),'native panel ARIA/title identity changed')
   seenIds.add(nativePanelId)
   const anchors=listing.doc.nodes(n=>n.tag==='a'&&listing.doc.hasClass(n,'toggle-btn'),panel)
   check(anchors.length<=1,'ambiguous native role detail link')
   let detailUrl=null
   if(anchors.length){const anchor=anchors[0],url=new URL(anchor.attrs.href,CAREERS)
    check(url.origin===ORIGIN&&/^\/[a-z0-9-]+\/$/.test(url.pathname)&&url.href!==CAREERS&&!url.search&&!url.hash&&!url.username&&!url.password
     &&!Object.keys(anchor.attrs).some(k=>/^on/i.test(k))&&!seenUrls.has(url.href),'native detail link outside the employer role identity')
    detailUrl=url.href;seenUrls.add(detailUrl);allowed.add(detailUrl)
   }
   check(Number.isSafeInteger(panel.sourceOpenEnd)&&Number.isSafeInteger(panel.sourceCloseStart)&&listing.doc.text(panel),'native panel content incomplete')
   records.push({jobId:null,requisitionId:null,nativePanelId,title,company:null,source:'foiweinfoglobalsolution',detailUrl,location:null,city:null,country:null,sourceCountryScopeUnresolved:true,
    sourceStableJobIdentityQualified:false,sourceDetailComplete:false,sourceRenderedCriteriaComplete:false,sourceEmployerQualified:false,sourceAvailabilityVerified:false,sourceApplicationQualificationComplete:false,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
    sourceNativeListingRecord:{nativePanelId,title,detailUrl,headingModel:heading,panelModel:panel,anchorModel:anchors[0]??null,itemModel:item,originalPanelHTML:listingHTML.slice(item.sourceStart,item.sourceEnd),descriptionHTML:listingHTML.slice(panel.sourceOpenEnd,panel.sourceCloseStart),descriptionText:listing.doc.text(panel)},sourceNativeRecord:null,
    reasons:['native-panel-and-post-identifiers-are-not-stable-job-identities','whole-programme-visibility-employer-criteria-availability-application-and-company-scopes-unqualified']})
  }
  for(const row of records.filter(r=>r.detailUrl)){
   const detailResponse=await read(row.detailUrl),originalHTML=detailResponse.html
   try{
   const detail=page(originalHTML,detailResponse.finalUrl)
   const articleSchema=one(detail.graph.filter(n=>n['@type']==='Article'),'native role article schema')
   check(norm(decodeNativeEntities(articleSchema.headline))===detail.title&&articleSchema.mainEntityOfPage?.['@id']===detailResponse.finalUrl,'native detail title or article identity changed')
   const title=one(detail.doc.nodes(n=>n.tag==='h1'&&detail.doc.hasClass(n,'entry-title-single'),detail.article),'native article heading')
   const header=one(detail.doc.nodes(n=>n.attrs['data-id']==='1b0513a6'&&detail.doc.hasClass(n,'elementor-top-section'),detail.post),'native role header')
   const roleTitle=one(detail.doc.nodes(n=>n.tag==='h1'&&detail.doc.hasClass(n,'wpr-post-title'),header),'native role header title')
   check(norm(detail.doc.text(title))===detail.title&&norm(detail.doc.text(roleTitle))===detail.title,'native detail heading/title identity changed')
   const locations=detail.doc.nodes(n=>n.tag==='li'&&rawNodes(n,c=>(c.attrs.class||'').split(/\s+/).includes('e-fas-map-marker-alt')).length===1,header)
   check(locations.length<=1,'conflicting role-owned location fields')
   const locationText=locations.length?one(detail.doc.nodes(n=>n.tag==='span'&&detail.doc.hasClass(n,'elementor-icon-list-text'),locations[0]),'native role location text'):null
   const nativeLocation=locationText?norm(detail.doc.text(locationText)):null
   row.nativeMetadataURLAgreement=true
   row.nativeDetailTitleAgreement=detail.title===row.title
   row.location=row.nativeDetailTitleAgreement?nativeLocation:null;row.country=countryFromLabel(row.location);row.sourceCountryScopeUnresolved=row.country===null
   if(!row.nativeDetailTitleAgreement)row.reasons.push('native-panel-detail-title-disagreement-remains-unresolved')
   row.sourceNativeRecord={url:detailResponse.finalUrl,requestedUrl:row.detailUrl,nativePostId:detail.nativePostId,nativeTitle:detail.title,nativeLocation,originalHTML,model:detail.model,articleModel:detail.article,postModel:detail.post,headerModel:header,roleLocationModel:locations[0]??null,bodySHA256:sha(originalHTML)}
   }catch(error){
    signal.throwIfAborted();if(error.code!=='FOIWE_CURRENT_NATIVE_CONTRACT')throw error
    // Retain a failed native detail binding as evidence. It cannot supply a
    // title, country, employer, criteria, availability, or inventory fact.
    const rawDocument=readNativeDocument(originalHTML,{sourceRanges:true})
    row.nativeMetadataURLAgreement=false;row.nativeDetailTitleAgreement=null
    row.sourceNativeRecord={url:detailResponse.finalUrl,requestedUrl:row.detailUrl,nativeTitle:null,nativeLocation:null,originalHTML,model:one(rawDocument.nodes(n=>n.tag==='root'),'unqualified complete detail model'),bodySHA256:sha(originalHTML),qualificationError:{code:error.code,message:error.message},nativePageQualified:false}
    row.reasons.push('native-detail-binding-failed-and-cannot-qualify-any-role-fact')
   }
  }
  const now=checked(()=>options.now),verifiedAt=guarded(()=>typeof now==='function'?Reflect.apply(now,undefined,[]):now??new Date().toISOString())
  check(typeof verifiedAt==='string'&&Number.isFinite(Date.parse(verifiedAt)),'invalid observation clock')
  const audit={source:'foiweinfoglobalsolution',recordKind:'vacancy-rows',observedRecordCount:records.length,observedVacancyCount:records.length,countryVerifiedIndiaObservations:records.filter(r=>r.country==='India').length,unknownCountryObservations:records.filter(r=>r.country===null).length,
   companyGlobalTotal:null,companyIndiaTotal:null,companyScopeComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,verifiedEmpty:false,nativeCurrentClientQualified:false,metadataFreeControl,separatelyCapturedClosingSnapshot:false,verifiedAt,records,
   nativeEntryModels:{careers:{url:CAREERS,originalHTML:listingHTML,model:listing.model}},retainedResponses:responses,publisherJavaScriptExecuted:false,applicationSubmitted:false,applicationActions:0,
   reasons:['native-role-observations-do-not-establish-stable-job-identity-rendered-criteria-employer-availability-application-or-company-inventory']}
  const jobs=[];attachSourceObservationEvidence(jobs,audit);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  const observer=checked(()=>options.onNativeAudit)
  if(observer!==undefined&&observer!==null){const clone=guarded(()=>structuredClone(audit));await bounded(()=>Reflect.apply(observer,undefined,[clone]),signal)}
  signal.throwIfAborted()
  return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:CAREERS,firstParty:!metadataFreeControl,listingComplete:false,pagesFetched:responses.length,reportedTotal:null,indiaFacetCount:null,verifiedAt,reason:'whole-current-rendering-stable-job-identity-employer-criteria-availability-application-and-company-scope-unqualified'})
 }finally{clearTimeout(timer);caller?.throwIfAborted()}
}
