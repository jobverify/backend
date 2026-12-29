import {createHash} from 'node:crypto'
import {activeHead,extractActiveDescription,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {buildHttpError,isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'

const LIST='https://baserow.io/jobs'
const clients=new Map([
 ['https://baserow.io/_nuxt/C5lzQxro.js','617143ed1e06a8fe1198a9d6468599c5d558fac1af78744fe3675daa9731dfb4'],
 ['https://baserow.io/_nuxt/BcAoa5gf.js','11669c1ea726c087a4391e7a343f9006a13aed0ea8f6cb396019f634a941c04c'],
 ['https://baserow.io/_nuxt/CThEA9Y2.js','c8de67b0c53b9cd9ddddb42df16f2558cdae3adc4f504b089e146e289cd86ef3'],
])
const norm=value=>String(value??'').replace(/\s+/g,' ').trim(),sha=value=>createHash('sha256').update(value).digest('hex')
const current=(condition,message)=>{if(!condition)throw new Error('Baserow current native inventory: '+message)}
const one=(nodes,label)=>{current(nodes.length===1,'one active '+label+' is required');return nodes[0]}
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const bound=(value,fallback,ceiling)=>{const n=value??fallback;current(Number.isInteger(n)&&n>0&&n<=ceiling,'invalid source bound');return n}

// Decode only the requested page's JSON references. Do not execute Nuxt scripts,
// deserialize application state, or follow the CMS's localhost metadata URLs.
function nativePage(html,url,routeTitle){
 const doc=readNativeDocument(html),path=new URL(url).pathname
 const title=activeHead(html).titles,canonical=doc.nodes(node=>node.tag==='link'&&node.attrs.rel==='canonical')
 const sites=doc.nodes(node=>node.tag==='meta'&&node.attrs.property==='og:site_name')
 const displayed=doc.nodes(node=>node.tag==='meta'&&node.attrs.property==='og:title')
 const routeTitleVerified=title[0]===routeTitle&&sites.length===1&&sites[0].attrs.content==='Baserow'
  &&displayed.length===1&&displayed[0].attrs.content===routeTitle
 current(title.length===1&&(title[0]==='Baserow'||routeTitleVerified)&&canonical.length===1&&canonical[0].attrs.href===url,'publisher title/canonical identity changed')
 const payload=one(doc.nodes(node=>node.tag==='script'&&node.attrs.id==='__NUXT_DATA__'&&node.attrs.type==='application/json'&&node.attrs['data-ssr']==='true'),'Nuxt page payload')
 let values;try{values=JSON.parse(payload.raw)}catch{throw new Error('Baserow current native inventory: invalid Nuxt JSON payload')}
 current(Array.isArray(values)&&values.length>4&&values.length<=20000,'invalid Nuxt reference table')
 const raw=index=>{current(Number.isInteger(index)&&index>=0&&index<values.length,'invalid Nuxt reference');return values[index]}
 const unwrap=index=>{let value=raw(index),depth=0;while(Array.isArray(value)&&['ShallowReactive','Reactive'].includes(value[0])){current(value.length===2&&++depth<10,'invalid Nuxt wrapper');value=raw(value[1])}return value}
 const root=unwrap(0);current(plain(root)&&raw(root.serverRendered)===true&&raw(root.path)===path,'Nuxt rendered page identity changed')
 const data=unwrap(root.data),key='cms-page-'+path
 current(plain(data)&&Object.hasOwn(data,key),'current route native data missing')
 let reads=0
 function decode(index,stack=new Set()){
  current(++reads<=10000&&stack.size<25&&!stack.has(index),'native page reference bound or cycle')
  const value=raw(index)
  if(value===null||typeof value!=='object')return value
  const next=new Set(stack);next.add(index)
  if(Array.isArray(value)){
   current(value.every(ref=>Number.isInteger(ref)),'unreviewed native page array encoding')
   return value.map(ref=>decode(ref,next))
  }
  current(Object.keys(value).every(name=>!['__proto__','prototype','constructor'].includes(name)),'unsafe native page key')
  return Object.fromEntries(Object.entries(value).map(([name,ref])=>[name,decode(ref,next)]))
 }
 const page=decode(data[key]);current(plain(page)&&Number.isSafeInteger(page.id)&&page.id>0&&plain(page.meta),'native CMS page identity missing')
 return {doc,page}
}

function listing(html){
 const {doc,page}=nativePage(html,LIST,'Jobs')
 current(page.meta.type==='saas_cms.JobsListingPage'&&page.meta.slug==='jobs'&&page.title==='Jobs'&&page.intro_title==='Jobs','native jobs listing identity changed')
 current(Array.isArray(page.jobs)&&page.jobs.length<=100,'native full jobs array missing or exceeds bound')
 const renderers=doc.nodes(node=>node.tag==='link'&&node.attrs.rel==='modulepreload'&&node.attrs.as==='script')
  .map(node=>new URL(node.attrs.href||'',LIST).href).filter(url=>clients.has(url))
 current(renderers.length===1,'current reviewed renderer is not declared uniquely')
 const container=one(doc.nodes(node=>doc.hasClass(node,'job-listing__jobs')),'rendered jobs listing')
 current(doc.nodes(node=>['button','select','input','iframe'].includes(node.tag),container).length===0,'unreviewed listing pagination/control')
 const rendered=doc.nodes(node=>doc.hasClass(node,'job-listing__job'),container),paths=new Set()
 current(rendered.length===page.jobs.length,'native/rendered listing membership differs')
 const rows=page.jobs.map((row,index)=>{
  current(plain(row)&&typeof row.name==='string'&&norm(row.name).length>=3&&typeof row.location==='string'&&norm(row.location),'native role title/location missing')
  current(typeof row.path==='string'&&/^\/jobs\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.path)&&!paths.has(row.path),'invalid or duplicate native role path')
  paths.add(row.path)
  const card=rendered[index],links=doc.nodes(node=>node.tag==='a',card),heading=one(links.filter(node=>doc.hasClass(node,'job-listing__job-title-link')),'rendered role title')
  const info=one(doc.nodes(node=>doc.hasClass(node,'job-listing__job-info'),card),'rendered role location'),location=one(doc.nodes(node=>node.tag==='strong',info),'rendered location label')
  current(links.length===2&&links.every(node=>node.attrs.href===row.path)&&doc.text(heading)===norm(row.name)&&links.some(node=>doc.text(node)==='Apply')&&doc.text(location)===norm(row.location),'native/rendered role title, location or link differs')
  return row
 })
 current(doc.nodes(node=>node.tag==='a',container).length===rows.length*2,'unreviewed listing handoff or pagination link')
 const allowed=new Set([LIST,...rows.map(row=>new URL(row.path,LIST).href)])
 for(const anchor of doc.nodes(node=>node.tag==='a'&&node.attrs.href)){
  const url=new URL(anchor.attrs.href,LIST)
  if(/\b(?:jobs?|careers?|openings?|positions?|opportunities|apply)\b/i.test(doc.text(anchor))
   ||/^\/jobs(?:\/|$)/.test(url.pathname)||/greenhouse|lever\.co|ashbyhq|myworkdayjobs/i.test(url.hostname)){
   current(allowed.has(url.href),'additional recruitment handoff leaves native inventory scope unqualified')
  }
 }
 return {page,rows,renderer:renderers[0]}
}

function detail(html,row,listingId){
 const url=new URL(row.path,LIST).href,{doc,page}=nativePage(html,url,row.name)
 current(page.meta.type==='saas_cms.JobDetailPage'&&page.meta.slug===row.path.split('/').at(-1)
  &&page.meta.parent?.id===listingId&&page.meta.parent?.meta?.type==='saas_cms.JobsListingPage','native detail identity or parent scope differs')
 current(page.title===row.name&&page.name===row.name&&page.location===row.location,'native detail identity/title/location disagrees with listing')
 const title=one(doc.nodes(node=>node.tag==='h1'&&doc.hasClass(node,'saas-blog-post__title')),'detail title')
 const info=one(doc.nodes(node=>doc.hasClass(node,'saas-blog-post__info')),'detail location'),location=one(doc.nodes(node=>node.tag==='strong',info),'detail location label')
 const container=one(doc.nodes(node=>doc.hasClass(node,'saas-blog-post__content')),'detail description'),author=one(doc.nodes(node=>doc.hasClass(node,'post-author__content')),'detail recruitment contact')
 current(doc.text(title)===norm(row.name)&&doc.text(location)===norm(row.location),'rendered detail title/location differs')
 current(typeof page.author_text==='string'&&doc.text(author)===norm(page.author_text)&&/\bjobs@baserow\.io\b/.test(page.author_text),'native employer recruitment contact changed')
 const description=doc.text(container)
 current(typeof page.content==='string'&&!/<(?:style|link)\b/i.test(page.content)&&description.length>=500&&description===norm(extractActiveDescription(page.content)),'active full native description incomplete or differs')
 const blocks=doc.nodes(node=>['h2','li'].includes(node.tag),container),isRequired=node=>node.tag==='h2'&&/^Who you are \/ What we[’']re looking for:$/i.test(doc.text(node))
 current(blocks.filter(isRequired).length===1,'full required criteria section missing or ambiguous')
 const start=blocks.findIndex(isRequired)
 const after=blocks.slice(start+1),end=after.findIndex(node=>node.tag==='h2'),criteria=(end<0?after:after.slice(0,end)).filter(node=>node.tag==='li').map(node=>doc.text(node))
 current(criteria.length>=2&&criteria.join(' ').length>=100,'full required criteria content incomplete')
 const residences=criteria.map(text=>text.match(/^You are based in (Europe|India)\.$/)).filter(Boolean)
 current(residences.length===1,'mandatory role residence is unknown')
 const residence=residences[0][1]
 current(new RegExp('^Remote\\s*[—-]\\s*'+residence+'$').test(norm(row.location)),'mandatory residence conflicts with native role location')
 return {page,description,residence,url}
}

async function collectCurrentBaserow({fetchImpl=globalThis.fetch,signal,maxDetails,maxJobs,maxRequests,sourceTimeoutMs}={}){
 const detailLimit=bound(maxDetails,40,100),requestLimit=bound(maxRequests,48,110),jobLimit=maxJobs==null?null:bound(maxJobs,40,100)
 const timeout=AbortSignal.timeout(bound(sourceTimeoutMs,90000,120000)),combined=signal?AbortSignal.any([signal,timeout]):timeout
 const receipts=[],jobs=[],heldRecords=[],foreignCountryEvidence=[],detailIds=new Set();let requests=0,indiaRecords=0,foreignRecords=0
 async function read(url){
  combined.throwIfAborted();current(++requests<=requestLimit,'source request bound reached')
  const response=await fetchImpl(url,{method:'GET',redirect:'error',credentials:'omit',headers:{Accept:'text/html,application/javascript','User-Agent':'JobverifyScraper/1.0'},signal:AbortSignal.any([combined,AbortSignal.timeout(15000)])})
  if(response.status!==200||isHttpAccessChallenge(response)){const error=buildHttpError(response,url);if([403,429].includes(response.status))error.abortRetries=true;await response.body?.cancel().catch(()=>{});throw error}
  current(!response.url||response.url===url,'native HTTP response identity changed')
  const reader=response.body?.getReader(),chunks=[];let bytes=0
  if(reader)try{for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.length;current(bytes<=6*1024*1024,'native response body bound reached');chunks.push(Buffer.from(part.value))}}finally{await reader.cancel().catch(()=>{})}
  combined.throwIfAborted();const body=Buffer.concat(chunks).toString()
  receipts.push({url,status:200,bytes,sha256:sha(body)});return body
 }
 const opening=listing(await read(LIST))
 current(opening.rows.length<=detailLimit,'native detail bound reached')
 current(sha(await read(opening.renderer))===clients.get(opening.renderer),'unreviewed complete-inventory renderer client')
 for(const row of opening.rows){
  const html=await read(new URL(row.path,LIST).href)
  try{
   const resolved=detail(html,row,opening.page.id),{page,description,residence,url}=resolved
   current(!detailIds.has(page.id),'duplicate native detail identity');detailIds.add(page.id)
   const countryEvidence={kind:'mandatory-required-residence-and-matching-native-role-location',requiredResidence:residence,location:row.location,detailUrl:url}
   if(residence==='Europe'){foreignRecords++;foreignCountryEvidence.push({jobId:String(page.id),title:row.name,...countryEvidence});continue}
   indiaRecords++
   jobs.push({source:'baserow',company:'Baserow',title:row.name,jobId:String(page.id),country:'India',countryCode:'IN',city:null,location:row.location,locations:[row.location],remoteStatus:'Remote',
    sourceUrl:url,jobUrl:url,link:url,applyUrl:url,companyCareerPage:LIST,jobDescription:description,description,postingDate:null,closingDate:null,
    sourcePageFirstPublishedAt:page.meta.first_published_at||null,sourceCountryEvidence:countryEvidence,sourceEmployerVerified:true,sourceDetailComplete:true,sourceDescriptionComplete:true,
    sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,scrapedAt:new Date().toISOString()})
  }catch(error){if(combined.aborted||error.abortRetries)throw error;heldRecords.push({path:row.path,title:row.name,reason:error.message})}
 }
 const closing=listing(await read(LIST))
 current(opening.page.id===closing.page.id&&opening.renderer===closing.renderer&&JSON.stringify(opening.rows)===JSON.stringify(closing.rows),'closing native inventory changed')
 if(jobLimit&&jobs.length>jobLimit){for(const job of jobs.splice(jobLimit))heldRecords.push({jobId:job.jobId,reason:'source-result-bound-reached'})}
 const complete=heldRecords.length===0&&indiaRecords===jobs.length
 for(const job of jobs){job.sourceListingComplete=complete;job.sourceScopeComplete=complete;job.lifecycleCleanupAllowed=complete}
 const audit={source:'baserow',scope:'complete-current-first-party-JobsListingPage.jobs-array',nativeInventoryCount:opening.rows.length,indiaRecords:heldRecords.length?null:indiaRecords,knownIndiaRecords:indiaRecords,foreignRecords,
  detailsRead:opening.rows.length,heldRecords,foreignCountryEvidence,returnedJobs:jobs.length,rendererUrl:opening.renderer,observedInventoryComplete:true,qualifiedInventoryComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,receipts}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):(jobs.length?'discovery-only':'coverage-gap'),surface:LIST,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,
  pagesFetched:requests,reportedTotal:complete&&!jobs.length?0:opening.rows.length,indiaFacetCount:audit.indiaRecords,verifiedAt:new Date().toISOString(),reason:'current-declared-full-native-array-and-required-residence; '+(complete?'complete-public-India-inventory':'native-records-held')})
}

export async function runCurrentBaserow(options={}){
 try{return await collectCurrentBaserow(options)}catch(error){
  // Caller cancellation owns its reason, including opaque and frozen values.
  if(options?.signal?.aborted)throw options.signal.reason
  // Classify only errors that escaped collection; per-role failures stay holds.
  if(error instanceof Error&&error.message.startsWith('Baserow current native inventory:'))Object.assign(error,{
   abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false,
  })
  throw error
 }
}
