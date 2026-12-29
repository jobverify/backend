import {createHash} from 'node:crypto'
import {activeHead,activeScripts,extractActiveDescription,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {extractKulaNativeJobs,resolveKulaJobDescriptions,readLiteralFlightRecords} from '../../scraper-support/utils/kulaFlight.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'

export const CURRENT_CAREERS='https://atomsai.com/company/careers'
export const CURRENT_BOARD='https://careers.kula.ai/atomsai?jobs=true'
const OLD_CAREERS='https://www.saaslabs.co/careers'
const LISTED_STATE_RENDERERS=new Map([
 ['https://careers-cdn.kula.ai/_next/static/chunks/7327-3ff7fe7412d3bea6.js','eb2bad6a6a7f2e8e22f0de73f71bed29ff2d7657a7c950a31d7172e92eefc9c7'],
 ['https://careers-cdn.kula.ai/_next/static/chunks/7327-669219a70b76a3c5.js','0c17ea6dddf9d3d6f30a1fcfc7b55e8b98268b27772e845314932dd2de907731'],
])
const text=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const check=(ok,message)=>{if(!ok)throw Object.assign(Error('SaaS Labs / AtomsAI: '+message),{failureKind:'parser_or_contract_error',abortRetries:true,lifecycleCleanupAllowed:false,sourceScopeComplete:false})}
const canonical=value=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item)
const frames=html=>activeScripts(html).map(script=>'<script>'+script+'</script>').join('')
const nativeModel=row=>canonical(row)
const recruiting=/(?:careers?|jobs?|vacanc|openings?|open[-_ /]?(?:roles?|positions?)|apply|recruit|greenhouse|lever\.co|workable|workday|ashbyhq|bamboohr|recruitee|smartrecruiters|zohorecruit)/i
const recruitingTarget=url=>recruiting.test(url.origin+url.pathname+url.hash)||[...url.searchParams].some(([key,value])=>!/^utm_/i.test(key)&&!['source-action','button-id'].includes(key)&&recruiting.test(key+' '+value))
function navigation(html,base,allowed){
 const doc=readNativeDocument(html)
 const inspect=node=>{
  check(!node.activeFrame,'additional embedded recruiting navigation')
  if(node.inert)return
  check(!['object','embed','base'].includes(node.tag),'additional embedded or document navigation')
  for(const child of node.children||[])if(typeof child!=='string')inspect(child)
 }
 const tree=readNativeDocument(html,{excludeObjectFallback:false});tree.nodes(n=>n.tag==='root').forEach(inspect)
 for(const node of doc.nodes(n=>['a','button','form','input','meta','script'].includes(n.tag))){
  check(!(node.tag==='meta'&&/refresh/i.test(node.attrs['http-equiv']||'')),'additional document refresh navigation')
  const label=doc.text(node),relevant=['a','button','form','input'].includes(node.tag)&&recruiting.test(label+' '+(node.attrs.value||''))
  check(!(relevant&&Object.keys(node.attrs).some(key=>/^on/i.test(key))),'unreviewed recruiting event navigation')
  for(const key of ['href','action','formaction','src']){
   const raw=node.attrs[key];if(!raw)continue
   let target;try{target=new URL(raw,base)}catch{check(!relevant&&!recruiting.test(raw),'malformed recruiting navigation');continue}
   if(node.tag==='script'&&key==='src'&&target.origin==='https://careers-cdn.kula.ai'&&/^\/_next\/static\/chunks\/.+\.js$/.test(target.pathname)&&!target.search&&!target.hash)continue
   if(raw.startsWith('#')&&target.hash&&doc.nodes(n=>n.attrs.id===target.hash.slice(1)).length===1)continue
   if(!relevant&&!recruitingTarget(target))continue
   check(allowed.has(target.href),'additional recruiting navigation: '+target.href)
  }
 }
 for(const script of activeScripts(html))for(const match of script.matchAll(/https?:[^\s"'<>\\]+/g)){
  const target=new URL(match[0],base)
  if(target.origin==='https://careers-cdn.kula.ai'&&/^\/_next\/static\/(?:chunks|css|media)\//.test(target.pathname))continue
  if(target.origin==='https://assets.kula.ai'&&/^\/images\/career\/[a-z0-9]+$/.test(target.pathname)&&!target.search&&!target.hash)continue
  if(recruitingTarget(target))check(allowed.has(target.href),'additional inline recruiting navigation: '+target.href)
 }
}
function corporate(html){
 const doc=readNativeDocument(html),head=activeHead(html),links=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical')
 check(head.titles.length===1&&head.titles[0]==='AI Jobs in India: Careers at AtomsAI'&&links.length===1&&links[0].attrs.href===CURRENT_CAREERS,'current publisher canonical identity changed')
 const organizations=doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json').map(n=>{try{return JSON.parse(n.raw)}catch{return null}}).filter(v=>v?.['@type']==='Organization')
 check(organizations.length===1&&organizations[0].name==='AtomsAI'&&organizations[0].url==='https://atomsai.com/'&&organizations[0].alternateName?.includes('SaaS Labs'),'current publisher no longer declares SaaS Labs rebrand')
 check(doc.nodes(n=>n.tag==='footer').some(n=>doc.text(n).includes('SaaS Labs is now AtomsAI.')),'visible publisher rebrand statement missing')
 const roles=new Map()
 for(const node of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  const url=new URL(node.attrs.href,CURRENT_CAREERS),label=doc.text(node)
  if(url.origin==='https://careers.kula.ai'){
   check(/^\/atomsai\/[1-9]\d*$/.test(url.pathname)&&!url.search&&!url.hash,'foreign or unknown current publisher Kula handoff')
   const id=Number(url.pathname.split('/').at(-1));check(!roles.has(id),'duplicate publisher role identity');roles.set(id,{id,url:url.href,title:label})
  }else if(/careers?|jobs?|open (?:roles|positions)|apply/i.test(label+' '+url.pathname)&&url.protocol!=='mailto:'){
   check(url.origin==='https://atomsai.com'&&url.pathname==='/company/careers','additional publisher recruiting navigation: '+url.href)
  }
 }
 check(roles.size>0,'current publisher role handoff missing')
 navigation(html,CURRENT_CAREERS,new Set([CURRENT_CAREERS,CURRENT_CAREERS+'#roles',...roles.values()].map(value=>typeof value==='string'?value:value.url)))
 return roles
}
const countries=new Intl.DisplayNames(['en'],{type:'region',fallback:'none'})
function role(row,url){
 check(Number.isSafeInteger(row?.id)&&row.id>0&&row.account_id===1364&&text(row.title),'native account or posting identity changed')
 check(row.listed===true&&row.on_career_page===true&&row.is_confidential===false&&['external','internal_and_external'].includes(row.kind),'nonpublic native listing flags')
 const date=(value,label)=>{
  if(value==null)return null
  check(typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,19)===value.slice(0,19),'invalid native '+label+' date')
  if(label==='publication')check(Date.parse(value)<=Date.now(),'future native publication date')
  return value
 }
 const postingDate=date(row.launch_at,'publication'),closingDate=date(row.end_at,'closing'),value=row.ats_job
 check(Array.isArray(value?.offices)&&value.offices.length>0,'native office scope missing')
 const offices=value.offices.filter(office=>{
  const code=office?.country_code,country=text(office?.country),location=text(office?.location),city=text(office?.city)
  check(/^[A-Z]{2}$/.test(code||'')&&!['ZZ','XA','XB','EU','UN','QO'].includes(code)&&countries.of(code)===country&&location.endsWith(', '+country)&&(!city||location.split(',')[0]===city),'unknown or conflicting native worksite country')
  return code==='IN'
 })
 const description=extractActiveDescription(value.job_description)
 check(description?.length>=300,'full native role criteria missing')
 return{source:'saaslabs',company:'AtomsAI',sourcePublisher:'AtomsAI',sourceFormerCompanyName:'SaaS Labs',atsPlatform:'kula',jobId:String(row.id),requisitionId:null,title:text(row.title),
  country:offices.length?'India':null,location:offices.map(o=>o.location).join('; '),city:offices.length===1?offices[0].city:null,
  department:value.ats_department?.name??null,employmentType:value.work_type_name??null,remoteStatus:({office:'On-site',remote:'Remote',hybrid:'Hybrid'})[value.workplace]??null,
  sourceUrl:url,applyUrl:url,link:url,companyCareerPage:CURRENT_CAREERS,postingDate,closingDate,...(closingDate?{sourceClosingDateIsExact:true}:{}),
  jobDescription:description,sourceDescription:description,sourceNativeDescriptionHTML:value.job_description,sourceNativeRecord:structuredClone(row),sourceNativeAccountId:1364,
  sourceNativeOffices:structuredClone(value.offices),sourceDetailComplete:true,sourceDetailStatus:'complete',sourceCountryInferred:false,sourceCompanyWideScopeComplete:false}
}
function board(html){
 const doc=readNativeDocument(html),head=activeHead(html),canonicalLinks=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical')
 check(canonicalLinks.length===1&&canonicalLinks[0].attrs.href==='https://careers.kula.ai/atomsai'&&head.metas.some(m=>m.name==='application-name'&&m.content==='AtomsAI')&&head.metas.some(m=>m.property==='og:site_name'&&m.content==='AtomsAI'),'native board current employer identity changed')
 const data=frames(html),rows=resolveKulaJobDescriptions(data,extractKulaNativeJobs(data,{accountName:'atomsai'})),urls=new Map()
 for(const anchor of doc.nodes(n=>n.tag==='a'&&/^\/atomsai\/[1-9]\d*-[a-z0-9-]+\?jobs=true$/.test(n.attrs.href||''))){
  const id=Number(anchor.attrs.href.match(/^\/atomsai\/(\d+)-/)[1]);check(!urls.has(id),'duplicate rendered role link');urls.set(id,new URL(anchor.attrs.href,CURRENT_BOARD).href)
 }
 check(urls.size===rows.length&&rows.every(row=>urls.has(row.id)),'rendered native inventory and public links conflict')
 rows.forEach(row=>role(row,urls.get(row.id)))
 navigation(html,CURRENT_BOARD,new Set([CURRENT_BOARD,'https://careers.kula.ai/atomsai',...urls.values()]))
 return{rows,urls}
}
function unlisted(html,url,id){
 const doc=readNativeDocument(html),head=activeHead(html),records=readLiteralFlightRecords(frames(html),{allowEmptyAsyncStreams:true}),root=records.get('0')?.value
 check(canonical(root?.c)===canonical(['','atomsai',new URL(url).pathname.split('/').at(-1)]),'same-ID unlisted route not bound')
 const components=[],visited=new Set()
 const walk=value=>{
  if(typeof value==='string'){
   const ref=value.match(/^\$(?:L)?([a-f0-9]+)$/i)?.[1];if(ref&&!visited.has(ref)){visited.add(ref);walk(records.get(ref)?.value)}return
  }
  if(!value||typeof value!=='object')return
  if(Array.isArray(value)&&value[0]==='$'&&typeof value[1]==='string'){
   const ref=value[1].match(/^\$L([a-f0-9]+)$/i)?.[1],record=records.get(ref)
   if(record?.raw.startsWith('I[')){const binding=JSON.parse(record.raw.slice(1));if(binding[2]==='JobDetailsContainer')components.push({props:value[3],binding})}
  }
  for(const [key,child]of Object.entries(value))if(!['notFound','error','forbidden','unauthorized','fallback'].includes(key))walk(child)
 }
 walk(root?.f);check(components.length===1,'unlisted role active detail component missing or ambiguous')
 const {props,binding}=components[0],canonicalLinks=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),h1=doc.nodes(n=>n.tag==='h1')
 check(props?.site?.company_name==='AtomsAI'&&props.site.company_website==='https://atomsai.com/'&&props.site.account_display_name==='SaaS Labs'&&props.site.state==='enabled','unlisted role current account binding changed')
 check(props.isPreview===false&&props.listed===false&&canonicalLinks.length===1&&canonicalLinks[0].attrs.href===url&&h1.length===1&&head.titles[0]===doc.text(h1[0])+' | AtomsAI Careers','corporate-only role is not demonstrably unlisted')
 check(binding[0]===1407&&Array.isArray(binding[1]),'unreviewed listed-state renderer')
 const renderers=[...LISTED_STATE_RENDERERS.keys()].filter(url=>binding[1].includes(new URL(url).pathname.replace(/^\/_next\//,''))
  &&doc.nodes(n=>n.tag==='script'&&n.attrs.src===url).length===1)
 check(renderers.length===1,'unreviewed listed-state renderer')
 check(!doc.nodes(n=>['a','button','form'].includes(n.tag)&&/apply|application form/i.test(doc.text(n)+' '+(n.attrs.action||'')+' '+(n.attrs.href||''))).length,'unlisted role exposes active application route')
 navigation(html,url,new Set([url,CURRENT_BOARD,'https://careers.kula.ai/atomsai']))
 const resolve=(value,seen=new Set())=>{
  const ref=typeof value==='string'&&value.match(/^\$([a-f0-9]+)$/i)?.[1]
  if(!ref)return value
  check(!seen.has(ref),'cyclic unlisted description reference');seen.add(ref)
  const record=records.get(ref);check(record&&typeof record.value==='string','unlisted description reference missing or nontext')
  return record.kind==='text'?record.value:resolve(record.value,seen)
 }
 const description=resolve(props.job_description)
 check(extractActiveDescription(description)?.length>=300,'unlisted same-role criteria missing')
 return{id:String(id),url,listed:false,applicationAvailable:false,renderer:renderers[0],model:canonical({...props,job_description:description})}
}

export async function readMigratedSaaSLabs(options={}){
 const signal=AbortSignal.any([AbortSignal.timeout(options.timeoutMs??120000),...(options.signal?[options.signal]:[])])
 check(options.maxJobs==null||Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0,'invalid result cap')
 const receipts=[]
 const wait=operation=>new Promise((resolve,reject)=>{
  let done=false
  const finish=(fn,value)=>{if(done)return;done=true;signal.removeEventListener('abort',abort);fn(value)},abort=()=>finish(reject,signal.reason)
  signal.addEventListener('abort',abort,{once:true})
  Promise.resolve().then(operation).then(value=>finish(resolve,value),error=>finish(reject,error))
  if(signal.aborted)abort()
 })
 const read=async(url,{redirect=false}={})=>{
  signal.throwIfAborted()
  const page=await wait(()=>options.fetchPage?options.fetchPage(url,{signal}):(async()=>{const response=await(options.fetchImpl??fetch)(url,{redirect:'manual',credentials:'omit',signal:AbortSignal.any([signal,AbortSignal.timeout(25000)]),headers:{Accept:'text/html,application/json','User-Agent':'Mozilla/5.0'}});return{status:response.status,url:response.url,headers:response.headers,html:await response.text()}})())
  signal.throwIfAborted();check(page&&typeof page.html==='string'&&Buffer.byteLength(page.html)<=10000000,'invalid public response')
  const response={status:page.status,url:page.url,headers:new Headers(page.headers??{})}
  if(!(redirect&&[301,308].includes(response.status)&&response.url===url))await requireNativeHttpResponse(response,url,{context:'SaaS Labs current publisher',signal,callerSignal:options.signal??null})
  receipts.push({url,status:page.status,sha256:createHash('sha256').update(page.html).digest('hex'),observedAt:new Date().toISOString()})
  return{...page,location:response.headers.get('location')}
 }
 const publisher=async()=>{
  const old=await read(OLD_CAREERS,{redirect:true});check([301,308].includes(old.status)&&old.location===CURRENT_CAREERS,'original publisher no longer redirects to current rebrand')
  return corporate((await read(CURRENT_CAREERS)).html)
 }
 const inventory=async()=>{
  const rows=[];let total=null,pages=null
  for(let page=1;page<=(pages||1);page++){
   const result=await read('https://careers.kula.ai/api/internal/ats_job_posts?accountName=atomsai&page='+page+'&type=ats_job_post.index&items=99');let payload
   try{payload=JSON.parse(result.html)}catch{check(false,'invalid native public JSON')}
   const meta=payload?.meta
   check(Array.isArray(payload?.data)&&Array.isArray(payload.errors)&&!payload.errors.length&&payload.error==null&&payload.success!==false&&Number.isSafeInteger(meta?.count)&&meta.count>=0&&meta.count<=5000&&meta.page===page&&meta.items===99&&meta.pages===Math.ceil(meta.count/99),'native API count, errors or pagination contract changed')
   check(total==null||total===meta.count&&pages===meta.pages,'pagination total changed');total=meta.count;pages=meta.pages
   check(payload.data.length===Math.min(99,Math.max(0,total-(page-1)*99)),'truncated native inventory');rows.push(...payload.data)
  }
  check(rows.length===total&&new Set(rows.map(row=>row.id)).size===total,'duplicate or incomplete native inventory');return rows
 }
 const openingCorporate=await publisher(),openingBoard=board((await read(CURRENT_BOARD)).html),opening=await inventory()
 check(canonical(opening.map(nativeModel).sort())===canonical(openingBoard.rows.map(nativeModel).sort()),'rendered and API complete role models differ')
 const candidates=opening.map(row=>role(row,openingBoard.urls.get(row.id))),corporateExclusions=[]
 const excluded=async role=>{
  let page=await read(role.url,{redirect:true}),url=role.url
  if([301,308].includes(page.status)){
   const target=new URL(page.location,url);check(target.origin==='https://careers.kula.ai'&&new RegExp('^/atomsai/'+role.id+'-[a-z0-9-]+$').test(target.pathname)&&!target.search&&!target.hash,'corporate linked role redirect escaped native identity');url=target.href;page=await read(url)
  }
  return unlisted(page.html,url,role.id)
 }
 const nativeIDs=new Set(opening.map(row=>row.id)),extra=[...openingCorporate.values()].filter(role=>!nativeIDs.has(role.id))
 for(const role of extra){
  const first=await excluded(role),renderer=await read(first.renderer)
  // Reviewed module1407 uses listed for initial tab selection, the Apply
  // button, the Application form tab and the full application subtree.
  check(createHash('sha256').update(renderer.html).digest('hex')===LISTED_STATE_RENDERERS.get(first.renderer),'unlisted renderer bytes changed')
  const closing=await excluded(role);check(canonical(first)===canonical(closing),'unlisted corporate role changed at closing');corporateExclusions.push({...first,openingClosingMatch:true})
 }
 const closingCorporate=await publisher(),closingBoard=board((await read(CURRENT_BOARD)).html),closing=await inventory()
 const stable=canonical(opening.map(nativeModel).sort())===canonical(closing.map(nativeModel).sort())&&canonical(openingBoard.rows.map(nativeModel).sort())===canonical(closingBoard.rows.map(nativeModel).sort())&&canonical([...openingBoard.urls])===canonical([...closingBoard.urls])
 const closingByID=new Map(closing.map(row=>[String(row.id),row])),closingBoardByID=new Map(closingBoard.rows.map(row=>[String(row.id),row]))
 const qualified=candidates.filter(job=>nativeModel(job.sourceNativeRecord)===nativeModel(closingByID.get(job.jobId))&&nativeModel(job.sourceNativeRecord)===nativeModel(closingBoardByID.get(job.jobId))&&job.sourceUrl===closingBoard.urls.get(Number(job.jobId)))
 const india=qualified.filter(job=>job.country==='India'),jobs=options.maxJobs==null?india:india.slice(0,options.maxJobs)
 const complete=stable&&canonical([...openingCorporate])===canonical([...closingCorporate])&&jobs.length===india.length
 const audit={source:'saaslabs',sourceCurrentPublisher:'AtomsAI',sourceNativeAccountId:1364,observedListingCount:opening.length,observedIndiaListingCount:candidates.filter(job=>job.country==='India').length,corporateDeclaredRoleIds:[...openingCorporate.keys()],corporateExclusions,closingInventoryMatches:stable,sourceScopeComplete:complete,sourceDeclaredBoardScopeComplete:complete,sourceCompanyWideScopeComplete:false,lifecycleCleanupAllowed:complete,retainedResponses:receipts,extractedDetailJobs:jobs.length,
  openingRawRows:structuredClone(opening),closingRawRows:structuredClone(closing),openingRenderedRows:structuredClone(openingBoard.rows),closingRenderedRows:structuredClone(closingBoard.rows),
  changedOrRemovedRoleIds:candidates.filter(job=>!qualified.includes(job)).map(job=>job.jobId),nonIndiaRoleIds:qualified.filter(job=>job.country!=='India').map(job=>job.jobId),failures:stable?[]:[{stage:'closing-inventory',message:'current membership or native criteria changed'}]}
 for(const job of jobs)Object.assign(job,{scrapedAt:new Date().toISOString(),sourceListingComplete:complete,sourceScopeComplete:complete,sourceDeclaredBoardScopeComplete:complete,lifecycleCleanupAllowed:complete})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit});if(jobs.length)jobs[0].nativeCollectionEvidence=audit
 if(options.onAudit)await wait(()=>options.onAudit(audit));signal.throwIfAborted()
 return attachInventoryEvidence(jobs,{status:complete?(opening.length?'complete-inventory':'verified-empty'):'discovery-only',surface:CURRENT_BOARD,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:receipts.length,reportedTotal:opening.length,indiaFacetCount:india.length,verifiedAt:new Date().toISOString(),reason:complete?'publisher-rebrand-current-same-account-native-inventory-and-corporate-exclusions-reconciled':'current-native-inventory-capped-or-changed'})
}
