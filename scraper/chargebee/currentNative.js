import {createHash} from 'node:crypto'
import {decodeHTML} from 'entities'
import {activeHead,readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'

const HOME='https://www.chargebee.com/',OLD=HOME+'careers/join-us/',JOIN=HOME+'company/careers/join-us/',CAREERS=HOME+'company/careers/',COMPANY='https://in.linkedin.com/company/chargebee/jobs/',PATH='/jobs/chargebee-jobs-worldwide',ID='2277385'
const PROMOS=['how-we-work','life-at-chargebee','grow-with-chargebee'].map(name=>CAREERS+name+'/'),PUBLISHER_URLS=new Set([HOME,CAREERS,JOIN,...PROMOS])
const recruiting=/(?:careers?|jobs?|vacanc|openings?|open[-_ /]?(?:roles?|positions?)|apply|recruit|hiring|join[-_ ]?(?:us|our[-_ ]team|the[-_ ]team)|work[-_ /]?(?:with|for)[-_ /]?us|workable|greenhouse|lever\.co|ashbyhq|workday|smartrecruiters|bamboohr)/i
const recruitmentTarget=url=>recruiting.test(url.origin+url.pathname+url.hash)||[...url.searchParams].some(([key,value])=>!/^utm_/i.test(key)&&recruiting.test(key+' '+value))
const clean=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const check=(ok,message)=>{if(!ok)throw Object.assign(Error('Chargebee native LinkedIn: '+message),{failureKind:'parser_or_contract_error',abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
const stable=value=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item)
const classes=(node,cls)=>(node.attrs.class||'').split(/\s+/).includes(cls)
const visibleDocument=html=>{const doc=readVisibleNativeDocument(html,{strict:true}),find=(node,predicate)=>node.inert?[]:[...(predicate(node)?[node]:[]),...(node.children||[]).filter(n=>typeof n!=='string').flatMap(n=>find(n,predicate))];return{...doc,nodes:(predicate,root)=>root?find(root,predicate):doc.nodes(predicate)}}
const one=(values,label)=>{check(values.length===1,'missing or ambiguous '+label);return values[0]}
const linkedIn=url=>url.protocol==='https:'&&['www.linkedin.com','in.linkedin.com','ie.linkedin.com','au.linkedin.com'].includes(url.hostname)&&!url.username&&!url.password&&!url.port
const companyURL=value=>{try{const url=new URL(value);return linkedIn(url)&&['/company/chargebee','/company/chargebee/','/company/chargebee/jobs','/company/chargebee/jobs/'].includes(url.pathname)}catch{return false}}
const roleURL=(value,id)=>{const url=new URL(value);check(linkedIn(url)&&!url.hash&&/^\/jobs\/view\/[^/]+-\d+$/.test(url.pathname)&&url.pathname.endsWith('-'+id)&&[...url.searchParams.keys()].every(key=>['position','pageNum','refId','trackingId','trk'].includes(key)),'public role URL identity changed');return url}
function navigation(html,base){
 const doc=readNativeDocument(html,{excludeObjectFallback:false})
 const allowed=url=>PUBLISHER_URLS.has(url.href)||url.href===JOIN+'#explore-apply'||companyURL(url.href)&&url.pathname.endsWith('/jobs/')&&[...url.searchParams.keys()].every(key=>key==='ref')
 const visit=node=>{
  if(node.activeFrame){check(base===CAREERS&&node.attrs.src==='https://www.youtube.com/embed/60oY8hQF45I?start=221&end=461&autoplay=0&rel=0'&&node.attrs.title==='YouTube video player'&&!Object.hasOwn(node.attrs,'srcdoc'),'additional embedded recruiting channel');return}
  if(node.inert)return
  check(!['object','embed','base'].includes(node.tag),'unreviewed embedded/document navigation')
  const relevant=['a','button','form'].includes(node.tag)&&recruiting.test(doc.text(node))
  check(!(relevant&&Object.keys(node.attrs).some(key=>/^on/i.test(key))),'unreviewed recruiting event navigation')
  for(const key of['href','action','formaction','src'])if(node.attrs[key]){
   if(key==='src'&&node.tag!=='script')continue
   if(node.attrs[key].startsWith('#')&&!relevant&&!recruiting.test(node.attrs[key]))continue
   const url=new URL(node.attrs[key],base)
   if(relevant||recruitmentTarget(url))check(allowed(url),'additional recruiting destination: '+url.href)
  }
  for(const child of node.children||[])if(typeof child!=='string')visit(child)
 }
 doc.nodes(n=>n.tag==='root').forEach(visit)
 for(const node of doc.nodes(n=>n.tag==='script'&&!n.attrs.src&&['','module','text/javascript','application/javascript'].includes(n.attrs.type||'')))for(const match of(node.raw||'').matchAll(/https?:[^\s"'<>\\]+/g)){
  let url;try{url=new URL(match[0],base)}catch{check(!recruiting.test(match[0]),'malformed inline recruitment destination');continue}
  if(recruitmentTarget(url))check(allowed(url),'additional inline recruiting destination: '+url.href)
 }
}
function official(home,careers,join){
 const h=visibleDocument(home),c=readNativeDocument(careers),j=visibleDocument(join)
 check(h.nodes(n=>n.tag==='a'&&new URL(n.attrs.href||'/',HOME).href===CAREERS&&/Careers/i.test(h.text(n))).length>0,'official homepage careers handoff missing')
 check(activeHead(careers).titles.includes('Join a Global Product Company | Hiring Globally')&&c.nodes(n=>n.tag==='a'&&new URL(n.attrs.href||'/',CAREERS).href===JOIN).length>0,'current official careers to Join Us binding changed')
 check(activeHead(join).titles.includes('Join Us - Careers at Chargebee')&&j.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===JOIN).length===1,'current Join Us publisher identity changed')
 check(j.nodes(n=>n.attrs.id==='explore-apply').length===1,'current Join Us application section missing')
 // The old official URL redirects directly to Join Us. Its visible CTA binds
 // Chargebee's native employer route. Separately retain the exact authored IN
 // handoff on the main careers page; never rewrite a LinkedIn transport URL.
 // Responsive menu/hero visibility does not supply role criteria or controls.
 check(j.nodes(n=>n.tag==='a'&&n.attrs.href==='https://www.linkedin.com/company/chargebee/jobs/'&&/Explore Careers at Chargebee/i.test(j.text(n))).length===1&&c.nodes(n=>n.tag==='a'&&n.attrs.href===COMPANY&&/Explore Opportunities/i.test(c.text(n))).length===1,'current explicit Chargebee LinkedIn delegation missing')
 for(const[html,url]of[[home,HOME],[careers,CAREERS],[join,JOIN]])navigation(html,url)
}
function company(html){
 const doc=visibleDocument(html)
 check(doc.text(one(doc.nodes(n=>n.tag==='h1'),'employer heading'))==='Chargebee','native company employer name changed')
 check(doc.nodes(n=>n.attrs['data-semaphore-content-urn']==='urn:li:organization:'+ID).length===1,'native company numeric organization identity changed')
 const links=doc.nodes(n=>n.tag==='a'&&n.attrs.href).map(n=>new URL(n.attrs.href,COMPANY)).filter(url=>url.pathname===PATH)
 check(links.length>0,'employer complete-list handoff missing')
 for(const url of links)check(linkedIn(url)&&url.searchParams.getAll('f_C').length===1&&url.searchParams.get('f_C')===ID&&[...url.searchParams.keys()].every(key=>['f_C','trk'].includes(key)),'employer board filter identity changed')
 // Distinct UI placements add different tracking tags to the same exact
 // authored company filter. Select an original URL without rewriting HTML.
 return links[0].href
}
function inventory(html){
 const doc=visibleDocument(html),root=one(doc.nodes(n=>n.tag==='root'),'inventory document')
 const count=doc.text(one(doc.nodes(n=>classes(n,'results-context-header__job-count')),'authoritative native count')),query=doc.text(one(doc.nodes(n=>classes(n,'results-context-header__query-search')),'native query'))
 check(/^\d+$/.test(count)&&Number(count)>0&&Number(count)<=100&&query==='Chargebee Jobs in Worldwide','native inventory total or employer query unresolved')
 check(doc.text(root).includes("You've viewed all jobs for this search"),'native complete-list terminal missing')
 const list=one(doc.nodes(n=>n.tag==='ul'&&classes(n,'jobs-search__results-list')),'native listing container'),cards=doc.nodes(n=>classes(n,'job-search-card'),list)
 check(cards.length===Number(count),'native cards do not reconcile to total')
 const rows=cards.map(card=>{
  const id=card.attrs['data-entity-urn']?.match(/^urn:li:jobPosting:(\d+)$/)?.[1]
  check(id,'native card identity missing')
  const title=doc.text(one(doc.nodes(n=>n.tag==='h3'&&classes(n,'base-search-card__title'),card),'card title')),location=doc.text(one(doc.nodes(n=>classes(n,'job-search-card__location'),card),'card geography'))
  const link=one(doc.nodes(n=>n.tag==='a'&&classes(n,'base-card__full-link'),card),'card public role link'),url=roleURL(link.attrs.href,id)
  const employer=one(doc.nodes(n=>n.tag==='a'&&companyURL(n.attrs.href),card),'card employer link');check(doc.text(employer)==='Chargebee'&&title&&location,'card employer/title/geography missing')
  return{id,title,location,url:url.href}
 })
 check(new Set(rows.map(row=>row.id)).size===rows.length,'duplicate native posting identities')
 return rows
}
const countryNames=new Intl.DisplayNames(['en'],{type:'region',fallback:'none'})
function detail(html,row,at){
 const doc=visibleDocument(html),canon=one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'role canonical'),url=roleURL(canon.attrs.href,row.id)
 check(!url.search&&url.pathname===new URL(row.url).pathname,'role canonical differs from native posting identity')
 const title=doc.text(one(doc.nodes(n=>n.tag==='h1'&&classes(n,'top-card-layout__title')),'visible role title')),employer=one(doc.nodes(n=>n.tag==='a'&&classes(n,'topcard__org-name-link')),'visible employer'),location=doc.text(one(doc.nodes(n=>classes(n,'topcard__flavor')&&classes(n,'topcard__flavor--bullet')),'visible geography'))
 check(title===row.title&&doc.text(employer)==='Chargebee'&&companyURL(employer.attrs.href)&&location===row.location,'native listing/detail employer, title or geography differs')
 const root=one(doc.nodes(n=>n.tag==='root'),'detail document');check(!doc.text(root).includes('No longer accepting applications'),'native role no longer accepts applications')
 const descriptionNode=one(doc.nodes(n=>n.tag==='div'&&classes(n,'show-more-less-html__markup')),'full public criteria'),description=doc.text(descriptionNode)
 check(description.length>=300,'full public role criteria missing')
 let schemas
 try{schemas=readNativeDocument(html).nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json').map(n=>JSON.parse(n.raw)).filter(value=>value?.['@type']==='JobPosting')}catch{check(false,'malformed public JobPosting JSON')}
 const schema=one(schemas,'native JobPosting schema')
 check(clean(schema.title)===title&&schema.hiringOrganization?.name==='Chargebee'&&companyURL(schema.hiringOrganization?.sameAs),'structured same-role/employer binding differs')
 check(typeof schema.description==='string'&&clean(extractActiveDescription(decodeHTML(schema.description)))===clean(description),'structured and public full criteria differ')
 const date=(value,label)=>{check(typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,19)===value.slice(0,19),'invalid native '+label+' date');return value}
 const posted=date(schema.datePosted,'publication'),closing=date(schema.validThrough,'closing');check(Date.parse(posted)<=at&&Date.parse(closing)>at,'native role dates future or expired')
 const places=(Array.isArray(schema.jobLocation)?schema.jobLocation:[schema.jobLocation]).map(place=>{
  const a=place?.address,code=a?.addressCountry
  check(place?.['@type']==='Place'&&a?.['@type']==='PostalAddress'&&/^[A-Z]{2}$/.test(code||'')&&!['ZZ','XA','XB','UN','EU','QO'].includes(code)&&countryNames.of(code),'unknown structured worksite country')
  check(!a.addressLocality||typeof a.addressLocality==='string'&&location.toLowerCase().includes(a.addressLocality.toLowerCase()),'structured/visible worksite city differs')
  check(location.split(',').at(-1).trim().toLowerCase()===countryNames.of(code).toLowerCase(),'structured country contradicts explicit visible country')
  if(code==='IN')check(/\bIndia\b/.test(location),'structured India contradicts explicit visible country')
  return{country:countryNames.of(code),countryCode:code,city:clean(a.addressLocality)||null,state:clean(a.addressRegion)||null}
 })
 const apply=one(doc.nodes(n=>n.tag==='button'&&n.attrs.id==='topbar-apply'),'public application control')
 check(doc.text(apply)==='Apply'&&!Object.hasOwn(apply.attrs,'disabled')&&apply.attrs['aria-disabled']!=='true','public application control unavailable')
 const india=places.filter(place=>place.countryCode==='IN')
 return{source:'chargebee',company:'Chargebee',jobId:row.id,requisitionId:row.id,title,country:india.length?'India':places[0].country,location,city:india.length===1?india[0].city:null,state:india.length===1?india[0].state:null,
  sourceUrl:url.href,applyUrl:url.href,link:url.href,companyCareerPage:CAREERS,atsPlatform:'linkedin-employer',applicationRequiresAccount:true,postingDate:posted,closingDate:closing,sourceClosingDateIsExact:true,
  employmentType:({FULL_TIME:'Full-time',PART_TIME:'Part-time',CONTRACTOR:'Contract',INTERN:'Internship'})[schema.employmentType]??null,
  jobDescription:description,sourceDescription:description,sourceDetailComplete:true,sourceNativeSchema:structuredClone(schema),sourceNativeLocations:places,sourceCountryInferred:false,sourceCompanyWideScopeComplete:false,
  nativeModel:stable({title,location,schema,description,canonical:url.href})}
}
export async function runCurrentChargebee(options={}){
 const signal=AbortSignal.any([AbortSignal.timeout(options.timeoutMs??120000),...(options.signal?[options.signal]:[])])
 const at=Date.parse(options.now?.()??new Date().toISOString());check(Number.isFinite(at),'invalid source check time');check(options.maxJobs==null||Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0,'invalid output cap')
 const wait=operation=>new Promise((resolve,reject)=>{let done=false;const finish=(fn,value)=>{if(done)return;done=true;signal.removeEventListener('abort',abort);fn(value)},abort=()=>finish(reject,signal.reason);signal.addEventListener('abort',abort,{once:true});Promise.resolve().then(operation).then(value=>finish(resolve,value),error=>finish(reject,error));if(signal.aborted)abort()})
 const audit={source:'chargebee',receipts:[],publisherSnapshots:[],rawNativeDetails:[],rawClosingDetails:[],failures:[],originStopped:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null}
 const read=async(url,{allowRedirect=false}={})=>{
  signal.throwIfAborted();check(audit.receipts.length<100,'bounded public source request limit exceeded')
  check(!audit.originStopped||!linkedIn(new URL(url)),'blocked native origin remains stopped')
  const page=await wait(()=>options.fetchPage?options.fetchPage(url,{signal}):(async()=>{const response=await(options.fetchImpl??fetch)(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(25000)]),redirect:'manual',credentials:'omit',headers:{Accept:'text/html','User-Agent':'Mozilla/5.0'}});return{url:response.url,status:response.status,headers:response.headers,html:await response.text()}})())
  signal.throwIfAborted();check(page&&typeof page.html==='string'&&Buffer.byteLength(page.html)<=4000000,'public native response invalid')
  const headers=new Headers(page.headers??{}),receipt={url,status:page.status,sha256:createHash('sha256').update(page.html).digest('hex'),observedAt:new Date().toISOString()};audit.receipts.push(receipt)
  if(!(allowRedirect&&page.status===301&&page.url===url))await requireNativeHttpResponse({url:page.url,status:page.status,headers},url,{context:'Chargebee current public read',signal,callerSignal:options.signal??null})
  return{...page,headers:Object.fromEntries(headers),location:headers.get('location')}
 }
 const publicEmployer=async()=>{
  const old=await read(OLD,{allowRedirect:true});check(old.status===301&&old.location===JOIN,'original public careers canonical redirect changed')
  const home=await read(HOME),careers=await read(CAREERS),join=await read(JOIN);official(home.html,careers.html,join.html)
  const pages=[old,home,careers,join];audit.publisherSnapshots.push(pages)
  for(const url of PROMOS){check(readNativeDocument(careers.html).nodes(n=>n.tag==='a'&&new URL(n.attrs.href||'/',CAREERS).href===url).length>0,'official careers branch declaration missing');const page=await read(url);pages.push(page);check(readNativeDocument(page.html).nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===url).length===1&&activeHead(page.html).titles.length===1,'official career branch identity changed');navigation(page.html,url)}
  const native=await read(COMPANY);pages.push(native);return company(native.html)
 }
 try{
  const board=await publicEmployer(),openingPage=await read(board);audit.openingNativeListingPage=openingPage
  const opening=inventory(openingPage.html);audit.boardUrl=board;audit.openingRows=structuredClone(opening);audit.observedListingCount=opening.length
  const candidates=[];let blockedError
  for(const row of opening){
   try{const page=await read(row.url);audit.rawNativeDetails.push({id:row.id,url:row.url,html:page.html});const job=detail(page.html,row,at);candidates.push(job)}
   catch(error){
    options.signal?.throwIfAborted();signal.throwIfAborted()
    if(error?.failureKind==='blocked_or_access_denied'||[401,403,429,451].includes(error?.httpStatus??error?.status)){
     blockedError=error;audit.originStopped=true;audit.failures.push({stage:'native-detail',id:row.id,status:error.httpStatus??error.status,message:error.message,failureKind:error.failureKind});break
    }
    throw error
   }
  }
  if(audit.originStopped&&!candidates.length)throw blockedError
  let qualified=candidates,stableInventory=false
  if(!audit.originStopped){
   const closingDetails=[]
   for(const row of opening){const page=await read(row.url);audit.rawClosingDetails.push({id:row.id,url:row.url,html:page.html});const job=detail(page.html,row,at);closingDetails.push(job)}
   check(await publicEmployer()===board,'closing official employer board binding changed')
   const closingPage=await read(board);audit.closingNativeListingPage=closingPage
   const closing=inventory(closingPage.html);audit.closingRows=structuredClone(closing);audit.closingNativeDetails=closingDetails.map(job=>({id:job.jobId,schema:job.sourceNativeSchema,model:job.nativeModel}))
   const cardIdentity=({id,title,location,url})=>({id,title,location,url:roleURL(url,id).origin+roleURL(url,id).pathname})
   const identity=rows=>stable(rows.map(cardIdentity).sort((a,b)=>a.id.localeCompare(b.id)))
   stableInventory=identity(opening)===identity(closing)
   const closingCards=new Map(closing.map(row=>[row.id,row])),unchangedRows=opening.filter(row=>closingCards.has(row.id)&&stable(cardIdentity(row))===stable(cardIdentity(closingCards.get(row.id))))
   audit.excludedClosingRows=opening.filter(row=>!unchangedRows.includes(row)).map(row=>({id:row.id,reason:closingCards.has(row.id)?'closing-native-card-changed':'closing-native-card-removed',opening:structuredClone(row),closing:structuredClone(closingCards.get(row.id)??null)}))
   const finalIDs=new Set(unchangedRows.map(row=>row.id)),finalDetails=new Map(closingDetails.map(job=>[job.jobId,job]))
   qualified=candidates.filter(job=>finalIDs.has(job.jobId)&&job.nativeModel===finalDetails.get(job.jobId)?.nativeModel)
  }
  const india=qualified.filter(job=>job.country==='India'),jobs=options.maxJobs==null?india:india.slice(0,options.maxJobs),complete=stableInventory&&!audit.originStopped&&qualified.length===opening.length&&jobs.length===india.length
  Object.assign(audit,{closingInventoryMatches:stableInventory,sourceScopeComplete:complete,sourceDeclaredBoardScopeComplete:complete,lifecycleCleanupAllowed:complete,sourceCompanyWideScopeComplete:false,observedIndiaListingCount:candidates.filter(job=>job.country==='India').length,extractedDetailJobs:jobs.length})
  for(const job of jobs){delete job.nativeModel;Object.assign(job,{sourceScopeComplete:complete,sourceListingComplete:complete,sourceDeclaredBoardScopeComplete:complete,lifecycleCleanupAllowed:complete,nativeRoleClosingReconciled:stableInventory,scrapedAt:new Date().toISOString()})}
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit});if(jobs.length)jobs[0].nativeCollectionEvidence=audit
  if(options.onAudit)await wait(()=>options.onAudit(structuredClone(audit)))
  return attachInventoryEvidence(jobs,{status:complete?'complete-inventory':'coverage-gap',surface:board,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:audit.receipts.length,reportedTotal:opening.length,indiaFacetCount:complete?jobs.length:null,verifiedAt:new Date().toISOString(),reason:complete?'current-official-linkedin-employer-inventory-details-and-closing-reconciled':audit.originStopped?'native-origin-access-blocked-current-observations-retained-incomplete':'native-membership-criteria-changed-or-output-capped'})
 }catch(error){options.signal?.throwIfAborted();signal.throwIfAborted();if(error?.failureKind==='blocked_or_access_denied'&&error?.requestedUrl&&linkedIn(new URL(error.requestedUrl))){audit.originStopped=true;if(!audit.failures.length)audit.failures.push({stage:'native-read',url:error.requestedUrl,status:error.httpStatus??error.status,message:error.message,failureKind:error.failureKind})}const failure=error&&typeof error==='object'&&Object.isExtensible(error)?error:Error('Chargebee native collection failed',{cause:error});Object.assign(failure,{nativeCollectionEvidence:audit,sourceScopeComplete:false,lifecycleCleanupAllowed:false});if(options.onAudit&&!signal.aborted)await wait(()=>options.onAudit(structuredClone(audit)));throw failure}
}
