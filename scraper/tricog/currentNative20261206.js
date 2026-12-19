import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {activeHead,activeScripts,activeIframeDeclarations,activeRecruitmentNavigationDeclarations,extractActiveDescription,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {buildHttpError} from '../../scraper-support/utils/fetch.js'

const PAGE='https://tricog.com/careers/',TENANT='https://tricog.zohorecruit.com'
const INVENTORY=TENANT+'/recruit/v2/public/Job_Openings?pagename=Careers&source=CareerSite'
const WIDGET='https://static.zohocdn.com/recruit/embed_careers_site/javascript/v1.1/embed_jobs.js'
const WIDGET_SHA='854825e083f61b7d9e413473a57be237bc6d54b615b4317ac9f754e596696c5f'
const CLIENTS=[
 ['https://static.zohocdn.com/recruit/javascript/career-website-common.67c9938d709580c6a75f8bc7b6538152.js','bebcd3250e6214b6af8dcd04eb3408dccf46c7ec0ab556b0a2eb0ea8947e66e3'],
 ['https://static.zohocdn.com/recruit/javascript/career-website-detailapply.032c54927f87a6f2c52fd1b0d077a85d.js','53eecc07ab0d72f92c72f5c978a7c74a17d679e145eb8f6ff4442e0f5cac5a75'],
]
const sha=value=>createHash('sha256').update(value).digest('hex'),norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const current=(ok,message)=>{if(!ok)throw Error('Tricog current native inventory: '+message)}
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const bound=(value,fallback,max)=>{const n=value??fallback;current(Number.isInteger(n)&&n>0&&n<=max,'invalid source bound');return n}
const activeFrames=node=>(node.activeFrame===true?1:0)+(!node.inert?(node.children||[]).reduce((sum,child)=>sum+(typeof child==='object'?activeFrames(child):0),0):0)

// Decode only literal syntax. No publisher JavaScript, application method, or
// candidate endpoint is executed by this source.
function literal(node){
 if(node?.type==='Literal')return node.value
 if(node?.type==='ArrayExpression')return node.elements.map(literal)
 if(node?.type==='ObjectExpression'){
  const result={}
  for(const property of node.properties){current(property.type==='Property'&&!property.computed&&property.kind==='init'&&!property.method,'non-literal native configuration');const key=property.key.name??property.key.value;current(typeof key==='string'&&!['__proto__','prototype','constructor'].includes(key)&&!Object.hasOwn(result,key),'ambiguous native configuration');result[key]=literal(property.value)}
  return result
 }
 throw Error('Tricog current native inventory: non-literal native data')
}

function publisher(html){
 const doc=readNativeDocument(html),scripts=activeScripts(html),boot=scripts.filter(s=>s.includes('rec_embed_js.load'))
 current(activeHead(html).titles.join('|')==='cardiac care technology careers | Tricog Health','corporate publisher identity changed')
 current(doc.nodes(n=>/^h[1-6]$/.test(n.tag)&&doc.text(n)==='Careers').length===1,'active careers heading missing')
 current(doc.nodes(n=>n.attrs.id==='rec_job_listing_div').length===1,'active native widget missing')
 current(boot.length===1&&doc.nodes(n=>n.tag==='script'&&n.attrs.src===WIDGET).length===1,'declared native widget changed')
 const program=parse(boot[0],{ecmaVersion:'latest'}),expression=program.body[0]?.expression
 current(program.body.length===1&&expression?.type==='CallExpression'&&expression.callee.type==='MemberExpression'&&!expression.callee.computed&&expression.callee.object.name==='rec_embed_js'&&expression.callee.property.name==='load'&&expression.arguments.length===1,'native widget configuration is not literal')
 const config=literal(expression.arguments[0])
 current(config.widget_id==='rec_job_listing_div'&&config.site===TENANT&&config.page_name==='Careers'&&config.source==='CareerSite'&&Object.keys(config).sort().join('|')==='brand_color|empty_job_msg|page_name|site|source|widget_id','native widget tenant, page or filter scope changed')
 current(activeFrames(doc.nodes(()=>true)[0])===0&&activeIframeDeclarations(html).length===0&&activeRecruitmentNavigationDeclarations(html).length===0,'additional public recruitment handoff is unreviewed')
 for(const n of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  const href=new URL(n.attrs.href,PAGE),label=doc.text(n)
  if(/career|job|position|opening|\bapply\b|join us/i.test(label)||!n.attrs.href.startsWith('#')&&/\/(?:careers?|jobs?)(?:\/|$)/i.test(href.pathname))current(href.href===PAGE||href.href==='mailto:careers@tricog.com','additional public recruitment link is unreviewed: '+href.href)
 }
}

function listing(body){
 let data;try{data=JSON.parse(body)}catch{throw Error('Tricog current native inventory: invalid native inventory JSON')}
 current(plain(data)&&data.code==='success'&&Array.isArray(data.data)&&plain(data.info)&&data.info.page_name==='Careers'&&data.info.layout===1,'successful unfiltered native inventory missing')
 current(Object.keys(data).sort().join('|')==='code|data|info'&&!Object.keys(data.info).some(key=>/page|cursor|offset|total|more/i.test(key)&&key!=='page_name'),'unreviewed native pagination')
 current(data.info.fields?.some(f=>f.api_name==='Country'&&f.field_label==='Country'),'native country field missing')
 for(const row of data.data){
  current(plain(row)&&/^\d+$/.test(row.id)&&norm(row.Posting_Title).length>=3&&row.Posting_Title===row.Job_Opening_Name,'native listing identity missing')
  current(typeof row.Publish==='boolean'&&typeof row.Is_Locked==='boolean'&&typeof row.Keep_on_Career_Site==='boolean','native publication status missing')
  current(typeof row.$url==='string'&&new RegExp('^https://tricog\\.zohorecruit\\.com/jobs/Careers/'+row.id+'/[A-Za-z0-9-]+\\?source=CareerSite$').test(row.$url),'native detail URL is not employer declared')
 }
 current(new Set(data.data.map(r=>r.id)).size===data.data.length&&new Set(data.data.map(r=>r.$url)).size===data.data.length,'duplicate native identity')
 return data.data
}

function detailData(html){
 const scripts=activeScripts(html),blocks=scripts.filter(s=>/\bvar\s+jobs\s*=/.test(s))
 current(blocks.length===1,'one active native job data declaration required')
 const program=parse(blocks[0],{ecmaVersion:'latest'}),wanted=new Set(['jobs','meta','moduleMeta','portalPageJson']),values={}
 function rootName(node){while(node?.type==='MemberExpression')node=node.object;return node?.type==='Identifier'?node.name:null}
 function inspect(node){
  if(!node||typeof node!=='object')return
  if(node.type==='AssignmentExpression'||node.type==='UpdateExpression'){
   const target=node.left||node.argument,name=rootName(target)
   const permittedMeta=target?.type==='MemberExpression'&&!target.computed&&target.object.name==='meta'&&['favicon_url','callback_url','listpage_callback_url'].includes(target.property.name)
   current(!wanted.has(name)||name==='meta'&&permittedMeta,'unreviewed native data mutation')
  }
  if(node.type==='CallExpression'&&node.callee.type==='MemberExpression'&&['jobs','moduleMeta','portalPageJson'].includes(rootName(node.callee)))current(!['push','pop','shift','unshift','splice','sort','reverse','fill','copyWithin'].includes(node.callee.property.name),'unreviewed native data mutation')
  for(const value of Object.values(node))if(Array.isArray(value))value.forEach(inspect);else if(value&&typeof value==='object')inspect(value)
 }
 inspect(program)
 for(const other of scripts.filter(s=>s!==blocks[0]&&/\b(?:jobs|moduleMeta|portalPageJson)\s*(?:=|\[|\.)|\bmeta\s*(?:=|\[|\.)/.test(s)))inspect(parse(other,{ecmaVersion:'latest'}))
 for(const statement of program.body){
  if(statement.type!=='VariableDeclaration')continue
  for(const declaration of statement.declarations){
   if(!wanted.has(declaration.id.name))continue
   const name=declaration.id.name;current(!Object.hasOwn(values,name),'duplicate native data binding')
   if(name==='jobs'){
    const node=declaration.init
    current(node?.type==='CallExpression'&&!node.optional&&node.callee.type==='MemberExpression'&&!node.callee.computed&&node.callee.object.name==='JSON'&&node.callee.property.name==='parse'&&node.arguments.length===1,'native jobs must be literal JSON')
    values.jobs=JSON.parse(literal(node.arguments[0]))
   }else values[name]=literal(declaration.init)
  }
 }
 current(Object.keys(values).length===4&&Array.isArray(values.jobs)&&values.jobs.length===1,'native role payload missing or ambiguous')
 const declarations=readNativeDocument(html).nodes(n=>n.tag==='script'&&n.attrs.src).map(n=>n.attrs.src)
 current(CLIENTS.every(([url])=>declarations.filter(src=>src===url).length===1),'native detail controller declaration changed')
 current(blocks[0].includes('initializeMeta(false,false);'),'native role initialization changed')
 return values
}

function description(html){
 current(typeof html==='string','full native description missing')
 const text=norm(extractActiveDescription(html)),doc=readNativeDocument(html)
 current(text.length>=600,'full active native description missing')
 const nodes=doc.nodes(()=>true),labels=nodes.filter(n=>['h1','h2','h3','h4','p','div','b','strong'].includes(n.tag)&&/^(?:Required Skills & Experience|Required skill set:|Competencies|Technical and Functional)$/.test(doc.text(n)))
 current(labels.length>0,'full required native criteria missing')
 const boldHeading=(node,label)=>['b','strong'].includes(node.tag)&&doc.text(node)===label||(node.children||[]).some(child=>typeof child==='object'&&boldHeading(child,label))
 const heading=node=>/^h[1-6]$/.test(node.tag)||['p','div'].includes(node.tag)&&doc.text(node).length<=100&&boldHeading(node,doc.text(node))
 const complete=labels.some(label=>{
  const start=nodes.indexOf(label),next=nodes.findIndex((n,index)=>index>start&&heading(n)&&doc.text(n)!==doc.text(label))
  const items=[...new Set(nodes.slice(start+1,next<0?nodes.length:next).filter(n=>['li','p','div'].includes(n.tag)&&doc.text(n).length>=20&&doc.text(n).length<=600).map(n=>doc.text(n)))]
  return items.length>=3&&items.join(' ').length>=250
 })
 current(complete,'required native criteria are incomplete')
 return text
}

function role(data,row){
 const {jobs,meta,moduleMeta,portalPageJson}=data,job=jobs[0]
 current(meta.page_name==='Careers'&&meta.detail_url===row.$url&&meta.source==='CareerSite'&&meta.employee_portal===false&&meta.page_id==='729596000000450668','native public page identity changed')
 current(meta.org_info?.company_name==='Tricog Health Pvt. Ltd.'&&meta.org_info.id==='729596000000450522'&&meta.org_info.website==='www.tricog.com'&&meta.org_info.type==='internal','native employer identity changed')
 const blocks=portalPageJson.detail?.section?.data
 current(Array.isArray(blocks)&&blocks.length===1&&blocks[0].blocktype==='jobs'&&blocks[0].isenabled===true&&blocks[0].detaillayout===2,'native detail rendering contract changed')
 current(plain(job)&&job.id===row.id&&job.Posting_Title===row.Posting_Title&&job.Job_Opening_Name===row.Job_Opening_Name,'native detail/listing identity differs')
 current(job.Publish===row.Publish&&job.Is_Locked===row.Is_Locked&&job.Keep_on_Career_Site===row.Keep_on_Career_Site,'native publication status differs')
 // The reviewed widget explicitly marks !Publish records as Position filled;
 // the declared detail controller suppresses apply for $read_only_job.
 if(!job.Publish){current(job.Keep_on_Career_Site===true&&job.$read_only_job===true,'unpublished native lifecycle is unqualified');return {closed:{jobId:job.id,title:job.Posting_Title,reason:'unpublished-retained-read-only-native-record',nativeStatus:job.Job_Opening_Status}}}
 current(job.Is_Locked===false&&job.$read_only_job!==true&&job.Job_Opening_Status==='In-progress','active native lifecycle is unqualified')
 current(row.Country==='India'&&job.Country==='India'&&norm(row.City)===norm(job.City),'native country/location is unknown, conflicting, or outside the reviewed India contract')
 const fields=moduleMeta.find(m=>m.api_name==='Job_Openings')?.layouts?.flatMap(l=>l.sections?.flatMap(s=>s.fields||[])||[])||[]
 current(fields.some(f=>f.api_name==='Date_Opened'&&f.field_label==='Date Opened'&&f.data_type==='date')&&fields.some(f=>f.api_name==='Job_Description'&&f.data_type==='richtext'),'native date/description field contract changed')
 current(typeof job.Date_Opened==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(job.Date_Opened)&&Number.isFinite(Date.parse(job.Date_Opened))&&new Date(job.Date_Opened).toISOString().slice(0,10)===job.Date_Opened&&job.Date_Opened<=new Date().toISOString().slice(0,10),'native opening date missing or invalid')
 current(!['validThrough','closing_date','expires_at'].some(k=>job[k]!=null&&job[k]!==''),'unreviewed native expiry')
 const text=description(job.Job_Description)
 return {job:{source:'tricog',company:'Tricog',jobId:job.id,title:job.Posting_Title,country:'India',countryCode:'IN',location:[job.City,job.State,'India'].filter(Boolean).join(', '),jobDescription:text,description:text,
  sourceUrl:row.$url,jobUrl:row.$url,link:row.$url,applyUrl:row.$url,companyCareerPage:PAGE,postingDate:job.Date_Opened,sourcePostingDate:job.Date_Opened,sourcePostingDateField:'Date_Opened',closingDate:null,employmentType:job.Job_Type,
  sourceCountryEvidence:{kind:'declared-native-listing-and-detail-country',listingCountry:row.Country,detailCountry:job.Country},sourceEmployerVerified:true,sourceDetailComplete:true,sourceDescriptionComplete:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,scrapedAt:new Date().toISOString()}}
}

export async function runCurrentTricog({fetchImpl=globalThis.fetch,signal,maxDetails,maxJobs,maxRequests,sourceTimeoutMs}={}){
 const detailLimit=bound(maxDetails,40,100),requestLimit=bound(maxRequests,50,120),jobLimit=maxJobs==null?null:bound(maxJobs,40,100)
 const timeout=AbortSignal.timeout(bound(sourceTimeoutMs,120000,120000)),combined=signal?AbortSignal.any([signal,timeout]):timeout
 const receipts=[],jobs=[],closedRecords=[],heldRecords=[];let requests=0
 async function read(url){
  combined.throwIfAborted();current(++requests<=requestLimit,'source request bound reached')
  const response=await fetchImpl(url,{method:'GET',redirect:'error',credentials:'omit',headers:{Accept:'text/html,application/json,application/javascript'},signal:AbortSignal.any([combined,AbortSignal.timeout(15000)])})
  if(response.status!==200){const error=buildHttpError(response,url);if([403,429].includes(response.status))error.abortRetries=true;await response.body?.cancel().catch(()=>{});throw error}
  current(!response.url||response.url===url,'native HTTP response URL changed')
  const reader=response.body?.getReader(),chunks=[];let bytes=0
  if(reader)try{for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.length;current(bytes<=4*1024*1024,'response body bound reached');chunks.push(Buffer.from(part.value))}}finally{await reader.cancel().catch(()=>{})}
  combined.throwIfAborted();const body=Buffer.concat(chunks).toString();receipts.push({url,method:'GET',status:200,bytes,sha256:sha(body)});return body
 }
 publisher(await read(PAGE));current(sha(await read(WIDGET))===WIDGET_SHA,'unreviewed native widget controller')
 const opening=listing(await read(INVENTORY));current(opening.length<=detailLimit,'native inventory exceeds detail bound')
 let clientsRead=false
 for(const row of opening){
  const html=await read(row.$url)
  let data
  try{data=detailData(html)}catch(error){if(combined.aborted)throw error;heldRecords.push({jobId:row.id,title:row.Posting_Title,reason:error.message});continue}
  // A controller change invalidates this source's reviewed rendering contract;
  // stop here instead of retrying that same controller for each later role.
  if(!clientsRead){for(const [url,hash] of CLIENTS)current(sha(await read(url))===hash,'unreviewed native detail controller');clientsRead=true}
  try{
   const result=role(data,row);if(result.job)jobs.push(result.job);else closedRecords.push(result.closed)
  }catch(error){if(combined.aborted||error.abortRetries||error.status===403||error.status===429)throw error;heldRecords.push({jobId:row.id,title:row.Posting_Title,reason:error.message})}
 }
 const closing=listing(await read(INVENTORY));current(JSON.stringify(opening)===JSON.stringify(closing),'closing native inventory changed')
 if(jobLimit&&jobs.length>jobLimit)for(const job of jobs.splice(jobLimit))heldRecords.push({jobId:job.jobId,title:job.title,reason:'source-result-bound-reached'})
 const complete=heldRecords.length===0
 for(const job of jobs){job.sourceListingComplete=complete;job.sourceScopeComplete=complete;job.lifecycleCleanupAllowed=complete}
 const audit={source:'tricog',scope:'complete-current-first-party-declared-Zoho-widget-public-inventory',nativeInventoryCount:opening.length,activeNativeInventoryCount:opening.filter(r=>r.Publish).length,indiaRecords:complete?jobs.length:null,knownIndiaRecords:opening.filter(r=>r.Publish&&r.Country==='India').length,foreignRecords:0,closedRecords,heldRecords,detailsRead:opening.length,returnedJobs:jobs.length,observedInventoryComplete:true,qualifiedInventoryComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,receipts}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):(jobs.length?'discovery-only':'coverage-gap'),surface:PAGE,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:requests,reportedTotal:complete?jobs.length:opening.length,indiaFacetCount:audit.indiaRecords,verifiedAt:new Date().toISOString(),reason:'declared-public-Zoho-widget-and-native-details; '+(complete?'complete-public-India-inventory':'native-records-held')})
}
