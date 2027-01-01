import {createHash} from 'node:crypto'
import {decodeHTML} from 'entities'
import {activeHead,activeIframeDeclarations,activeRecruitmentNavigationDeclarations,extractActiveDescription,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {buildHttpError,isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'

const PAGE='https://www.factspan.com/current-opening-jobs/',CAREERS='https://www.factspan.com/careers/'
const BOARD='https://factspan.oorwin.ai/',FRAME=BOARD+'#/careers/index.html',API='https://api.oorwin.ai/api/v2/careers'
const EMPLOYER='FACTSPAN ANALYTICS PRIVATE LIMITED',TENANT=4210
const CLIENT_RELEASES={
 '165934938c97e7cc54dcbfc3fceca5708d1bb8f21212664557aa722623338320':[
  ['runtime.6ae28074c1834ab6.js','e54595cae0597465f009d5c47b83cd64d1628bb9810ba8d57e195da6384f944d'],
  ['main.f4c8d113b46fcf7d.js','de579e7585ec9ae8532956d6390c79fc7ee7961b70207c8e45d5960bc9aa22ae'],
 ],
 '7ffc73146673392e5a3a3ea834fc796b73161776d2ecf008ec96691de7959212':[
  ['runtime.0e051d42dc6737d6.js','447c7b487dffaaa01996dbddb5d13dd0517a6ad4f3ef495c3ee0c31f34131019'],
  ['main.ff312cfbae6d0fba.js','5dfcfabe3535fba17521b3b113367651cd3a8155a0ea914a8c8fbc8b0be4cfb5'],
 ],
}
const CAREERS_CLIENTS=[
 ['3437.478928f195ed59a9.js','0d33afc96d9710b8507f662103740575eaa29c64c10dba47514bdbb8c23b7101'],
 ['2749.26a93405f2fbd37b.js','83d90bc795e23d90e1110c81a5b83c15cd1c129e9ff204693cb9a445409c654e'],
]
const sha=value=>createHash('sha256').update(value).digest('hex'),norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const current=(condition,message)=>{if(!condition)throw Error('Factspan current native inventory: '+message)}
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const bound=(value,fallback,max)=>{const n=value??fallback;current(Number.isInteger(n)&&n>0&&n<=max,'invalid source bound');return n}
const activeFrames=node=>(node.activeFrame===true?1:0)+(!node.inert?(node.children||[]).reduce((n,child)=>n+(typeof child==='object'?activeFrames(child):0),0):0)
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value

function publisher(html,url){
 const doc=readNativeDocument(html),opening=url===PAGE
 const title=opening?'Career opportunities | DE, Analytics, BI, ML, AI roles | Factspan':'Careers | Data Engineering, BI, ML, and AI Services'
 current(activeHead(html).titles.length===1&&activeHead(html).titles[0]===title,'corporate publisher identity changed')
 current(doc.nodes(n=>/^h[1-6]$/.test(n.tag)&&doc.text(n)===(opening?'Current Openings':'Ready to make an impact?')).length===1,'active corporate recruitment heading missing')
 const frames=activeIframeDeclarations(html)
 current(activeFrames(doc.nodes(()=>true)[0])===(opening?1:0)&&frames.length===(opening?1:0)&&(!opening||frames[0].href===FRAME),'active declared native frame or scope changed')
 current(activeRecruitmentNavigationDeclarations(html).length===0,'additional recruitment navigation is unreviewed')
 let openingsLinks=0
 for(const node of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  const href=new URL(node.attrs.href,url),label=doc.text(node)
  if(href.href===PAGE)openingsLinks++
  if(/career|job|position|opening|\bapply\b|join us/i.test(label)||!node.attrs.href.startsWith('#')&&/\/(?:careers?|jobs?|current-opening-jobs)(?:\/|$)/i.test(href.pathname))
   current(href.origin==='https://www.factspan.com'&&['/careers/','/career/','/current-opening-jobs/'].includes(href.pathname)&&['','#career-cf7-form'].includes(href.hash),'additional public recruitment handoff leaves scope unqualified: '+href.href+' ['+label+']')
 }
 if(!opening)current(openingsLinks>0,'corporate careers page no longer declares this inventory')
}

function json(body){let value;try{value=JSON.parse(body)}catch{throw Error('Factspan current native inventory: invalid native JSON')};current(plain(value)&&value.status===1&&value.success===1&&plain(value.data),'successful public native envelope missing');return value.data}
function employer(value){current(plain(value)&&value.id===TENANT&&value.name===EMPLOYER&&value.display_name===EMPLOYER&&value.status===1,'native employer identity changed')}
function settings(body){const data=json(body);employer(data.company_details?.details);current(data.company_id===TENANT&&data.career_portal_settings?.job_view_template==='template_2'&&data.date_format==='dd/MM/yyyy','native publisher template/date contract changed');current(data.career_portal_settings.show_other_jobboards===0,'additional native recruitment boards are unreviewed');return data}
const listRequest=page=>({search1:'',search2:[],list_type:1,Experience:[],Job_type:[],getDefaultData:true,limit:15,order:'cp_published_on',page,sort:'desc',sub_domain:'factspan',organization_name:null,template_format:2})
function listPage(body,page){
 const data=json(body),list=data.list_details
 current(plain(list)&&Array.isArray(list.data)&&Number.isInteger(list.total)&&list.total>=0&&Number.isInteger(list.last_page)&&list.last_page===Math.max(1,Math.ceil(list.total/15))&&list.current_page===page,'complete native pagination metadata missing or inconsistent')
 employer(list.other_info?.company_details)
 current(list.data.length===Math.min(15,Math.max(0,list.total-(page-1)*15)),'native page is truncated')
 current(data.job_list_columns?.title==='Designation (Market)'&&data.job_list_columns?.location==='Location','native listing fields changed')
 for(const row of list.data)current(plain(row)&&Number.isInteger(row.id)&&row.id>0&&row.encid===row.id&&/^[a-f0-9]{40}$/.test(row.computed_sha1_job_id)&&typeof row.title==='string'&&norm(row.title).length>=3&&typeof row.code==='string'&&norm(row.code),'native role identity is invalid')
 return {total:list.total,lastPage:list.last_page,rows:list.data}
}

const criteriaLabel=/^(?:Required (?:Experience|Qualifications|Expertise|Skills & Experience|Technical Skills)|What (?:a candidate should bring to the table|We[’']re Looking For)|Desired Experience & Qualifications|Preferred Qualifications):?$/i

function paragraphCriteria(doc, node) {
  const active = node.children.filter(child => typeof child === 'string' ? child.trim() : !child.inert)
  const [heading, separator, ...content] = active
  if (heading?.tag !== 'strong' || separator?.tag !== 'br' || !criteriaLabel.test(doc.text(heading))) return []
  const lines = ['']
  for (const child of content) {
    if (child.tag === 'br') lines.push('')
    else lines[lines.length - 1] += typeof child === 'string' ? decodeHTML(child) : doc.text(child)
  }
  // The native editor also publishes criteria as a bold label followed by
  // explicit bullets on separate lines in the same paragraph.
  const bullets = lines.map(line => /^•\s+(.+)$/.exec(norm(line))?.[1])
  return bullets.every(Boolean) ? [{label:doc.text(heading),items:bullets.filter(item=>item.length>=20)}] : []
}

function fullDescription(html){
 current(typeof html==='string','full native description is missing')
 const doc=readNativeDocument(html),all=doc.nodes(()=>true),description=norm(extractActiveDescription(html))
 current(description.length>=500,'full active native description is missing')
 const labels=all.filter(n=>(/^h[1-6]$/.test(n.tag)||n.tag==='p')&&criteriaLabel.test(doc.text(n)))
 const listSections=labels.map((node,index)=>{
  const start=all.indexOf(node),end=index+1<labels.length?all.indexOf(labels[index+1]):all.length
  const items=all.slice(start+1,end).filter(n=>n.tag==='li').map(n=>doc.text(n)).filter(text=>text.length>=20)
  return {label:doc.text(node),items}
 })
 const paragraphs=all.filter(node=>node.tag==='p').flatMap(node=>paragraphCriteria(doc,node))
 current([...listSections,...paragraphs].some(s=>s.items.length>=2&&s.items.join(' ').length>=150&&(!/^Preferred/i.test(s.label)||s.items.some(item=>/\bmandatory\b/i.test(item)))),'full required native criteria are missing')
 return description
}

function role(body,row){
 const data=json(body),job=data.job_details;employer(data.arrCompanyDetails)
 current(plain(job)&&job.id===row.id&&job.computed_sha1_job_id===row.computed_sha1_job_id&&job.code===row.code&&job.title===row.title,'native detail/listing identity differs')
 current(data.is_publish===true&&data.view_page==='template_2'&&data.show_other_jobboards===0,'native role is unpublished or view scope changed')
 const columns=data.job_view_columns
 current(columns?.title==='Designation (Market)'&&columns.country==='Country'&&columns.job_description==='Job Description'&&columns.cp_published_on==='Posted Date'&&columns.location==='Location','native visible detail fields changed')
 current(row.country_format_name==='India'&&row.country===2&&job.country==='India'&&job.country_id===2,'native role country is unknown, conflicting, or outside the reviewed India contract')
 current(typeof data.strLocation==='string'&&data.strLocation===[job.city,'India'].filter(Boolean).join(', ')&&job.city===row.city,'native location evidence differs')
 current(typeof row.cp_published_on==='string'&&/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}$/.test(row.cp_published_on),'native posting date missing')
 const postingDate=row.cp_published_on.slice(0,10),[year,month,day]=postingDate.split('-')
 current(validDate(postingDate)&&postingDate<=new Date().toISOString().slice(0,10)&&job.cp_published_on===`${day}/${month}/${year}`,'native posting dates are invalid or disagree')
 current(!['validThrough','closing_date','expires_at'].some(key=>job[key]!=null&&job[key]!==''),'unreviewed native expiry requires lifecycle evidence')
 const description=fullDescription(job.job_description),url=FRAME+'/job/details/'+row.computed_sha1_job_id
 // The reviewed controller uses title for the role heading and the separate
 // usercustom field for internal Job Title. companyName/jobUrl are stale Indeed
 // widget metadata; employer identity comes from the declared tenant record.
 return {source:'factspan',company:'Factspan',title:job.title,jobId:String(job.id),requisitionCode:job.code,country:'India',countryCode:'IN',location:data.strLocation,
  sourceUrl:url,jobUrl:url,link:url,applyUrl:FRAME+'/job/'+row.computed_sha1_job_id,companyCareerPage:PAGE,
  jobDescription:description,description,postingDate,closingDate:null,employmentType:job.job_type||null,
  sourcePostingDate:job.cp_published_on,sourceInternalJobTitle:job.usercustom_job_title_yncapb||null,
  sourceCountryEvidence:{kind:'declared-native-listing-and-detail-country',listingCountry:row.country_format_name,detailCountry:job.country,nativeCountryId:job.country_id,location:data.strLocation},
  sourceEmployerVerified:true,sourceDetailComplete:true,sourceDescriptionComplete:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,scrapedAt:new Date().toISOString()}
}

async function collectCurrentFactspan({fetchImpl=globalThis.fetch,signal,maxPages,maxDetails,maxJobs,maxRequests,sourceTimeoutMs}={}){
 const pageLimit=bound(maxPages,6,20),detailLimit=bound(maxDetails,60,150),requestLimit=bound(maxRequests,90,200),jobLimit=maxJobs==null?null:bound(maxJobs,60,150)
 const timeout=AbortSignal.timeout(bound(sourceTimeoutMs,120000,120000)),combined=signal?AbortSignal.any([signal,timeout]):timeout
 const receipts=[],jobs=[],heldRecords=[];let requests=0
 async function read(url,requestBody){
  combined.throwIfAborted();current(++requests<=requestLimit,'source request bound reached')
  const response=await fetchImpl(url,{method:requestBody?'POST':'GET',body:requestBody?JSON.stringify(requestBody):undefined,redirect:'error',credentials:'omit',headers:requestBody?{'Content-Type':'application/json',Accept:'application/json'}:{Accept:'text/html,application/javascript'},signal:AbortSignal.any([combined,AbortSignal.timeout(15000)])})
  const denied=isHttpAccessChallenge(response)||[401,403,429,451].includes(response.status)
  if(response.status!==200||denied){const error=buildHttpError(response,url);if(denied)error.abortRetries=true;await response.body?.cancel().catch(()=>{});throw error}
  current(!response.url||response.url===url,'native HTTP response URL changed')
  const reader=response.body?.getReader(),chunks=[];let bytes=0
  if(reader)try{for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.length;current(bytes<=(url===mainClientURL?12:4)*1024*1024,'response body bound reached');chunks.push(Buffer.from(part.value))}}finally{await reader.cancel().catch(()=>{})}
  combined.throwIfAborted();const body=Buffer.concat(chunks).toString();receipts.push({url,method:requestBody?'POST':'GET',requestBody,status:200,bytes,sha256:sha(body)});return body
 }
 let mainClientURL=null
 publisher(await read(PAGE),PAGE);publisher(await read(CAREERS),CAREERS)
 const shellSHA=sha(await read(BOARD)),release=CLIENT_RELEASES[shellSHA]
 current(release,'unreviewed native shell/client declaration')
 mainClientURL=BOARD+release[1][0]
 // The pinned external route declares these public read-only POST methods and
 // complete 15-row pagination. No login, application, or candidate method runs.
 for(const [path,hash] of [...release,...CAREERS_CLIENTS])current(sha(await read(BOARD+path))===hash,'unreviewed native controller')
 settings(await read(API,{sub_domain:'factspan'}))
 async function inventory(){
  const first=listPage(await read(API+'/getJobList',listRequest(1)),1)
  current(first.lastPage<=pageLimit&&first.total<=detailLimit,'native inventory exceeds source bound')
  const rows=[...first.rows]
  for(let page=2;page<=first.lastPage;page++){const next=listPage(await read(API+'/getJobList',listRequest(page)),page);current(next.total===first.total&&next.lastPage===first.lastPage,'native pagination changed');rows.push(...next.rows)}
  current(rows.length===first.total&&new Set(rows.map(r=>r.id)).size===rows.length&&new Set(rows.map(r=>r.computed_sha1_job_id)).size===rows.length,'native inventory count or unique identity differs')
  return rows
 }
 const opening=await inventory()
 for(const row of opening){
  const body=await read(API+'/job_view',{sub_domain:'factspan',job_id:row.computed_sha1_job_id,view_type:'1'})
  try{jobs.push(role(body,row))}catch(error){if(combined.aborted||error.abortRetries)throw error;heldRecords.push({jobId:String(row.id),title:row.title,reason:error.message})}
 }
 const closing=await inventory();current(JSON.stringify(opening)===JSON.stringify(closing),'closing native inventory changed')
 if(jobLimit&&jobs.length>jobLimit)for(const job of jobs.splice(jobLimit))heldRecords.push({jobId:job.jobId,title:job.title,reason:'source-result-bound-reached'})
 const complete=heldRecords.length===0
 for(const job of jobs){job.sourceListingComplete=complete;job.sourceScopeComplete=complete;job.lifecycleCleanupAllowed=complete}
 const audit={source:'factspan',scope:'complete-current-first-party-declared-Oorwin-public-inventory',nativeInventoryCount:opening.length,indiaRecords:complete?jobs.length:null,knownIndiaRecords:opening.filter(r=>r.country_format_name==='India'&&r.country===2).length,foreignRecords:0,detailsRead:opening.length,heldRecords,returnedJobs:jobs.length,observedInventoryComplete:true,qualifiedInventoryComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,receipts}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):(jobs.length?'discovery-only':'coverage-gap'),surface:PAGE,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:requests,reportedTotal:opening.length,indiaFacetCount:audit.indiaRecords,verifiedAt:new Date().toISOString(),reason:'declared-public-Oorwin-pagination-and-full-India-details; '+(complete?'complete-public-India-inventory':'native-records-held')})
}

export async function runCurrentFactspan(options={}){
 try{return await collectCurrentFactspan(options)}catch(error){
  // Caller cancellation owns its reason, including opaque and frozen values.
  if(options?.signal?.aborted)throw options.signal.reason
  // Classify only errors that escaped collection; per-role failures stay holds.
  if(error instanceof Error&&error.message.startsWith('Factspan current native inventory:'))Object.assign(error,{
   abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false,
  })
  throw error
 }
}
