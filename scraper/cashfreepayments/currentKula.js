import {createHash} from 'node:crypto'
import {activeHead,activeIframeSources,activeScripts,extractActiveDescription,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {extractKulaNativeJobs,resolveKulaJobDescriptions} from '../../scraper-support/utils/kulaFlight.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'
import {corporateRoleDeclarations,reviewCashfreeNavigation,reviewCashfreeSales,readCashfreeLinkedRole,qualifyCashfreeRenderer,CASHFREE_SALES,CASHFREE_CORPORATE_ANIMATION,CASHFREE_CORPORATE_ANIMATION_SHA256} from './configuredScope20261206.js'

export const CASHFREE_CAREERS='https://www.cashfree.com/careers/'
export const CASHFREE_BOARD='https://careers.kula.ai/cashfree?jobs=true'
const LEGAL_COMPANY='Cashfree Payments India Private Limited',ACCOUNT_ID=1291
const clean=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const check=(ok,message)=>{if(!ok)throw Error('Cashfree native Kula: '+message)}
const canonical=value=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item)
const corporate=html=>{
 const document=readNativeDocument(html)
 const head=activeHead(html),links=document.nodes(node=>node.tag==='link'&&node.attrs.rel==='canonical')
 // The publisher uses this complete, reviewed shadow-root program and may
 // also embed the same account board. Do not execute the program or accept a
 // matching URL substring, a foreign frame, or duplicate frame declarations.
 // Its generated links delegate to the same Cashfree Kula account; its stale
 // role set is reconciled separately rather than treated as native vacancies.
 if(head.titles.length===1&&head.titles[0]==='Careers'){
  check(links.length===1&&['https://www.cashfree.com/careers',CASHFREE_CAREERS].includes(links[0].attrs.href),'official careers canonical identity changed')
  check(document.nodes(node=>node.attrs.id==='cfj').length===1
   &&document.nodes(node=>node.tag==='img'&&node.attrs.alt==='Cashfree').length>0,'current visible corporate Kula delegation host missing')
  const programs=activeScripts(html).filter(raw=>/careers\.kula\.ai/.test(raw)),frames=activeIframeSources(html)
  check(programs.length===1&&createHash('sha256').update(programs[0]).digest('hex')==='4ce78acddedd92f93decede0ba7f6589cdce68648573c6481f16a39c4b739e1e'
   &&frames.length<=1&&frames.every(url=>url===CASHFREE_BOARD),'unreviewed current corporate Kula handoff contract')
  const roles=corporateRoleDeclarations(programs[0])
  return{roles,ids:roles.map(row=>row.id),navigation:reviewCashfreeNavigation(html,CASHFREE_CAREERS,roles.map(row=>row.url))}
 }
 check(activeHead(html).titles.some(title=>/Career/i.test(title)&&/Cashfree Payments/.test(title)),'official careers employer identity changed')
 check(links.length===1&&links[0].attrs.href===CASHFREE_CAREERS,'official careers canonical identity changed')
 const frames=activeIframeSources(html)
 check(frames.filter(url=>url===CASHFREE_BOARD).length===1&&frames.filter(url=>/careers\.kula\.ai/.test(url)).every(url=>url===CASHFREE_BOARD),'current official Cashfree-to-Kula handoff is missing')
 return{roles:[],ids:null,navigation:reviewCashfreeNavigation(html,CASHFREE_CAREERS)}
}
const rowsValid=rows=>{
 check(Array.isArray(rows)&&rows.length<=5000,'native inventory shape or size invalid')
 check(rows.every(row=>Number.isSafeInteger(row?.id)&&row.id>0&&clean(row.title))&&new Set(rows.map(row=>row.id)).size===rows.length,'native posting identity missing or repeated')
 check(rows.every(row=>row.account_id===ACCOUNT_ID),'native employer account identity does not match Cashfree')
 check(rows.every(row=>row.listed===true&&row.is_confidential===false&&row.on_career_page===true&&['external','internal_and_external'].includes(row.kind)),'native public listing flags conflict')
 return rows
}
const board=html=>{
 const document=readNativeDocument(html),head=activeHead(html)
 check(head.metas.some(meta=>meta.name==='application-name'&&meta.content===LEGAL_COMPANY)
  &&head.metas.some(meta=>meta.property==='og:site_name'&&meta.content===LEGAL_COMPANY),'native board employer identity changed')
 const links=document.nodes(node=>node.tag==='link'&&node.attrs.rel==='canonical')
 check(links.length===1&&links[0].attrs.href==='https://careers.kula.ai/cashfree','native board canonical identity changed')
 const frames=activeScripts(html).map(raw=>'<script>'+raw+'</script>').join('')
 const rows=rowsValid(resolveKulaJobDescriptions(frames,extractKulaNativeJobs(frames,{accountName:'cashfree'})))
 const urls=new Map()
 for(const anchor of document.nodes(node=>node.tag==='a'&&/^\/cashfree\/[1-9]\d*-[a-z0-9-]+\?jobs=true$/.test(node.attrs.href||''))){
  const id=Number(anchor.attrs.href.match(/^\/cashfree\/(\d+)-/)[1]),url=new URL(anchor.attrs.href,CASHFREE_BOARD).href
  check(!urls.has(id)||urls.get(id)===url,'native same-posting public URLs conflict');urls.set(id,url)
 }
 check(urls.size===rows.length&&rows.every(row=>urls.has(row.id)),'native public role links and rendered account inventory do not reconcile')
 return{rows,urls,navigation:reviewCashfreeNavigation(html,CASHFREE_BOARD,[...urls.values()])}
}
const model=row=>canonical({id:row.id,account_id:row.account_id,title:row.title,listed:row.listed,kind:row.kind,is_confidential:row.is_confidential,on_career_page:row.on_career_page,
 launch_at:row.launch_at,end_at:row.end_at,ats_job:row.ats_job})
