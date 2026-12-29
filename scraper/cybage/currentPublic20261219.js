import{isDeepStrictEqual}from'node:util'
import{readVisibleNativeDocument}from'../../scraper-support/utils/visibleNativeHtml.js'
import{activeHead}from'../../scraper-support/utils/activeNativeHtml.js'
import{createCorporateFeedReader}from'../../scraper-support/utils/currentCorporateFeed20261118.js'
import{disposeResponseBody}from'../../scraper-support/shared/responseBodyDisposal.js'
import{attachInventoryEvidence}from'../../scraper-support/utils/inventoryEvidence.js'
import{attachSourceObservationEvidence}from'../../scraper-support/utils/sourceObservationEvidence.js'
const entry='https://www.cybage.com/careers/open-positions',apply='https://careers.cybage.com/PublicPages/UserLogin.aspx'
const currentListingTitle='Build Your Career with Cybage | Explore New Job Opportunities'
const cities=new Map([['Pune','Maharashtra'],['Hyderabad','Telangana']])
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('Cybage current public contract: '+message),{abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
const cls=(n,c)=>(n.attrs.class||'').split(/\s+/).includes(c)
function page(html,url,title){
 const doc=readVisibleNativeDocument(html,{strict:true}),titles=activeHead(html).titles,canonical=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical')
 const matchesTitle=titles[0]===title+' | Cybage Corporate'||(url===entry&&titles[0]===currentListingTitle)
 need(titles.length===1&&matchesTitle&&canonical.length===1&&canonical[0].attrs.href===url&&!doc.nodes(n=>n.tag==='base').length,'publisher title, canonical or base changed')
 const globalNodes=doc.nodes,visible=new Set(globalNodes(()=>true))
 const inside=(node,predicate)=>!visible.has(node)?[]:[...(predicate(node)?[node]:[]),...node.children.filter(n=>typeof n!=='string').flatMap(n=>inside(n,predicate))]
 doc.nodes=(predicate,subtree)=>subtree?inside(subtree,predicate):globalNodes(predicate)
 return doc
}
function listing(html){
 const doc=page(html,entry,'Open Positions'),roots=doc.nodes(n=>n.attrs.id==='block-corporate-theme-views-block-current-openings-block-1')
 need(roots.length===1,'current view root unavailable')
 const cards=doc.nodes(n=>cls(n,'job-details'),roots[0]),seen=new Set(),result=[]
 need(cards.length>0&&cards.length<=100,'current role cards unavailable')
 for(const card of cards){
  const text=c=>{const nodes=doc.nodes(n=>cls(n,c),card);need(nodes.length===1,'role '+c+' changed');return doc.text(nodes[0])}
  const anchors=doc.nodes(n=>n.tag==='a'&&n.attrs.href,card);need(anchors.length===1&&doc.text(anchors[0])==='View Details','role detail control changed')
  const raw=anchors[0].attrs.href
  // Validate the raw route before URL normalization can erase traversal.
  need(/^\/careers\/open-positions\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(raw),'unqualified raw native detail path')
  const id=raw.split('/').at(-1);need(!seen.has(id),'duplicate native path identity');seen.add(id)
  const row={id,title:text('designation'),department:text('dept'),location:text('location'),experience:text('exp'),url:new URL(raw,entry).href}
  need(Object.values(row).every(v=>typeof v==='string'&&v.trim()),'incomplete listing fields');result.push(row)
 }
 return result
}
function detail(html,row){
 const doc=page(html,row.url,row.title),summaries=doc.nodes(n=>cls(n,'job-summary')),contents=doc.nodes(n=>cls(n,'current-opening-content'))
 need(summaries.length===1&&contents.length===1,'complete current role scope unavailable')
 const values=new Map()
 for(const field of doc.nodes(n=>cls(n,'job-summary-item'),summaries[0])){
  const labels=doc.nodes(n=>cls(n,'job-summary-label'),field),v=doc.nodes(n=>cls(n,'job-summary-value'),field)
  need(labels.length===1&&v.length===1,'role metadata shape changed');const label=doc.text(labels[0]);need(!values.has(label),'duplicate role metadata');values.set(label,doc.text(v[0]))
 }
 need(values.size===4&&values.get('JOB TITLE')===row.title&&values.get('DEPARTMENT')===row.department&&values.get('LOCATION')===row.location&&values.get('WORK EXPERIENCE')===row.experience,'full role metadata conflicts with listing')
 const controls=doc.nodes(n=>cls(n,'job-apply'),summaries[0]).flatMap(n=>doc.nodes(n=>n.tag==='a',n))
 need(controls.length===1&&controls[0].attrs.href===apply&&doc.text(controls[0])==='Apply Now'&&!Object.hasOwn(controls[0].attrs,'disabled')&&controls[0].attrs['aria-disabled']!=='true','role application binding changed')
 const sections=doc.nodes(n=>cls(n,'job-section'),contents[0]).map(section=>{
  const headings=doc.nodes(n=>n.tag==='h2',section),body=doc.nodes(n=>cls(n,'job-section-content'),section)
  need(headings.length===1&&body.length===1&&doc.text(body[0]),'full section content unavailable')
  return{heading:doc.text(headings[0]),body:doc.text(body[0])}
 })
 need(isDeepStrictEqual(sections.map(s=>s.heading),['About the Position','Technical and Professional Requirements','Job Responsibilities','Educational Requirements','Disclaimer']),'full authored section set changed')
 const description=sections.map(s=>s.heading+'\n'+s.body).join('\n\n')
 need(description.length>=300,'full role criteria unavailable')
 return{...row,sections,description,apply}
}
function qualification(row){
 const text=[row.title,row.location,...row.sections.map(s=>s.body)].join('\n').normalize('NFKC')
 if(/\b(?:this (?:position|role|job) is (?:closed|filled)|no longer accepting applications|applications (?:are )?closed)\b/i.test(text))return'authored-role-closed'
 for(const m of text.matchAll(/\b(?:work(?:place)?\s+country|job\s+country|country)\s*:\s*([^.;\r\n]*)/gi))if(!/^(?:India|IN)$/i.test(m[1].trim()))return'authored-country-contradiction'
 if(!cities.has(row.location))return'unqualified-office-country'
 return null
}
async function notify(callback,audit,signal){
 signal.throwIfAborted();if(!callback)return
 await new Promise((resolve,reject)=>{
  let ended=false;const finish=(fn,value)=>{if(ended)return;ended=true;signal.removeEventListener('abort',abort);fn(value)},abort=()=>finish(reject,signal.reason)
  signal.addEventListener('abort',abort,{once:true})
  Promise.resolve().then(()=>{signal.throwIfAborted();return callback(structuredClone(audit))}).then(v=>finish(resolve,v),e=>finish(reject,e))
 });signal.throwIfAborted()
}
export async function runCurrentCybagePublic(options={}){
 options.signal?.throwIfAborted();need(!options.fetchText&&!options.fetchPage&&!options.fetchJson,'native HTTP metadata required')
 const maxJobs=options.maxJobs??0,maxRequests=options.maxRequests??24
 need(Number.isSafeInteger(maxJobs)&&maxJobs>=0&&Number.isSafeInteger(maxRequests)&&maxRequests>0&&maxRequests<=128,'invalid caller limits')
 const permitted=new Set([entry]),denied=new Set(),fetchImpl=options.fetchImpl||globalThis.fetch
 const reader=createCorporateFeedReader('cybage',{signal:options.signal,sourceTimeoutMs:120000,maxRequests:Math.min(maxRequests,64),fetchImpl:async(url,init)=>{
  need(permitted.has(url)&&!denied.has(new URL(url).origin),'request outside current declared paths')
  const response=await fetchImpl(url,{...init,redirect:'manual'})
  if(init.signal.aborted){await disposeResponseBody(response,{bestEffort:true});init.signal.throwIfAborted()}
  if([401,403,429].includes(response.status)){denied.add(new URL(url).origin);await disposeResponseBody(response,{bestEffort:true});throw Object.assign(Error('Cybage public origin denied'),{status:response.status,abortRetries:true,softFailure:true,failureKind:'blocked_or_access_denied',sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
  if(response.status!==200||response.url!==url||!/^text\/html(?:;|$)/i.test(response.headers.get('content-type')||'')){await disposeResponseBody(response,{bestEffort:true});need(false,'response status, identity or MIME changed')}
  return response
 }})
 const opening=listing((await reader.readPage(entry)).html),details=[],failures=[]
 for(const row of opening){permitted.add(row.url);const first=detail((await reader.readPage(row.url)).html,row),closing=detail((await reader.readPage(row.url)).html,row);need(isDeepStrictEqual(first,closing),'closing full role criteria changed');details.push(first)}
 need(isDeepStrictEqual(opening,listing((await reader.readPage(entry)).html)),'closing configured role inventory changed')
 const stamp=(options.now||(()=>new Date().toISOString()))(),jobs=[]
 for(const row of details){
  const reason=qualification(row);if(reason){failures.push({id:row.id,reason,nativeRecord:row});continue}
  jobs.push({source:'cybage',company:'Cybage',companyDomain:'cybage.com',companyCareerPage:entry,atsPlatform:'official-company-careers-aspnet-apply',jobId:row.id,requisitionId:null,sourceJobIdType:'native-detail-path',title:row.title,department:row.department,location:row.location+', '+cities.get(row.location)+', India',city:row.location,state:cities.get(row.location),country:'India',sourceCountryEvidence:{method:'previously-supported-employer-office-city',nativeOffice:row.location,countryInferredFromCity:true},sourceUrl:row.url,applyUrl:apply,link:apply,experienceRequired:row.experience,employmentType:null,postingDate:null,closingDate:null,jobDescription:row.description,sourceDescription:row.description,sourceNativeListing:structuredClone(row),sourceDetailComplete:true,nativeRoleClosingReconciled:true,applicationValidationQualified:false,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,scrapedAt:stamp})
 }
 const omitted=maxJobs>0?Math.max(0,jobs.length-maxJobs):0;if(omitted)jobs.length=maxJobs
 const audit={source:'cybage',observedListingCount:opening.length,nativeOpeningRecords:opening,nativeRoleRecords:details,failures,jobLimitOmittedCount:omitted,closingMatches:true,receipts:reader.receipts,sourceScopeComplete:false,lifecycleCleanupAllowed:false,websiteJavaScriptExecuted:false,applicationSubmitted:false,companyGlobalTotal:null,companyIndiaTotal:null}
 attachSourceObservationEvidence(jobs,{source:'cybage',recordKind:'vacancy-rows',observedRecordCount:opening.length,observedVacancyCount:opening.length,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 await notify(options.onAudit,audit,reader.signal);options.signal?.throwIfAborted()
 return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:entry,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:reader.receipts.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:stamp,reason:'current-server-authored-cards-and-full-criteria-reconciled;reviewed-city-inference;company-and-client-scope-unverified'})
}
