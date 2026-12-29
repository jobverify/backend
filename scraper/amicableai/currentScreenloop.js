import{createHash}from'node:crypto'
import{setTimeout as delay}from'node:timers/promises'
import{disposeResponseBody,disposeResponseReader}from'../../scraper-support/shared/responseBodyDisposal.js'
import{readNativeDocument,activeHead,activeIframeSources,extractActiveDescription,decodeNativeEntities}from'../../scraper-support/utils/activeNativeHtml.js'
import{attachInventoryEvidence}from'../../scraper-support/utils/inventoryEvidence.js'
import{attachSourceObservationEvidence}from'../../scraper-support/utils/sourceObservationEvidence.js'
import{isHttpAccessChallenge}from'../../scraper-support/utils/fetch.js'
import{qualifyScreenloopClient}from'./clientContract.js'
import reviewed from'./reviewedPublicContract.json'with{type:'json'}
import reviewed20261113 from'./reviewedPublicContract20261113.json'with{type:'json'}
import reviewed20261121 from'./reviewedPublicClient20261121.json'with{type:'json'}
import reviewedFrameStyling from'./reviewedFrameStyling20261121.json'with{type:'json'}
import currentCollection from'./collectionProfile20261206.json'with{type:'json'}
import latestCollection from'./collectionProfile20261218.json'with{type:'json'}
import{nativeScriptPlan,currentStructuredRole}from'./currentPublicContract20261206.js'
import{currentCriteriaNodeQualified}from'./currentCriteria20261218.js'
export const HOME='https://amicable.io/',CAREERS='https://amicable.io/careers',BOARD='https://app.screenloop.com/careers/amicable'
const SOURCE='amicableai',COMPANY='amicable',hash=value=>createHash('sha256').update(value).digest('hex'),norm=value=>String(value??'').replace(/\s+/g,' ').trim(),equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const currentCollections=[currentCollection,latestCollection]
const need=(ok,why)=>{if(!ok)throw Error('amicable native: '+why)}
const one=(values,label)=>{need(values.length===1,'expected one active '+label);return values[0]}
const display=new Intl.DisplayNames(['en'],{type:'region'}),countries=new Map()
for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){const code=String.fromCharCode(a,b),name=display.of(code);if(name&&name!==code&&!['ZZ','EU','UN','XA','XB','QO'].includes(code)){countries.set(code.toLowerCase(),name);countries.set(name.toLowerCase(),name)}}
countries.set('united kingdom of great britain and northern ireland','United Kingdom')
const country=value=>typeof value==='string'?countries.get(norm(value).toLowerCase())||null:null
const company=value=>{need(value?.organizationId===474&&value.name==='amicable'&&value.subdomain==='amicable','native public employer identity changed');return{organizationId:value.organizationId,name:value.name,subdomain:value.subdomain}}
const publicScripts=html=>{const doc=readNativeDocument(html),root=doc.nodes(node=>node.tag==='root')[0],scripts=[];const visit=node=>{if(typeof node==='string'||node.tag==='template')return;if(node.tag==='script'){if(!Object.hasOwn(node.attrs,'nomodule')&&/^(?:|module|(?:text|application)\/(?:java|ecma)script)$/.test(node.attrs.type||''))scripts.push(node);return}node.children.forEach(visit)};visit(root);return scripts}
// Styles still load from hidden ancestors. The declared preload's exact
// onload assignment also makes it a stylesheet dependency; never execute it.
const corporateStyles=html=>{const doc=readNativeDocument(html),walk=node=>typeof node==='string'?[]:[node,...node.children.flatMap(walk)],nodes=doc.nodes(node=>node.tag==='root').flatMap(walk);return{inline:nodes.filter(node=>node.tag==='style').map(node=>hash(node.raw||'')),declarations:nodes.filter(node=>node.tag==='link'&&(decodeNativeEntities(node.attrs.rel||'').toLowerCase().split(/\s+/).includes('stylesheet')||decodeNativeEntities(node.attrs.as||'').trim().toLowerCase()==='style')).map(node=>node.attrs)}}
const framePath=html=>{const doc=readNativeDocument(html),parents=new Map(),frames=[];const visit=node=>{if(typeof node==='string'||node.tag==='template')return;if(node.tag==='iframe'&&node.attrs.src===BOARD)frames.push(node);for(const child of node.children||[])if(typeof child!=='string'){parents.set(child,node);visit(child)}};visit(doc.nodes(node=>node.tag==='root')[0]);let at=one(frames,'declared native frame');const path=[];for(;at;at=parents.get(at))path.push({tag:at.tag,attrs:Object.fromEntries(Object.entries(at.attrs).filter(([key])=>['class','id','style','hidden','inert','aria-hidden','width','height'].includes(key)))});return path}
const props=(html,component)=>{const doc=readNativeDocument(html),node=one(doc.nodes(node=>node.attrs['data-react-class']===component),'public component '+component);let value;try{value=JSON.parse(node.attrs['data-react-props'])}catch{throw Error('amicable native: invalid public React model')};company(value.companyInfo);return value}
const model=html=>{
 const value=props(html,'applicant_tracking/Careers/CareersPage')
 need((value.internal===undefined||value.internal===false)&&(value.secureId==null||value.secureId===''),'internal or secured board is not the public employer inventory')
 need(!Object.keys(value).some(key=>/next|hasmore|total|pagination|continuation/i.test(key)),'unsupported public inventory continuation')
 need(Array.isArray(value.jobPosts)&&value.jobPosts.length<=1000,'invalid public jobPosts array')
 const ids=new Set(),rows=value.jobPosts.map(row=>{need(Number.isSafeInteger(row.id)&&row.id>0&&!ids.has(row.id)&&norm(row.name)&&row.location&&row.job,'invalid or duplicate native posting identity');ids.add(row.id);need(row.signedId==null,'signed posting path is not the reviewed numeric public path');need(Number.isSafeInteger(row.job.id)&&row.job.name===row.name,'native job/post title binding changed');return structuredClone(row)})
 return rows
}
const projection=rows=>rows.map(row=>({id:row.id,name:row.name,job:row.job,location:Object.fromEntries(Object.entries(row.location).filter(([key])=>!['jobsCount','updatedAt'].includes(key)))})).sort((a,b)=>a.id-b.id)
const geographicExtras=row=>Object.keys(row).filter(key=>!['id','name','location','job'].includes(key)&&/countr|location|workplace|address/i.test(key)).length>0
const visibleAuthoredCriteria=(html,current)=>{
 // These are the complete inline typography declarations in the reviewed public criteria.
 // Every original fragment and ancestor must qualify; remaining visible text is insufficient.
 const typography=style=>style.split(';').every(value=>!value.trim()||/^(?:white-space\s*:\s*pre-wrap|text-align\s*:\s*(?:left|start|justify))\s*$/i.test(value.trim()))
 const doc=readNativeDocument(html),visible=node=>typeof node==='string'||(!node.inert&&!Object.hasOwn(node,'raw')&&typography(node.attrs.style||'')&&(current?.frame.id!==latestCollection.frame.id||currentCriteriaNodeQualified(node))&&node.children.every(visible))
 return visible(doc.nodes(node=>node.tag==='root')[0])
}
function detail(html,row,current=null,now=new Date()){
 if(current)need(equal(nativeScriptPlan(html),current.nativeScriptPlans.detail),'current public detail script declarations changed')
 const value=props(html,'applicant_tracking/Jobs/JobPostPage'),native=value.previewJobPost
 need(value.secureId==null||value.secureId==='','secured detail is not the reviewed public posting')
 need(value.previewMode===false&&native?.jobPostId===row.id&&native.name===row.name&&native.status==='published','public detail identity/title/publication changed')
 need(native.location===row.location.name,'public listing/detail workplace label conflict')
 const description=value.jobPostHtmlString,text=extractActiveDescription(description)
 need(typeof description==='string'&&text&&text.length>=250&&visibleAuthoredCriteria(description,current),'full visible authored public role criteria unavailable')
 const structured=current?currentStructuredRole(html,row,description,now):null
 const raw=[row.location.countryCode,row.location.country,native.locationCountry,...(structured?.countries??[])],present=raw.filter(value=>value!==null&&value!==undefined&&value!==''),resolved=present.map(country),unique=[...new Set(resolved.filter(Boolean))]
 const unknown=resolved.some(value=>!value)||unique.length!==1||geographicExtras(row)||geographicExtras(row.job)||Object.keys(row.location).some(key=>!['id','name','address','jobsCount','updatedAt','country','countryCode','state','stateCode','timezone','city','importedId','importedProvider'].includes(key)&&/countr|location|workplace|address/i.test(key))
 const resolvedCountry=unknown?null:unique[0],sourceUrl=BOARD+'/job_posts/'+row.id+'?tab=overview'
 return{source:SOURCE,company:COMPANY,jobId:String(row.id),requisitionId:null,title:row.name,sourceUrl,detailUrl:sourceUrl,applyUrl:sourceUrl,companyCareerPage:CAREERS,companyDomain:'amicable.io',atsPlatform:'screenloop',country:resolvedCountry,city:typeof row.location.city==='string'?row.location.city:null,state:null,location:row.location.name,jobDescription:description,sourceDescription:description,postingDate:structured?.postingDate??null,sourcePostingDate:structured?.sourcePostingDate??null,sourcePostingDateUnavailable:!structured?.postingDate,...(structured?{validThrough:structured.validThrough,sourceNativeStructuredRole:structured.structured}:{}),sourceNativeLocation:structuredClone(row.location),sourceNativeJobId:row.job.id,sourceNativePreviewJobPost:{name:native.name,department:native.department,location:native.location,locationCountry:native.locationCountry,locationType:native.locationType,employmentType:native.employmentType,jobPostId:native.jobPostId,status:native.status,salary:native.salary},sourceNativeCountryFields:raw,sourceCountryScopeUnresolved:unknown,sourceDetailComplete:true,sourceCurrentNativeRoleQualified:!unknown,sourceCompanyScope:'configured amicable.io declared Screenloop employer board; historical catalog label is not a separate legal-employer assertion',sourceScopeComplete:false,lifecycleCleanupAllowed:false}
}
export async function runCurrentAmicable(options={}){
 options.signal?.throwIfAborted()
 need(options.maxJobs===undefined||(Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0),'maxJobs must be a non-negative safe integer')
 const timeoutMs=Number.isSafeInteger(options.timeoutMs)&&options.timeoutMs>0?options.timeoutMs:300000,sourceDeadline=performance.now()+timeoutMs,signal=AbortSignal.any([AbortSignal.timeout(timeoutMs),...(options.signal?[options.signal]:[])])
 const timeoutFailure=why=>Object.assign(Error('amicable native: '+why),{name:'TimeoutError',publicReadFailure:true,abortRetries:true})
 const checkpoint=request=>{
  options.signal?.throwIfAborted();signal.throwIfAborted()
  if(performance.now()>=sourceDeadline)throw timeoutFailure('source deadline exceeded')
  if(request&&(request.signal.aborted||performance.now()>=request.deadline))throw request.timeoutReason
 }
 const wait=(promise,request=null,disposeLate=null,checkResolved=true)=>new Promise((resolve,reject)=>{
  const active=request?.signal??signal;let done=false
  const cleanup=value=>{if(disposeLate)try{void Promise.resolve(disposeLate(value)).catch(()=>{})}catch{}}
  const finish=(fn,value)=>{if(done)return;done=true;active.removeEventListener('abort',abort);fn(value)}
  const abort=()=>{try{checkpoint(request);finish(reject,active.reason)}catch(error){finish(reject,error)}}
  active.addEventListener('abort',abort,{once:true})
  Promise.resolve(promise).then(value=>{
   if(done){cleanup(value);return}
   try{if(checkResolved)checkpoint(request);else options.signal?.throwIfAborted();finish(resolve,value)}catch(error){cleanup(value);finish(reject,error)}
  },error=>{try{checkpoint(request);finish(reject,error)}catch(reason){finish(reject,reason)}})
  try{checkpoint(request)}catch(error){finish(reject,error)}
 })
 const responses=[],contracts=new Map(),failures=[],observed=new Map(),firstDetails=new Map()
 let corporateStylingDeployment=null,selectedCollection=null,qualifiedCurrentClient=false,totalBytes=0
 const priorRequests=new Map(),nativeFetch=options.fetchImpl??globalThis.fetch
 const interval=options.requestIntervalMs??1000
 need(Number.isSafeInteger(interval)&&interval>=0&&(interval>=1000||options.fetchPage||options.fetchImpl),'invalid public request interval')
 const publicFailure=(why,status)=>Object.assign(Error('amicable native: '+why),{publicReadFailure:true,...(status===undefined?{}:{status,abortRetries:[401,403,429,451].includes(status)})})
 const challengeFailure=(url,status)=>Object.assign(publicFailure('public access challenge',status),{
  requestedUrl:url,httpStatus:status,accessChallenge:true,abortRetries:true,softFailure:true,
  upstreamOutage:true,failureKind:'blocked_or_access_denied',lifecycleCleanupAllowed:false,sourceScopeComplete:false,
 })
 const read=async url=>{
  checkpoint();if(responses.length>=80)throw publicFailure('public request limit exceeded')
  const requestedAt=new Date().toISOString(),request={deadline:performance.now()+30000,signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),timeoutReason:timeoutFailure('public request deadline exceeded')}
  let page
  if(options.fetchPage){
   page=await wait(Promise.resolve().then(()=>{checkpoint(request);return options.fetchPage(url,{signal:request.signal,headers:{Accept:'text/html,application/javascript,text/css;q=0.9,*/*;q=0.8'}})}),request,value=>disposeResponseBody(value,{bestEffort:true}),false)
   // Status is authoritative even when the custom page's body is unreadable.
   const challenged=page&&isHttpAccessChallenge(page)
   if(challenged||page?.status!==200){try{await disposeResponseBody(page,{bestEffort:true})}catch{}options.signal?.throwIfAborted();throw challenged?challengeFailure(url,page.status):publicFailure('public HTTP '+page?.status+'; stopped without retry',page?.status)}
  }else{
   const origin=new URL(url).origin,remaining=interval-(Date.now()-(priorRequests.get(origin)??0))
   if(remaining>0)await wait(delay(remaining,undefined,{signal:request.signal}),request);checkpoint(request);priorRequests.set(origin,Date.now())
   // Receive first, then classify the authentic status before touching the
   // body. Late responses remain owned and disposed after caller cancellation.
   const response=await wait(Promise.resolve().then(()=>{checkpoint(request);return nativeFetch(url,{method:'GET',credentials:'omit',signal:request.signal,redirect:'manual',headers:{'User-Agent':'Mozilla/5.0',Accept:'text/html,application/javascript,text/css;q=0.9,*/*;q=0.8'}})}),request,value=>disposeResponseBody(value,{bestEffort:true}),false)
   const chunks=[];let reader,bytes=0,finished=false
   try{
    const challenged=isHttpAccessChallenge(response)
    if(challenged||response.status!==200){
     const failure=challenged?challengeFailure(url,response.status):publicFailure('public HTTP '+response.status+'; stopped without retry',response.status)
     try{failure.publicResponse={requestedUrl:url,status:response.status,responseUrl:response.url,headers:Object.fromEntries(response.headers)}}catch{}
     throw failure
    }
    checkpoint(request)
    if(response.url!==url)throw publicFailure('public final URL identity changed')
    const mime=response.headers.get('content-type')??'',expected=url.endsWith('.css')?/text\/css/i:url.endsWith('.js')?/(?:text|application)\/(?:java|ecma)script/i:/text\/html|application\/xhtml\+xml/i
    if(!expected.test(mime))throw publicFailure('public response MIME changed')
    reader=response.body?.getReader()
    if(!reader)throw publicFailure('public response stream missing')
    for(;;){checkpoint(request);const part=await wait(Promise.resolve().then(()=>{checkpoint(request);return reader.read()}),request);checkpoint(request);if(part.done){finished=true;break}bytes+=part.value.byteLength;if(bytes>16000000||totalBytes+bytes>48000000)throw publicFailure('public response body limit exceeded');chunks.push(Buffer.from(part.value))}
    page={status:response.status,url:response.url,html:Buffer.concat(chunks,bytes).toString('utf8')};checkpoint(request)
   }finally{
    if(reader){if(!finished)try{await disposeResponseReader(reader,{bestEffort:true,signal:options.signal})}catch{}try{reader.releaseLock()}catch{}}
    else try{await disposeResponseBody(response,{bestEffort:true,signal:options.signal})}catch{}
    options.signal?.throwIfAborted()
   }
  }
  checkpoint(request);if(page?.status!==200)throw publicFailure('public HTTP '+page?.status+'; stopped without retry',page?.status)
  if(page.url!==url)throw publicFailure('public final URL identity changed')
  const body=page.html??page.body??page.text;need(typeof body==='string'&&Buffer.byteLength(body)<=16000000,'invalid or oversized native response')
  if(/\/cdn-cgi\/challenge-platform\/|window\._cf_chl_opt\s*=/i.test(body)
    && activeHead(body).titles.some(title=>/^(?:just a moment(?:\.{3}|…)?|verify you are human)$/i.test(title.trim()))) {
   throw challengeFailure(url,page.status)
  }
  totalBytes+=Buffer.byteLength(body);if(totalBytes>48000000)throw publicFailure('public collection byte limit exceeded')
  responses.push({url,finalUrl:page.url,status:page.status,sha256:hash(body),bytes:Buffer.byteLength(body),requestedAt,completedAt:new Date().toISOString()})
  if(options.onResponse)await wait(Promise.resolve().then(()=>{checkpoint(request);return options.onResponse({url,finalUrl:page.url,status:page.status,body,...responses.at(-1)})}),request)
  checkpoint(request)
  return body
 }
 const context=async()=>{
  const home=await read(HOME),homeDoc=readNativeDocument(home);need(activeHead(home).titles.some(title=>/^amicable\s*\|/i.test(title))&&homeDoc.nodes(node=>node.tag==='a'&&new URL(node.attrs.href||'',HOME).href===CAREERS&&homeDoc.text(node)==='Careers').length>0,'current employer homepage/careers handoff changed')
  const html=await read(CAREERS),doc=readNativeDocument(html);need(activeHead(html).titles.includes('Careers: explore our vacancies | amicable')&&doc.nodes(node=>node.tag==='section'&&node.attrs.id==='explore-vacancies').length===1&&activeIframeSources(html).includes(BOARD),'current active careers native handoff changed')
  const styling=corporateStyles(html),frameContract=[...reviewedFrameStyling.deployments,...currentCollections.map(collection=>collection.frame)].find(contract=>equal(styling.declarations,contract.corporateStyleDeclarations))
  need(frameContract&&equal(framePath(html),frameContract.corporateFramePath),'current native frame CSS visibility path changed')
  need(equal(styling.inline,frameContract.corporateInlineCss),'public frame visibility context changed')
  need(corporateStylingDeployment===null||corporateStylingDeployment===frameContract.id,'corporate styling deployment changed during closing');corporateStylingDeployment=frameContract.id
  for(const asset of frameContract.corporateFrameCss)need(hash(await read(asset.url))===asset.sha256,'public frame CSS visibility contract changed')
  const board=await read(BOARD),rows=model(board),head=activeHead(board);need(head.metas.some(meta=>meta.property==='og:url'&&meta.content===BOARD),'native board canonical identity changed')
  const current=currentCollections.find(collection=>collection.frame.id===corporateStylingDeployment)
  if(current)need(equal(nativeScriptPlan(board),current.nativeScriptPlans.board),'current public board script declarations changed')
  const clientContracts=[reviewed,reviewed20261113,reviewed20261121,...currentCollections.map(collection=>collection.client)],script=one(publicScripts(board).filter(node=>clientContracts.some(contract=>contract.client===node.attrs.src)),'published public executable client'),source=await read(script.attrs.src),digest=hash(source),clientContract=clientContracts.find(contract=>contract.client===script.attrs.src)
  if(current)need(digest===current.client.originalClientSHA256,'current public client bytes changed')
  if(!contracts.has(digest))contracts.set(digest,qualifyScreenloopClient(source,clientContract))
  if(current){need(hash(await read(current.auxiliaryClient.url))===current.auxiliaryClient.sha256,'current auxiliary public client changed');selectedCollection=current;qualifiedCurrentClient=true}
  return rows
 }
 const observe=async(rows,phase)=>{for(const row of rows){checkpoint();try{const job=detail(await read(BOARD+'/job_posts/'+row.id+'?tab=overview'),row,selectedCollection,options.now?.()??new Date());checkpoint();observed.set(row.id,job);if(job.sourceCountryScopeUnresolved)failures.push({stage:'country',id:row.id,phase,reason:'unknown or conflicting native listing/detail country',rawFields:job.sourceNativeCountryFields});if(phase==='opening')firstDetails.set(row.id,job);else if(!equal(firstDetails.get(row.id),job))failures.push({stage:'detail-closing',id:row.id,phase,reason:'closing full public criteria/identity/country changed'})}catch(error){options.signal?.throwIfAborted();if(error?.publicReadFailure)throw error;checkpoint();if(/public HTTP|public final URL/.test(error.message))throw error;failures.push({stage:'detail',id:row.id,phase,reason:error.message})}}}
 checkpoint();const opening=await context();checkpoint();await observe(opening,'opening');const closingBeforeDetails=await context();checkpoint();await observe(closingBeforeDetails,'closing');const finalBoard=await read(BOARD);checkpoint()
 if(qualifiedCurrentClient)need(equal(nativeScriptPlan(finalBoard),selectedCollection.nativeScriptPlans.board),'final public board script declarations changed')
 need(activeHead(finalBoard).metas.some(meta=>meta.property==='og:url'&&meta.content===BOARD),'final native board canonical identity changed')
 const closing=model(finalBoard),closingInventoryMatches=equal(projection(opening),projection(closingBeforeDetails))&&equal(projection(opening),projection(closing))
 if(!closingInventoryMatches)failures.push({stage:'final-membership',reason:'current public inventory changed after closing full detail reads'})
 const active=new Map(closing.map(row=>[row.id,row])),nonVacancyRecords=[...observed.values()].filter(job=>/^join our talent pool$/i.test(norm(job.title))),bad=new Set(failures.filter(row=>row.id).map(row=>row.id))
 let jobs=[...observed.values()].filter(job=>{const id=Number(job.jobId),first=opening.find(row=>row.id===id),last=active.get(id);return job.country==='India'&&job.sourceCurrentNativeRoleQualified&&!bad.has(id)&&!nonVacancyRecords.includes(job)&&first&&last&&equal(projection([first]),projection([last]))})
 const limit=Number.isSafeInteger(options.maxJobs)&&options.maxJobs>0?options.maxJobs:null,limited=Boolean(limit&&jobs.length>limit);if(limit)jobs=jobs.slice(0,limit)
 const complete=closingInventoryMatches&&failures.length===0&&!limited,sourceScopeComplete=complete&&qualifiedCurrentClient,stamp=new Date(options.now?.()??Date.now()).toISOString(),evidence={status:complete?'complete-inventory':'coverage-gap',surface:BOARD,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:sourceScopeComplete,pagesFetched:responses.length,reportedTotal:opening.length,indiaFacetCount:complete?jobs.length:null,verifiedAt:stamp,reason:'Current corporate-declared Screenloop complete jobPosts with bound public inventory/pagination components, same-ID full public criteria and final membership after closing details; unresolved fields retained; declared-board scope only.'}
 if(sourceScopeComplete)for(const job of observed.values()){job.sourceScopeComplete=true;job.lifecycleCleanupAllowed=true}
 attachInventoryEvidence(jobs,evidence);if(!complete)attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'mixed',observedRecordCount:opening.length,observedVacancyCount:opening.length-nonVacancyRecords.length,sourceScopeComplete:false})
 const audit={source:SOURCE,nativeCompany:COMPANY,legacyCatalogLabel:'Amicable AI',corporateStylingDeployment,allDeclaredStylesheetDependenciesQualified:true,sourceDeclaredBoardScopeComplete:complete,sourceScopeComplete,sourceCompanyWideScopeComplete:false,sourceLifecycleCleanupVerified:sourceScopeComplete,lifecycleCleanupAllowed:sourceScopeComplete,opening:projection(opening),closingBeforeDetails:projection(closingBeforeDetails),closing:projection(closing),closingInventoryMatches,finalInventoryReadAfterDetails:true,observedDetails:[...observed.values()],nonVacancyRecords:nonVacancyRecords.map(job=>({id:job.jobId,title:job.title,reason:'explicit Join our Talent Pool public record, not a specific vacancy'})),failures,limited,responses,publicClientContracts:[...contracts.values()],privateApplicationRequests:0,inventoryEvidence:evidence}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 checkpoint();if(options.onAudit)await wait(Promise.resolve().then(()=>{checkpoint();return options.onAudit(audit)}));checkpoint();return jobs
}