const regions=new Intl.DisplayNames(['en'],{type:'region',fallback:'none'})
const countryOf=office=>{
 const code=office?.country_code,name=clean(office?.country)
 if(!/^[A-Z]{2}$/.test(code||'')||['ZZ','XA','XB','UN','EU','EZ','QO'].includes(code))return null
 const country=regions.of(code);return country&&country===name?country:null
}
const nativeDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&Number.isFinite(Date.parse(value))?value:null
const detail=(row,url)=>{
 const value=row.ats_job,description=extractActiveDescription(value?.job_description)
 check(description?.length>=300,'full native public role criteria missing or incomplete')
 check(Array.isArray(value?.offices)&&value.offices.length>0,'native worksite inventory missing')
 const countries=value.offices.map(countryOf),country=countries.every(Boolean)&&new Set(countries).size===1?countries[0]:null
 check(row.launch_at==null||nativeDate(row.launch_at),'native publication date malformed')
 check(row.end_at==null||nativeDate(row.end_at),'native closing date malformed')
 const offices=country==='India'?value.offices.filter(office=>office.country_code==='IN'):value.offices
 const places=offices.map(office=>clean(office.location)).filter(Boolean)
 return{source:'cashfreepayments',company:'Cashfree Payments',atsPlatform:'kula',jobId:String(row.id),requisitionId:null,title:clean(row.title),
  department:clean(value.ats_department?.name)||null,country,location:places.join('; ')||null,city:offices.length===1?clean(offices[0].city)||null:null,
  state:offices.length===1?clean(offices[0].state)||null:null,sourceUrl:url,applyUrl:url,link:url,companyCareerPage:CASHFREE_CAREERS,
  employmentType:clean(value.work_type_name)||null,remoteStatus:({office:'On-site',remote:'Remote',hybrid:'Hybrid'})[value.workplace]||null,
  experienceRequired:null,minimumQualification:null,preferredQualification:null,requiredSkills:[],postingDate:row.launch_at||null,closingDate:row.end_at||null,
  jobDescription:description,sourceDescription:description,sourceNativeDescriptionHTML:value.job_description,sourceNativeAccountId:row.account_id,
  sourceNativeRecord:structuredClone(row),sourceCountryEvidence:country?'Explicit native same-ID worksite country_code and country agree.':null,
  sourceDetailComplete:true,sourceDetailStatus:'complete',sourceNativeCountry:country,sourceCountryInferred:false,sourceListingComplete:false,sourceCompanyWideScopeComplete:false}
}

