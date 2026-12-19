import {createHash} from 'node:crypto'
import {createWorkablePublicApiScraper} from '../../scraper-support/utils/workablePublicApi.js'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence,readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'

const HOME='https://www.wati.io/',CAREERS=HOME+'career/',TENANT='wati-dot-i-o',UID='da70e071-85cc-431f-b985-66f433ef6d33'
const LOCALES=['fr','de','it'].map(locale=>HOME+locale+'/career/'),CAREER_URLS=new Set([CAREERS,...LOCALES])
const ACCOUNT='https://apply.workable.com/api/v1/accounts/'+TENANT,WIDGET='https://apply.workable.com/api/v1/widget/accounts/'+TENANT,LIST='https://apply.workable.com/api/v3/accounts/'+TENANT+'/jobs'
const PUBLISHER_PROGRAM_SHA256='97ed89ef90d0f086f6b5af3f4ce516735468e6b94b450afd6eef59595bdb4a51'
const ANIMATION=HOME+'_astro/agents-frame.html',ANIMATION_FINAL=HOME+'_astro/agents-frame',ANIMATION_SHA256='38a81150b7d28d03cac4489aee57a272cae093d0e5ab914bd024f0f089ccfb1b'
const check=(ok,message)=>{if(!ok)throw Object.assign(Error('Wati native Workable: '+message),{failureKind:'parser_or_contract_error',abortRetries:true,lifecycleCleanupAllowed:false,sourceScopeComplete:false})}
const stable=value=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item)
const recruiting=/(?:careers?|jobs?|vacanc|openings?|open[-_ /]?(?:roles?|positions?)|apply|recruit|hiring|join[-_ ]?(?:us|our[-_ ]team|the[-_ ]team)|work[-_ /]?(?:with|for)[-_ /]?us|workable|greenhouse|lever\.co|ashbyhq|workday|smartrecruiters|bamboohr)/i
const targetIsRecruiting=url=>recruiting.test(url.origin+url.pathname+url.hash)||[...url.searchParams].some(([key,value])=>!/^utm_/i.test(key)&&recruiting.test(key+' '+value))
function publisher(home,html,base=CAREERS,animationQualified=false){
 const homeDoc=readNativeDocument(home),doc=readNativeDocument(html),head=activeHead(html)
 check(activeHead(home).titles.some(title=>title.startsWith('Wati | '))&&homeDoc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===HOME).length===1&&homeDoc.nodes(n=>n.tag==='a'&&new URL(n.attrs.href||'/',HOME).href===CAREERS&&homeDoc.text(n)==='Careers').length>0,'official homepage employer/careers binding changed')
 check(head.titles.length===1&&(base===CAREERS?head.titles[0]==='Forge Your Career Path with Wati: Opportunities Await':/Wati/.test(head.titles[0]))&&doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===base).length===1,'official careers identity changed')
 check(doc.nodes(n=>n.attrs.id==='whr_embed_hook').length===1,'active native widget host missing')
 const programs=doc.nodes(n=>n.tag==='script'&&(n.raw||'').includes('whr_embed'))
 // Reviewed authored program appends the Workable full-board fallback and
 // invokes window.whr_embed(471279). Its literal code is never evaluated.
 check(programs.length===1&&!programs[0].attrs.src&&['','module','text/javascript','application/javascript'].includes(programs[0].attrs.type||'')&&createHash('sha256').update(programs[0].raw).digest('hex')===PUBLISHER_PROGRAM_SHA256,'current authored Workable account/loader binding changed')
 let animationFrames=0
 const visit=node=>{
  if(node.activeFrame){check(animationQualified&&++animationFrames===1&&node.attrs.id==='aeAgentsFrame'&&node.attrs.title==='Wati AI Agents animation'&&node.attrs.src==='/_astro/agents-frame.html'&&!Object.hasOwn(node.attrs,'srcdoc'),'additional embedded recruiting channel');return}
  if(node.inert)return
  check(!['object','embed','base'].includes(node.tag),'unreviewed document navigation')
  const label=doc.text(node),relevant=['a','button','form'].includes(node.tag)&&recruiting.test(label)
  check(!(relevant&&Object.keys(node.attrs).some(key=>/^on/i.test(key))),'unreviewed recruiting event navigation')
  for(const key of['href','action','formaction','src'])if(node.attrs[key]){
   if(key==='src'&&node.tag!=='script')continue
   if(node.attrs[key].startsWith('#')&&!relevant&&!recruiting.test(node.attrs[key]))continue
   const url=new URL(node.attrs[key],base)
   if(relevant||targetIsRecruiting(url))check(CAREER_URLS.has(url.href)||url.href==='https://www.workable.com/assets/embed.js'||url.href==='https://apply.workable.com/'+TENANT+'/','additional recruiting destination: '+url.href)
  }
  for(const child of node.children||[])if(typeof child!=='string')visit(child)
 }
 for(const page of[home,html])readNativeDocument(page,{excludeObjectFallback:false}).nodes(n=>n.tag==='root').forEach(visit)
 const executablePrograms=[home,html].flatMap(page=>readNativeDocument(page).nodes(n=>n.tag==='script'&&!n.attrs.src&&['','module','text/javascript','application/javascript'].includes(n.attrs.type||'')).map(n=>n.raw||''))
 for(const script of executablePrograms){
  if(createHash('sha256').update(script).digest('hex')===PUBLISHER_PROGRAM_SHA256)continue
  for(const match of script.matchAll(/https?:[^\s"'<>\\]+/g)){let url;try{url=new URL(match[0],base)}catch{check(!recruiting.test(match[0]),'malformed inline recruiting destination');continue}if(targetIsRecruiting(url))check(CAREER_URLS.has(url.href),'additional inline recruitment destination: '+url.href)}
 }
}
function account(value){
 check(value&&value.id===471279&&value.uid===UID&&value.name==='WATI.io'&&value.subdomain===TENANT&&value.url===HOME&&!value.error&&value.success!==false,'native reciprocal employer account changed')
}
const place=value=>stable({city:value.city??'',region:value.region??null,country:value.country,countryCode:value.countryCode,hidden:value.hidden})
function reconcileWidget(widget,records){
 check(widget?.name==='WATI.io'&&Array.isArray(widget.jobs)&&widget.jobs.length<=5000&&!widget.error,'native widget account/inventory changed')
 const groups=new Map(),identities=new Set()
 for(const row of widget.jobs){
  check(typeof row.shortcode==='string'&&/^[A-Z0-9]{6,32}$/.test(row.shortcode)&&Array.isArray(row.locations)&&row.locations.length>0,'widget native identity/location missing')
  const url=new URL(row.url),app=new URL(row.application_url)
  check(url.href==='https://apply.workable.com/j/'+row.shortcode&&app.href===url.href+'/apply','widget public role/application binding changed')
  const key=row.shortcode+':'+stable(row.locations.map(place).sort());check(!identities.has(key),'duplicate widget posting/worksite declaration');identities.add(key)
  const group=groups.get(row.shortcode)||[];group.push(row);groups.set(row.shortcode,group)
 }
 check(groups.size===records.length,'widget and complete native inventory membership differ')
 for(const record of records){
  const group=groups.get(record.shortcode);check(group&&group.every(row=>row.title===record.title),'widget/native same-ID title mismatch')
  check(stable([...new Set(group.flatMap(row=>row.locations.map(place)))].sort())===stable(record.locations.map(place).sort()),'widget/native explicit worksite inventory differs')
 }
}
export async function runCurrentWati(options={}){
 const signal=AbortSignal.any([AbortSignal.timeout(options.timeoutMs??120000),...(options.signal?[options.signal]:[])])
 check(options.maxJobs==null||Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0,'invalid output cap')
 const wait=operation=>new Promise((resolve,reject)=>{
  let done=false
  const finish=(fn,value)=>{if(done)return;done=true;signal.removeEventListener('abort',abort);fn(value)},abort=()=>finish(reject,signal.reason)
  signal.addEventListener('abort',abort,{once:true});Promise.resolve().then(operation).then(value=>finish(resolve,value),error=>finish(reject,error));if(signal.aborted)abort()
 })
 const audit={source:'watiio',sourceScopeComplete:false,lifecycleCleanupAllowed:false,sourceCompanyWideScopeComplete:false,receipts:[],opening:null,closing:null}
 const read=async(url,{allowRedirect=false,...init}={})=>{
  signal.throwIfAborted();check(audit.receipts.length<100,'bounded public request inventory exceeded')
  const page=await wait(()=>options.fetchPage?options.fetchPage(url,{...init,signal}):(async()=>{const response=await(options.fetchImpl??fetch)(url,{...init,signal:AbortSignal.any([signal,AbortSignal.timeout(25000)]),redirect:'manual',credentials:'omit',headers:{Accept:'application/json,text/html',...init.headers}});return{url:response.url,status:response.status,headers:response.headers,html:await response.text()}})())
  signal.throwIfAborted();check(page&&typeof page.html==='string'&&Buffer.byteLength(page.html)<=4000000,'invalid public response')
  if(!(allowRedirect&&page.status===307&&page.url===url))await requireNativeHttpResponse({url:page.url,status:page.status,headers:new Headers(page.headers??{})},url,{context:'Wati native public read',signal,callerSignal:options.signal??null})
  audit.receipts.push({url,method:init.method??'GET',body:init.body??null,status:page.status,sha256:createHash('sha256').update(page.html).digest('hex'),at:new Date().toISOString()})
  return{...page,headers:Object.fromEntries(new Headers(page.headers??{}))}
 }
 const json=async(url,init)=>{const page=await read(url,init);try{return JSON.parse(page.html)}catch{check(false,'native public JSON malformed')}}
 const snapshot=async key=>{
  const state={records:[],listingPages:[],details:[],account:null,widget:null,officialPages:[]};audit[key]=state
  const home=await read(HOME),careers=await read(CAREERS);state.officialPages.push(home,careers)
  // The homepage embeds this authored, non-recruiting AI Agents animation.
  // Its reviewed presentation bytes contain no links or vacancy inventory.
  const redirect=await read(ANIMATION,{allowRedirect:true});check(redirect.status===307&&new Headers(redirect.headers).get('location')==='/_astro/agents-frame','declared homepage animation redirect changed')
  const animation=await read(ANIMATION_FINAL);check(createHash('sha256').update(animation.html).digest('hex')===ANIMATION_SHA256,'declared homepage animation content changed');state.animationEvidence={redirect,animation}
  publisher(home.html,careers.html,CAREERS,true)
  for(const url of LOCALES){check(readNativeDocument(careers.html).nodes(n=>n.tag==='a'&&new URL(n.attrs.href||'/',CAREERS).href===url).length>0,'localized careers declaration missing');const page=await read(url);state.officialPages.push(page);publisher(home.html,page.html,url,true)}
  state.account=await json(ACCOUNT);account(state.account);state.widget=await json(WIDGET)
  const jobs=await createWorkablePublicApiScraper({source:'watiio',company:'WATI.io',companyDomain:'wati.io',tenant:TENANT,accountUid:UID,boardIdentityVerified:true,careersUrl:CAREERS,requiredContentSections:['description','requirements']}).run({signal,maxPages:8,maxJobs:0,fetchJson:async(url,init)=>{
   const value=await json(url,init);if(url===LIST){state.records.push(...structuredClone(value.results??[]));state.listingPages.push({url,request:{method:init.method??'GET',body:init.body??null},payload:structuredClone(value)})}else state.details.push(structuredClone(value));return value
  }})
  reconcileWidget(state.widget,state.records)
  return{state,jobs,evidence:readInventoryEvidence(jobs)}
 }
 try{
  const opening=await snapshot('opening'),closing=await snapshot('closing'),initialRows=new Map(opening.state.records.map(row=>[row.shortcode,row])),initialDetails=new Map(opening.state.details.map(row=>[row.shortcode,row])),finalDetails=new Map(closing.state.details.map(row=>[row.shortcode,row])),initialJobs=new Map(opening.jobs.map(job=>[job.jobId,job]))
  const changed=[]
  const qualified=closing.jobs.filter(job=>{
   const before=initialRows.get(job.jobId),after=closing.state.records.find(row=>row.shortcode===job.jobId)
   const okay=before&&stable(before)===stable(after)&&stable(initialDetails.get(job.jobId))===stable(finalDetails.get(job.jobId))&&initialJobs.get(job.jobId)?.sourceUrl===job.sourceUrl
   if(!okay)changed.push(job.jobId);return okay
  })
  for(const job of opening.jobs)if(!closing.jobs.some(value=>value.jobId===job.jobId))changed.push(job.jobId)
  const inventoryMatches=stable(opening.state.records.map(stable).sort())===stable(closing.state.records.map(stable).sort())&&stable(opening.state.account)===stable(closing.state.account)&&stable(opening.state.widget)===stable(closing.state.widget)
  const jobs=options.maxJobs==null?qualified:qualified.slice(0,options.maxJobs),complete=inventoryMatches&&!changed.length&&jobs.length===qualified.length
  Object.assign(audit,{sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,sourceDeclaredBoardScopeComplete:complete,closingInventoryMatches:inventoryMatches,changedRoleIds:changed,observedListingCount:closing.state.records.length,observedIndiaListingCount:closing.jobs.length,extractedDetailJobs:jobs.length})
  for(const job of jobs){const detail=finalDetails.get(job.jobId);Object.assign(job,{sourceDetailComplete:true,sourceScopeComplete:complete,sourceListingComplete:complete,sourceDeclaredBoardScopeComplete:complete,sourceCompanyWideScopeComplete:false,lifecycleCleanupAllowed:complete,sourceNativeRecord:structuredClone(detail),sourceNativeEmployerEvidence:{id:471279,uid:UID,name:'WATI.io',website:HOME},sourceNativeDescriptionSections:Object.fromEntries(['description','requirements','benefits'].map(key=>[key,detail[key]??null]))})}
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit});if(jobs.length)jobs[0].nativeCollectionEvidence=audit
  if(options.onAudit)await wait(()=>options.onAudit(structuredClone(audit)))
  return attachInventoryEvidence(jobs,{...closing.evidence,status:complete?'complete-inventory':'discovery-only',listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:audit.receipts.length,indiaFacetCount:complete?jobs.length:null,reason:complete?'current-official-publisher-loader-account-widget-all-native-cursors-and-closing-details-reconciled':'native-source-capped-or-closing-changed'})
 }catch(error){options.signal?.throwIfAborted();signal.throwIfAborted();const failure=error&&typeof error==='object'&&Object.isExtensible(error)?error:Object.assign(Error('Wati source read failed'),{cause:error});Object.assign(failure,{nativeCollectionEvidence:audit,sourceScopeComplete:false,lifecycleCleanupAllowed:false});if(options.onAudit)await wait(()=>options.onAudit(structuredClone(audit)));throw failure}
}
