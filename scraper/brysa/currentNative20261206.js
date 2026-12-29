import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {activeHead,activeScripts,activeRecruitmentNavigationDeclarations,extractActiveDescription,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {buildHttpError} from '../../scraper-support/utils/fetch.js'

const HOME='https://brysa.ai/',ABOUT=HOME+'about-us',CONTACT=HOME+'contact-us'
const BOARD='https://null.zohorecruit.eu/jobs/Careers'
// Actual public employer website from the native board. Its normal 301 reaches
// the current Brysa publisher; the discovery search is not authority evidence.
const WEBSITE='https://www.brysa.co.uk/?utm_source=chatgpt.com'
const REDIRECT='https://brysa.ai/?utm_source=chatgpt.com'
const CLIENT_PROFILES=[
 {
  common:['https://static.zohocdn.com/recruit/javascript/career-website-common.67c9938d709580c6a75f8bc7b6538152.js','bebcd3250e6214b6af8dcd04eb3408dccf46c7ec0ab556b0a2eb0ea8947e66e3'],
  detailapply:['https://static.zohocdn.com/recruit/javascript/career-website-detailapply.032c54927f87a6f2c52fd1b0d077a85d.js','53eecc07ab0d72f92c72f5c978a7c74a17d679e145eb8f6ff4442e0f5cac5a75'],
 },
 {
  common:['https://static.zohocdn.com/recruit/javascript/career-website-common.bc1cf3578d906185d8d91593cb9457d7.js','12ca4d9c431013a541e0aaac189317f345198214b6cee216bbd83c5397c6aeff'],
  detailapply:['https://static.zohocdn.com/recruit/javascript/career-website-detailapply.19e80cc4f06aa2c7973032a68df6fcfb.js','6065a06933effe42771de2dff5f8ed4003b38371e85ae349475cdc33e4d00c7a'],
 },
]
const sha=value=>createHash('sha256').update(value).digest('hex')
const norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const current=(ok,message)=>{if(!ok)throw Error('Brysa current native inventory: '+message)}
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const bound=(value,fallback,max)=>{const n=value??fallback;current(Number.isInteger(n)&&n>0&&n<=max,'invalid source bound');return n}
const activeFrames=node=>(node.activeFrame===true?1:0)+(!node.inert?(node.children||[]).reduce((sum,child)=>sum+(typeof child==='object'?activeFrames(child):0),0):0)
const scopeKeys='applynow|blocktype|cvid|detaillayout|facetfields|is_chatbot_enabled|isenabled|issystem|layout|name|register|remote|sort_by|sort_order|subtitle|sysname|title|type'
const foreignCountries=new Set(['United Kingdom','United States','United States of America','Canada','Australia','Germany','France','Ireland','Netherlands','Singapore','Japan','New Zealand','South Africa','United Arab Emirates'])
const accessStatuses=new Set([401,403,429,451])
const accessTitle=/<title[^>]*>\s*(?:Just a moment|Vercel Security Checkpoint|Access denied|Attention required|Verify you are human)/i

function literal(node){
 if(node?.type==='Literal')return node.value
 if(node?.type==='ArrayExpression')return node.elements.map(literal)
 if(node?.type==='ObjectExpression'){
  const value={}
  for(const property of node.properties){
   current(property.type==='Property'&&!property.computed&&property.kind==='init'&&!property.method,'non-literal native configuration')
   const key=property.key.name??property.key.value
   current(typeof key==='string'&&!['__proto__','constructor','prototype'].includes(key)&&!Object.hasOwn(value,key),'ambiguous native configuration')
   value[key]=literal(property.value)
  }
  return value
 }
 throw Error('Brysa current native inventory: non-literal native data')
}

function publisher(html,url){
 const head=activeHead(html),doc=readNativeDocument(html)
 const expected=url===ABOUT?'About Brysa | Salesforce, AI & Digital Transformation Experts':url===CONTACT?'Get in Touch with Brysa for Crm and Salesforce Support Today':'Brysa AI | Salesforce Consulting, AI & Digital Transformation Experts'
 const canonical=url===ABOUT?ABOUT:url===CONTACT?CONTACT:HOME
 current(head.titles.join('|')===expected&&doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&new URL(n.attrs.href,url).href===canonical).length===1,'corporate publisher identity changed')
 current(/Salesforce/i.test(doc.text(doc.nodes(()=>true)[0])),'corporate publisher context missing')
 current(activeRecruitmentNavigationDeclarations(html).length===0,'additional corporate recruitment handoff is unreviewed')
 for(const node of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  const href=new URL(node.attrs.href,url),label=doc.text(node)
  if(/career|\bjobs?\b|\bopenings?\b|join (?:our team|us)/i.test(label)||/\/(?:careers?|jobs?|openings)(?:\/|$)/i.test(href.pathname)){
   current(href.origin===new URL(HOME).origin&&href.pathname==='/contact-us'||href.href===BOARD,'additional public recruitment link is unreviewed: '+href.href)
  }
 }
}