export async function runCurrentCashfree(options={}){
 const timeout=Number.isSafeInteger(options.timeoutMs)&&options.timeoutMs>0?options.timeoutMs:120000
 const signal=AbortSignal.any([AbortSignal.timeout(timeout),...(options.signal?[options.signal]:[])])
 check(options.maxJobs==null||Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0,'invalid result cap')
 const wait=value=>new Promise((resolve,reject)=>{let done=false;const finish=(fn,result)=>{if(done)return;done=true;signal.removeEventListener('abort',abort);fn(result)},abort=()=>finish(reject,signal.reason);signal.addEventListener('abort',abort,{once:true});Promise.resolve(value).then(value=>finish(resolve,value),error=>finish(reject,error));if(signal.aborted)abort()})
 let requests=0
 const receipts=[]
 const readPage=async(url,{json=false,allowMissing=false}={})=>{
  url=new URL(url).href
  signal.throwIfAborted();requests++
  const page=await wait(Promise.resolve().then(async()=>{
   if(options.fetchPage)return options.fetchPage(url,{signal})
   const requestSignal=AbortSignal.any([signal,AbortSignal.timeout(25000)]),response=await(options.fetchImpl??options.fetch??fetch)(url,{method:'GET',signal:requestSignal,redirect:'manual',credentials:'omit',headers:{'User-Agent':'Mozilla/5.0',Accept:json?'application/json':url.endsWith('.js')?'text/javascript':'text/html'}})
   const html=await response.text();requestSignal.throwIfAborted();return{status:response.status,url:response.url,headers:response.headers,html}
  }))
  signal.throwIfAborted()
  check(page&&Number.isSafeInteger(page.status),'Invalid public response status')
  const response={status:page.status,url:page.url??url,headers:new Headers(page.headers??{})}
  const bodyChallenge=/<title>\s*(?:Just a moment|Access Denied|Attention Required)|\/sitecaptcha\.html/i.test((page.html??'')+' '+(response.headers.get('location')??''))
  if(bodyChallenge)throw Object.assign(Error('Cashfree public access challenge at '+url),{httpStatus:page.status,status:page.status,requestedUrl:url,responseUrl:response.url,accessChallenge:true,abortRetries:true,failureKind:'blocked_or_access_denied',sourceScopeComplete:false,lifecycleCleanupAllowed:false})
  if(!(allowMissing&&page.status===404&&response.url===url&&!isHttpAccessChallenge(response)))await requireNativeHttpResponse(response,url,{context:'Cashfree native read',signal,callerSignal:options.signal??null})
  check(typeof page.html==='string'&&Buffer.byteLength(page.html)<=10000000,'invalid or oversized public response')
  receipts.push({url,status:page.status,sha256:createHash('sha256').update(page.html).digest('hex'),observedAt:new Date().toISOString()})
  return{...page,url:response.url}
 }
 const read=async(url,json=false)=>{
  const page=await readPage(url,{json});if(!json)return page.html
  let payload;try{payload=JSON.parse(page.html)}catch{throw Error('Cashfree native Kula: invalid public JSON')};return payload
 }
 const apiURL=page=>'https://careers.kula.ai/api/internal/ats_job_posts?accountName=cashfree&page='+page+'&type=ats_job_post.index&items=99'
 const inventory=async()=>{
  let meta=null;const rows=[]
  for(let page=1;page<=(meta?.pages||1);page++){
   const payload=await read(apiURL(page),true),current=payload?.meta
   check(Array.isArray(payload?.data)&&Array.isArray(payload.errors)&&payload.errors.length===0&&Number.isSafeInteger(current?.count)&&current.count>=0&&current.count<=5000
    &&current.page===page&&current.items===99&&current.pages===Math.ceil(current.count/99),'native API count, pagination or error contract changed')
   check(!meta||meta.count===current.count&&meta.pages===current.pages,'native inventory totals changed during pagination');meta=current
   check(payload.data.length===Math.min(99,Math.max(0,current.count-(page-1)*99)),'native page inventory and total count do not reconcile')
   rows.push(...payload.data)
  }
  rowsValid(rows);check(rows.length===meta.count,'native complete inventory count mismatch');return{rows,total:meta.count,pages:meta.pages}
 }
 // The publisher moved its visual careers animations to this declared asset.
 // Its reviewed bytes change presentation only; the separately pinned Kula
 // delegation remains the authority for recruiting navigation and role models.
 const readCorporate=async()=>{
  const html=await read(CASHFREE_CAREERS)
  const parsed=corporate(html)
  const declared=readNativeDocument(html).nodes(node=>node.tag==='script'&&node.attrs.src===CASHFREE_CORPORATE_ANIMATION)
  check(declared.length<=1,'duplicate corporate animation declaration')
  if(declared.length)check(createHash('sha256').update(await read(CASHFREE_CORPORATE_ANIMATION)).digest('hex')===CASHFREE_CORPORATE_ANIMATION_SHA256,'corporate animation bytes changed')
  return parsed
 }
 const openingCorporate=await readCorporate(),corporateDeclaredRoleIds=openingCorporate.ids
 const openingBoard=board(await read(CASHFREE_BOARD)),opening=await inventory(),nativeByID=new Map(openingBoard.rows.map(row=>[row.id,row]))
 check(opening.rows.length===openingBoard.rows.length&&opening.rows.every(row=>nativeByID.has(row.id)),'rendered and API complete inventory identities differ')
 const failures=[],observedDetails=[],candidates=new Map()
 for(const row of opening.rows){try{
  const job=detail(row,openingBoard.urls.get(row.id));observedDetails.push(job)
  check(job.country,'native role country missing or conflicting')
  check(model(row)===model(nativeByID.get(row.id)),'native rendered and API role criteria or publication model conflict')
  candidates.set(row.id,job)
 }catch(error){failures.push({stage:'native-detail',nativeJobId:String(row.id),message:error.message})}}
 const corporateOnly=openingCorporate.roles.filter(row=>!nativeByID.has(row.id)),linkedOpening=new Map(),corporateExclusions=[]
 const rendererProofs=new Map()
 let rendererEvidence=null,salesEvidence=null
 const qualifyLinkedRenderer=async linked=>{
  if(linked.renderer&&!rendererProofs.has(linked.renderer)){
   const proof=qualifyCashfreeRenderer(await read(linked.renderer),linked.renderer)
   rendererProofs.set(linked.renderer,proof)
   rendererEvidence??=proof
  }
 }
 const retainFailure=(stage,role,error)=>{
  if(error.failureKind==='blocked_or_access_denied'||error.accessChallenge||[401,403,429].includes(error.httpStatus??error.status)||signal.aborted)throw error
  failures.push({stage,nativeJobId:String(role?.id??''),message:error.message})
 }
 for(const role of corporateOnly){try{
  const linked=readCashfreeLinkedRole(await readPage(role.url,{allowMissing:true}),role)
  await qualifyLinkedRenderer(linked)
  linkedOpening.set(role.id,linked)
 }catch(error){retainFailure('corporate-linked-role',role,error)}}
 if(openingCorporate.navigation.includes(CASHFREE_SALES)){try{salesEvidence=reviewCashfreeSales(await read(CASHFREE_SALES))}catch(error){retainFailure('corporate-sales-navigation',null,error)}}
 for(const role of corporateOnly){if(!linkedOpening.has(role.id))continue;try{
  const linked=readCashfreeLinkedRole(await readPage(role.url,{allowMissing:true}),role),openingLinked=linkedOpening.get(role.id)
  await qualifyLinkedRenderer(linked)
  check(canonical(linked)===canonical(openingLinked),'corporate-linked publication/criteria changed at closing')
  const{model:_model,renderer:_renderer,...exclusion}=linked
  corporateExclusions.push({...exclusion,openingClosingMatch:true})
 }catch(error){retainFailure('corporate-closing-role',role,error)}}
 // Final authoritative membership follows every selected linked-role closing
 // read. The corporate list may retain stale links, but each absent ID must
 // have its own stable, current exclusion proof before scope is complete.
 const closingCorporate=await readCorporate(),closingCorporateIds=closingCorporate.ids,closingBoard=board(await read(CASHFREE_BOARD)),closing=await inventory()
 const closingByID=new Map(closing.rows.map(row=>[row.id,row])),closingNativeByID=new Map(closingBoard.rows.map(row=>[row.id,row]))
 const models=rows=>canonical([...rows].sort((a,b)=>a.id-b.id).map(row=>({id:row.id,model:model(row)})))
 const stable=models(opening.rows)===models(closing.rows)&&models(openingBoard.rows)===models(closingBoard.rows)
  &&canonical([...openingBoard.urls])===canonical([...closingBoard.urls])
 const qualified=[]
 for(const row of opening.rows){const job=candidates.get(row.id);if(!job)continue
  if(closingByID.has(row.id)&&closingNativeByID.has(row.id)&&model(row)===model(closingByID.get(row.id))&&model(row)===model(closingNativeByID.get(row.id))
    &&openingBoard.urls.get(row.id)===closingBoard.urls.get(row.id))qualified.push(job)
  else failures.push({stage:'closing-detail',nativeJobId:String(row.id),message:'native role removed, changed or publication/country/criteria conflict at closing'})
 }
 const unknown=observedDetails.filter(job=>!job.country),exclusions=qualified.filter(job=>job.country!=='India').map(job=>({id:job.jobId,country:job.country,reason:'explicit native non-India worksite'}))
 const allJobs=qualified.filter(job=>job.country==='India'),jobs=options.maxJobs==null?allJobs:allJobs.slice(0,options.maxJobs)
 const ids=values=>canonical([...values].sort((a,b)=>a-b))
 const corporateNativeMembershipMatches=corporateDeclaredRoleIds==null&&closingCorporateIds==null
  ||corporateDeclaredRoleIds!=null&&closingCorporateIds!=null&&ids(corporateDeclaredRoleIds)===ids(closingCorporateIds)&&ids(corporateDeclaredRoleIds)===ids(opening.rows.map(row=>row.id))
 const corporateDeclaredInventoryReconciled=canonical(openingCorporate)===canonical(closingCorporate)&&corporateOnly.length===corporateExclusions.length
  &&(!openingCorporate.navigation.includes(CASHFREE_SALES)||salesEvidence?.inventory===false)
 const complete=stable&&corporateDeclaredInventoryReconciled&&!failures.length&&!unknown.length&&jobs.length===allJobs.length
 const summary=pass=>({reportedTotal:pass.total,uniqueRoleIds:pass.rows.map(row=>String(row.id)),pages:pass.pages})
 const audit={source:'cashfreepayments',observedListingCount:opening.total,observedIndiaListingCount:observedDetails.filter(job=>job.country==='India').length,
  candidateDetails:opening.total,extractedDetailJobs:jobs.length,unknownCountryListingCount:unknown.length,nonIndiaListingCount:exclusions.length,
  opening:summary(opening),closing:summary(closing),closingInventoryMatches:stable,listingPaginationComplete:true,sourceScopeComplete:complete,
  sourceDeclaredBoardScopeComplete:complete,sourceCompanyWideScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,corporateDeclaredRoleIds,corporateNativeMembershipMatches,
  corporateDeclaredInventoryReconciled,corporateExclusions,rendererEvidence,rendererProofs:[...rendererProofs.values()],salesEvidence,closingInventoryAfterLinkedRoles:true,retainedResponses:receipts,
  failures,exclusions,observedDetails,jobs:jobs.map(job=>({id:job.jobId}))}
 for(const job of jobs)Object.assign(job,{scrapedAt:new Date().toISOString(),sourceListingComplete:complete,sourceScopeComplete:complete,sourceDeclaredBoardScopeComplete:complete,lifecycleCleanupAllowed:complete,nativeRoleClosingReconciled:true})
 if(jobs.length)jobs[0].nativeCollectionEvidence={...audit,observedDetails:observedDetails.map(job=>({id:job.jobId,country:job.country,sourceUrl:job.sourceUrl}))}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 attachInventoryEvidence(jobs,{firstParty:true,surface:CASHFREE_BOARD,status:complete?(opening.total?'complete-inventory':'verified-empty'):'coverage-gap',listingComplete:complete,
  reportedTotal:opening.total,indiaFacetCount:unknown.length?null:allJobs.length,pagesFetched:requests,verifiedAt:new Date().toISOString(),
  lifecycleCleanupAllowed:complete,reason:`Configured Cashfree corporate/Kula public inventory; full API pages and same-ID rendered criteria/flags/countries/URLs; final native models match=${stable}; corporate-only linked roles reconciled=${corporateDeclaredInventoryReconciled}; failures=${failures.length}; country gaps=${unknown.length}`})
 if(options.onAudit)await wait(Promise.resolve().then(()=>options.onAudit(audit)))
 signal.throwIfAborted();return jobs
}