function employer(meta){
 current(plain(meta)&&meta.page_name==='Careers'&&meta.page_id==='43384000000321945'&&meta.source==='CareerSite'&&meta.employee_portal===false&&meta.list_url===BOARD,'native public page identity changed')
 current(!meta.external_url&&!meta.internal_list_url&&!meta.portal_user?.is_loggedin,'native public scope changed')
 const org=meta.org_info
 current(org?.company_name==='Brysa Limited'&&org.id==='43384000000321676'&&org.type==='internal'&&org.website===WEBSITE&&org.hide_company_name===false&&meta.hide_visit_website===false,'native employer identity changed')
 current(/Brysa Limited is a UK-based Salesforce consulting and implementation partner/.test(extractActiveDescription(org.description)),'native employer description changed')
}

function rendering(page,moduleMeta){
 const section=page?.detail?.section,blocks=section?.data
 current(Array.isArray(blocks)&&blocks.length===1&&plain(blocks[0]),'native rendering scope changed')
 const block=blocks[0]
 current(Object.keys(block).sort().join('|')===scopeKeys&&block.blocktype==='jobs'&&block.type==='jobs1'&&block.layout===3&&block.detaillayout===2&&block.isenabled===true&&block.cvid==='43384000000309799'&&block.sysname==='jobs'&&block.is_chatbot_enabled===false&&block.register===false&&block.sort_by==='43384000000310854'&&block.sort_order==='desc'&&JSON.stringify(block.facetfields)==='["43384000000310830"]','native rendering/filter scope changed')
 const links=section.header?.links
 current(Array.isArray(links)&&links.length===2&&links.every((link,index)=>link.linkto===['Home','Jobs'][index]&&link.name===link.linkto&&link.linktype===1&&link.issystem===true),'native navigation scope changed')
 current(section.header.social?.isenabled===false&&section.footer?.privacy_message===false,'native navigation scope changed')
 current(Array.isArray(moduleMeta),'native typed module missing')
 const modules=moduleMeta.filter(m=>m.api_name==='Job_Openings')
 current(modules.length===1&&modules[0].id==='43384000000310506','native typed module identity changed')
 const fields=modules[0].layouts?.flatMap(l=>l.sections?.flatMap(s=>s.fields||[])||[])||[]
 for(const [name,type] of [['Country','picklist'],['Date_Opened','date'],['Job_Description','richtext']])current(fields.filter(f=>f.api_name===name&&f.data_type===type).length===1,'native country/date/description field contract changed')
}

function rootName(node){while(node?.type==='MemberExpression')node=node.object;return node?.type==='Identifier'?node.name:null}
function noDataMutation(node){
 if(!node||typeof node!=='object')return
 if(node.type==='AssignmentExpression'||node.type==='UpdateExpression'){
  const target=node.left||node.argument,name=rootName(target)
  const permitted=target?.type==='MemberExpression'&&!target.computed&&target.object.name==='meta'&&['favicon_url','callback_url','listpage_callback_url'].includes(target.property.name)
  current(!['jobs','meta','moduleMeta','portalPageJson'].includes(name)||name==='meta'&&permitted,'unreviewed native data mutation')
 }
 if(node.type==='CallExpression'&&node.callee.type==='MemberExpression'&&['jobs','moduleMeta','portalPageJson'].includes(rootName(node.callee)))current(!['push','pop','shift','unshift','splice','sort','reverse','fill','copyWithin'].includes(node.callee.property.name??node.callee.property.value),'unreviewed native data mutation')
 for(const value of Object.values(node))if(Array.isArray(value))value.forEach(noDataMutation);else if(value&&typeof value==='object')noDataMutation(value)
}
function nativeScripts(html){
 const scripts=activeScripts(html)
 for(const script of scripts.filter(s=>/\b(?:jobs|moduleMeta|portalPageJson|meta)\s*(?:=|\[|\.)/.test(s)))noDataMutation(parse(script,{ecmaVersion:'latest'}))
 return scripts
}
const controllerUrls=(doc,kind)=>doc.nodes(n=>n.tag==='script'&&n.attrs.src?.includes('/career-website-'+kind+'.')).map(n=>n.attrs.src)
export function selectBrysaControllerProfile(doc){
 const common=controllerUrls(doc,'common')
 const clients=CLIENT_PROFILES.find(profile=>profile.common[0]===common[0])
 current(common.length===1&&clients,'native controller declaration changed')
 return structuredClone(clients)
}
const astShape=node=>JSON.stringify(node,(key,value)=>['start','end','raw'].includes(key)?undefined:value)
const expectedBoot=astShape(parse(`document.addEventListener("DOMContentLoaded", function() {
 initializeJobList();
 var module = store.pushPayload("module", moduleMeta);
 store.addField(moduleRecordMapping.Potentials.id, "$presence", "boolean", {"default":true});
 store.pushPayload(module[0].id, jobs);
 renderJobListing(module[0].id);
 CookieConsentUtil?.pushListPageGtmEvent(meta.page_name);
});`,{ecmaVersion:'latest'}).body[0])
function allNativeIds(node,id){
 return (node.attrs?.id===id?1:0)+(node.children||[]).reduce((sum,child)=>sum+(typeof child==='object'?allNativeIds(child,id):0),0)
}

function listing(html){
 const doc=readNativeDocument(html),root=doc.nodes(()=>true)[0],data={},scripts=nativeScripts(html)
 current(activeFrames(root)===0&&activeRecruitmentNavigationDeclarations(html).length===0,'additional native frame/handoff scope is unreviewed')
 // The initially hidden inputs are configuration, not hidden role content.
 // The pinned controller reads them, pushes the complete jobs array to its
 // store and renders one public layout. Show More advances a local index;
 // facets filter that same array without further inventory requests.
 for(const id of ['pageJson','moduleMeta','jobs','meta']){
  const nodes=doc.nodes(n=>n.attrs.id===id)
  current(nodes.length===1&&allNativeIds(root,id)===1&&nodes[0].tag==='input'&&nodes[0].attrs.type==='hidden','unique native configuration input required: '+id)
  data[id]=JSON.parse(nodes[0].attrs.value)
 }
 const boot=scripts.filter(s=>s.includes('initializeJobList('))
 current(boot.length===1,'native rendering initializer changed')
 const program=parse(boot[0],{ecmaVersion:'latest'}),initializers=program.body.filter(node=>node.type==='ExpressionStatement'&&node.expression.type==='CallExpression'&&node.expression.callee.type==='MemberExpression'&&node.expression.callee.object.name==='document'&&node.expression.callee.property.name==='addEventListener')
 current(initializers.length===1&&astShape(initializers[0])===expectedBoot,'native rendering initializer changed')
 current(doc.nodes(n=>n.attrs.id==='career-website-main').length===1,'native rendering target missing')
 data.clients=selectBrysaControllerProfile(doc)
 employer(data.meta);rendering(data.pageJson,data.moduleMeta)
 current(Array.isArray(data.jobs),'native inventory array missing')
 for(const row of data.jobs){
  current(plain(row)&&/^\d+$/.test(row.id)&&norm(row.Posting_Title).length>=3&&row.Posting_Title===row.Job_Opening_Name,'native listing identity missing')
  current(['Publish','Is_Locked','Keep_on_Career_Site'].every(key=>typeof row[key]==='boolean'),'native publication status missing')
 }
 current(new Set(data.jobs.map(r=>r.id)).size===data.jobs.length,'duplicate native identity')
 return data
}

// Exact public navigation helper from the pinned current controller.
export function detailUrl(row){
 const slug=encodeURIComponent(row.Posting_Title.replace(/["~`!@#$%^&*()=+[\]{}|:;<>\\/,.?'\s]+/g,'-'))
 return BOARD+'/'+row.id+'/'+slug+'?source=CareerSite'
}

function detailData(html,clients){
 const scripts=nativeScripts(html),blocks=scripts.filter(s=>/\bvar\s+jobs\s*=/.test(s))
 current(blocks.length===1,'one active native role declaration required')
 const program=parse(blocks[0],{ecmaVersion:'latest'}),wanted=new Set(['jobs','meta','moduleMeta','portalPageJson']),data={}
 for(const statement of program.body){
  if(statement.type!=='VariableDeclaration')continue
  for(const declaration of statement.declarations){
   const name=declaration.id.name;if(!wanted.has(name))continue
   current(!Object.hasOwn(data,name),'duplicate native data binding')
   if(name==='jobs'){
    const node=declaration.init
    current(node?.type==='CallExpression'&&!node.optional&&node.callee.type==='MemberExpression'&&!node.callee.computed&&node.callee.object.name==='JSON'&&node.callee.property.name==='parse'&&node.arguments.length===1,'native jobs must be literal JSON')
    data.jobs=JSON.parse(literal(node.arguments[0]))
   }else data[name]=literal(declaration.init)
  }
 }
 current(Object.keys(data).length===4&&Array.isArray(data.jobs)&&data.jobs.length===1,'native role payload missing or ambiguous')
 const doc=readNativeDocument(html)
 for(const [kind,[url]] of Object.entries(clients)){
  const declared=controllerUrls(doc,kind)
  current(declared.length===1&&declared[0]===url,'native controller declaration changed')
 }
 current(blocks[0].includes('initializeMeta(false,false);'),'native role initialization changed')
 return data
}

function description(html){
 current(typeof html==='string','full native description missing')
 const text=norm(extractActiveDescription(html)),doc=readNativeDocument(html),nodes=doc.nodes(()=>true)
 current(text.length>=600,'full active native description missing')
 const criteria=/^(?:Requirements|Key Requirements|Required Skills(?:\s*(?:&|and)\s*Experience)?|Required Skills and Qualifications|Qualifications|Preferred Qualifications|Eligibility)(?:\s*:)?$/i
 const labels=nodes.filter(n=>['h1','h2','h3','h4','p','div','b','strong'].includes(n.tag)&&criteria.test(doc.text(n)))
 current(labels.length>0,'full required native criteria missing')
 const bold=(node,text)=>['b','strong'].includes(node.tag)&&doc.text(node)===text||(node.children||[]).some(c=>typeof c==='object'&&bold(c,text))
 const heading=node=>/^h[1-6]$/.test(node.tag)||['p','div'].includes(node.tag)&&doc.text(node).length<=100&&bold(node,doc.text(node))
 const complete=labels.some(label=>{
  const start=nodes.indexOf(label),end=nodes.findIndex((node,index)=>index>start&&heading(node)&&doc.text(node)!==doc.text(label))
  const section=nodes.slice(start+1,end<0?nodes.length:end)
  const items=[...new Set(section.filter(n=>['li','p','div'].includes(n.tag)&&doc.text(n).length>=15&&doc.text(n).length<=800).map(n=>doc.text(n)))]
  if(items.length>=3&&items.join(' ').length>=180)return true
  // The native project-manager editor stored its complete document as text
  // inside one div, including literal bullet characters. Validate the actual
  // required-skills subsection, ending before preferred skills or benefits.
  return section.filter(n=>['p','div'].includes(n.tag)).some(node=>{
   const subsection=doc.text(node).match(/Required Skills and Qualifications:\s*([\s\S]*?)(?=Preferred Qualifications:|Why Join Us:|Benefits:|$)/i)?.[1]
   if(!subsection)return false
   const bullets=subsection.split('●').slice(1).map(norm).filter(value=>value.length>=20)
   return bullets.length>=3&&bullets.join(' ').length>=250
  })
 })
 current(complete,'required native criteria are incomplete')
 return text
}

function role(data,row,url){
 employer(data.meta);rendering(data.portalPageJson,data.moduleMeta)
 const job=data.jobs[0],canonical=data.meta.detail_url
 // The Process Associate page declares an ASCII canonical slug; navigation
 // includes its en dash. Both observed URLs identify the same native role.
 const asciiCanonical=detailUrl({...row,Posting_Title:row.Posting_Title.replace(/[–—]/g,'')})
 current(canonical===url||canonical===asciiCanonical,'native detail canonical identity differs')
 current(plain(job)&&job.id===row.id&&job.Posting_Title===row.Posting_Title&&job.Job_Opening_Name===row.Job_Opening_Name,'native detail/listing identity differs')
 current(['Publish','Is_Locked','Keep_on_Career_Site'].every(key=>job[key]===row[key]),'native publication status differs')
 if(!job.Publish){
  current(job.Keep_on_Career_Site===true&&job.$read_only_job===true,'unpublished native lifecycle is unqualified')
  return {closed:{jobId:job.id,title:job.Posting_Title,reason:'unpublished-retained-read-only-native-record'}}
 }
 // !Publish retained rows are filled; $read_only_job suppresses application.
 // Keep_on_Career_Site alone does not mark a published record as closed.
 current(job.Is_Locked===false&&job.$read_only_job!==true,'active native lifecycle is unqualified')
 current(typeof job.Country==='string'&&(job.Country==='India'||foreignCountries.has(job.Country))&&job.Country===row.Country&&norm(job.City)&&norm(job.City)===norm(row.City)&&norm(job.State)===norm(row.State),'native country/location is unknown or conflicting')
 current((job.Date_Opened??null)===(row.Date_Opened??null),'native listing/detail opening date differs')
 const opened=job.Date_Opened||null
 if(opened!==null)current(/^\d{4}-\d{2}-\d{2}$/.test(opened)&&Number.isFinite(Date.parse(opened))&&new Date(opened).toISOString().slice(0,10)===opened&&opened<=new Date().toISOString().slice(0,10),'native opening date invalid')
 current(!Object.keys(job).some(key=>/validthrough|closing.?date|expires|expiry/i.test(key)&&job[key]!=null&&job[key]!==''),'unreviewed native expiry')
 const text=description(job.Job_Description)
 if(job.Country!=='India')return {foreign:{jobId:job.id,title:job.Posting_Title,country:job.Country,sourceUrl:url,reason:'explicit-native-country-outside-India'}}
 return {job:{source:'brysa',company:'Brysa',jobId:job.id,title:job.Posting_Title,country:'India',countryCode:'IN',location:[job.City,job.State,job.Country].filter(Boolean).join(', '),jobDescription:text,description:text,
  sourceUrl:url,jobUrl:url,link:url,applyUrl:url,sourceCanonicalUrl:canonical,companyCareerPage:BOARD,postingDate:opened,sourcePostingDate:opened,sourcePostingDateField:'Date_Opened',closingDate:null,employmentType:job.Job_Type,sourceWorkExperience:job.Work_Experience,
  sourceCountryEvidence:{kind:'typed-native-listing-and-detail-country',listingCountry:row.Country,detailCountry:job.Country},sourceEmployerVerified:true,sourceDetailComplete:true,sourceDescriptionComplete:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,scrapedAt:new Date().toISOString()}}
}

export async function runCurrentBrysa({fetchImpl=globalThis.fetch,signal,maxDetails,maxJobs,maxRequests,sourceTimeoutMs}={}){
 const detailLimit=bound(maxDetails,40,100),requestLimit=bound(maxRequests,50,120),jobLimit=maxJobs==null?null:bound(maxJobs,40,100)
 const timeout=AbortSignal.timeout(bound(sourceTimeoutMs,120000,120000)),combined=signal?AbortSignal.any([signal,timeout]):timeout
 const receipts=[],jobs=[],heldRecords=[],closedRecords=[],foreignRecords=[];let requests=0
 async function read(url,allowEmployerRedirect=false){
  combined.throwIfAborted();current(++requests<=requestLimit,'source request bound reached')
  const response=await fetchImpl(url,{method:'GET',redirect:'manual',credentials:'omit',headers:{Accept:'text/html,application/javascript'},signal:AbortSignal.any([combined,AbortSignal.timeout(15000)])})
  if(response.status!==200&&!(allowEmployerRedirect&&response.status===301)){
   const error=buildHttpError(response,url);if(accessStatuses.has(response.status))error.abortRetries=true
   await response.body?.cancel().catch(()=>{});throw error
  }
  current(!response.url||response.url===url,'native HTTP response URL changed')
  const reader=response.body?.getReader(),chunks=[];let bytes=0
  if(reader)try{for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.length;current(bytes<=4*1024*1024,'response body bound reached');chunks.push(Buffer.from(part.value))}}finally{await reader.cancel().catch(()=>{})}
  combined.throwIfAborted();const body=Buffer.concat(chunks).toString(),location=response.headers.get('location')
  if(['cf-mitigated','x-amzn-waf-action','x-vercel-mitigated'].some(name=>response.headers.get(name)?.toLowerCase()==='challenge')||accessTitle.test(body)){
   throw Object.assign(Error('Brysa public access challenge for '+url),{status:response.status,failureKind:'blocked_or_access_denied',softFailure:true,upstreamOutage:true,abortRetries:true})
  }
  receipts.push({url,method:'GET',status:response.status,location,bytes,sha256:sha(body)})
  if(allowEmployerRedirect){current(response.status===301&&location===REDIRECT,'native employer website redirect changed');return body}
  return body
 }
 for(const url of [HOME,ABOUT,CONTACT])publisher(await read(url),url)
 const opening=listing(await read(BOARD));current(opening.jobs.length<=detailLimit,'native inventory exceeds detail bound')
 await read(opening.meta.org_info.website,true);publisher(await read(REDIRECT),HOME)
 const {common:[commonUrl,commonHash],detailapply:[detailUrlToVerify,detailHash]}=opening.clients
 current(sha(await read(commonUrl))===commonHash,'unreviewed native common controller')
 let detailClientRead=false
 for(const row of opening.jobs){
  const url=detailUrl(row),html=await read(url);let data
  try{data=detailData(html,opening.clients)}catch(error){if(combined.aborted)throw error;heldRecords.push({jobId:row.id,title:row.Posting_Title,reason:error.message});continue}
  if(!detailClientRead){current(sha(await read(detailUrlToVerify))===detailHash,'unreviewed native detail controller');detailClientRead=true}
  try{const value=role(data,row,url);if(value.job)jobs.push(value.job);else if(value.closed)closedRecords.push(value.closed);else foreignRecords.push(value.foreign)}
  catch(error){if(combined.aborted||error.abortRetries||[403,429].includes(error.status))throw error;heldRecords.push({jobId:row.id,title:row.Posting_Title,reason:error.message})}
 }
 const closing=listing(await read(BOARD))
 current(JSON.stringify(opening)===JSON.stringify(closing),'closing native inventory/configuration changed')
 if(jobLimit&&jobs.length>jobLimit)for(const job of jobs.splice(jobLimit))heldRecords.push({jobId:job.jobId,title:job.title,reason:'source-result-bound-reached'})
 const complete=heldRecords.length===0
 for(const job of jobs){job.sourceListingComplete=complete;job.sourceScopeComplete=complete;job.lifecycleCleanupAllowed=complete}
 const audit={source:'brysa',scope:'complete-current-Brysa-Limited-public-native-board-India-inventory',nativeInventoryCount:opening.jobs.length,activeNativeInventoryCount:opening.jobs.filter(r=>r.Publish).length,indiaRecords:complete?jobs.length:null,knownIndiaRecords:opening.jobs.filter(r=>r.Publish&&r.Country==='India').length,foreignRecords,closedRecords,heldRecords,detailsRead:opening.jobs.length,returnedJobs:jobs.length,observedInventoryComplete:true,qualifiedInventoryComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,employerWebsite:WEBSITE,employerWebsiteRedirect:REDIRECT,receipts}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):(jobs.length?'discovery-only':'coverage-gap'),surface:BOARD,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:requests,reportedTotal:complete?jobs.length:opening.jobs.length,indiaFacetCount:audit.indiaRecords,verifiedAt:new Date().toISOString(),reason:'verified-native-employer-and-public-Zoho-board; '+(complete?'complete-public-India-inventory':'native-records-held')})
}
