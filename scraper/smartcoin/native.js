import baselines from './native.scope.json' with {type:'json'}
import {createCurrentSourceScope,hasLiteralActiveKekaConfiguration,unhandledKekaGeography,finishCurrentKekaInventory} from '../../scraper-support/shared/kekaCurrentSourceScope.js'
import {createHash} from 'node:crypto'
import {createVerifiedFirstPartyKekaScraper} from '../../scraper-support/shared/verifiedFirstPartyKeka.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {readNativeDocument,activeScripts} from '../../scraper-support/utils/activeNativeHtml.js'
const root='https://smartcoin.keka.com/careers/'
const identifier='a6d6f744-09bc-4a25-8a31-edb4868b09bc'
const active=`${root}api/embedjobs/default/active/${identifier}`
const legalPolicy='https://cdn.olyv.co.in/images/app/consent/document/english/smartcoin-privacy-policy.html'
const hash=value=>createHash('sha256').update(value).digest('hex')
const decode=value=>String(value??'').replace(/&#x([\da-f]+);/gi,(_,v)=>String.fromCodePoint(parseInt(v,16))).replace(/&#(\d+);/g,(_,v)=>String.fromCodePoint(Number(v))).replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&apos;|&#39;|&rsquo;/gi,"'").replace(/&lt;/gi,'<').replace(/&gt;/gi,'>')
const text=value=>decode(decode(value)).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()
const fail=message=>{throw new Error(`Smartcoin native inventory: ${message}`)}
const config={source:'smartcoin',companyName:'SmartCoin',officialUrl:'https://www.olyv.co.in/about-us',handoffType:'portal-link',handoffUrl:root.slice(0,-1),portalShellUrl:root.slice(0,-1),kekaRootUrl:root,identifier,portalName:'default',portalIdentity:{name:'Jobs at Olyv',shortName:'Jobs at Olyv',domain:'smartcoin.keka.com'}}
// The December 30 About page kept the same jobs and legal-policy links across two public reads.
const reviewedPageScopeHashes={
 [config.officialUrl]:['fa8a851508a89fc4958f696258aea720c4d8620e47818f66594351af5dbf9eac'],
}
const hasActiveConfiguration=body=>hasLiteralActiveKekaConfiguration(body,{identifier,kekaRootUrl:root})
export async function runNativeInventory({fetchImpl=fetch,signal,maxJobs,maxPages,fetchPage,fetchText}={}){
 if(fetchPage||fetchText)fail('unsupported legacy transport; fetchImpl with observed status and final URL is required')
 if(maxJobs!=null||maxPages!=null)fail('inventory caps are unsupported')
 const scope=createCurrentSourceScope({baselines,kekaRootUrl:root,reviewedPageScopeHashes})
 const request=async url=>{
  signal?.throwIfAborted()
  const timeout=AbortSignal.timeout(20000)
  const requestSignal=signal?AbortSignal.any([signal,timeout]):timeout
  const response=await fetchImpl(url,{signal:requestSignal,redirect:'manual',credentials:'omit',
   headers:{Accept:'application/json,text/html,application/javascript','User-Agent':'JobverifyScraper/1.0'}})
  await requireNativeHttpResponse(response,url,{context:'SmartCoin native inventory',signal:requestSignal,callerSignal:signal})
  const body=await response.text()
  signal?.throwIfAborted()
  timeout.throwIfAborted()
  if(url===`${root}api/embedjobs/js/${identifier}`)scope.observeRenderer(url,body)
  if(Object.hasOwn(baselines,url)||url.includes('/careerportal/'))scope.observe(url,body)
  return body
 }
 let raw,rawBody,unknown=[]
 const jobs=await createVerifiedFirstPartyKekaScraper(config).run({signal,fetchImpl:async url=>{const body=await request(url);if(url===config.officialUrl){
   const doc=readNativeDocument(body)
   if(!doc.nodes(n=>n.tag==='a'&&n.attrs.href?.replace(/\/$/,'')===config.handoffUrl).length)fail('missing active official employer handoff')
   if(!doc.text(doc.nodes(n=>n.tag==='root')[0]).includes('SmartCoin Financials Pvt. Ltd.')){
     // The current Olyv page moved its legal company name to its own linked
     // privacy policy. Follow that explicit delegation and retain the exact
     // SmartCoin-to-Olyv employer statement; the ATS link alone is insufficient.
     if(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===config.officialUrl).length!==1
       ||!doc.nodes(n=>n.tag==='meta'&&n.attrs.property==='og:title'&&n.attrs.content==='Learn About Our Vision, Mission & Financial Expertise - Olyv').length
       ||!doc.nodes(n=>n.tag==='a'&&n.attrs.href===legalPolicy).length)fail('missing current official employer provenance for handoff')
     const policy=readNativeDocument(await request(legalPolicy))
     if(!policy.text(policy.nodes(n=>n.tag==='root')[0]).includes('SmartCoin Financials Private Limited (us, We, Olyv or Company)'))fail('linked official legal employer changed for handoff')
   }
 }
if(url===config.portalShellUrl&&!activeScripts(body).some(s=>s.includes('/ats/documents/'+identifier+'/careerportal/')))fail('missing active portal document handoff')
if(url.includes('/careerportal/')){const doc=readNativeDocument(body);if(!hasActiveConfiguration(body)||doc.nodes(n=>n.tag==='script'&&n.attrs.src===config.handoffUrl+'/api/embedjobs/js/'+identifier).length!==1)fail('missing active portal configuration and renderer')}
if(url!==active)return new Response(body,{status:200});rawBody=body;raw=JSON.parse(body);if(!Array.isArray(raw))fail('unexpected active inventory envelope');const seen=new Set();for(const job of raw){const id=String(job?.id??'');if(!/^[1-9]\d*$/.test(id)||!Number.isSafeInteger(Number(id))||seen.has(id))fail('invalid or duplicate raw identity');seen.add(id);if(!Array.isArray(job.jobLocations))fail(`missing geography array for ${id}`);if(unhandledKekaGeography(job).length){if(typeof job.title!=='string'||!job.title.trim()||typeof job.description!=='string'||!text(job.description))fail(`invalid unresolved-country role ${id}`);unknown.push(job)}}return new Response(JSON.stringify(raw.filter(job=>!unknown.includes(job))),{status:200})}})
 for(const url of [`${root}api/embedjobs/grouplinkstatus/${identifier}`,`${root}api/organization/grouplinkstatus`])if(JSON.parse(await request(url))?.isGroupLinked!==false)fail('unresolved grouped employer scope')
 const board=JSON.parse(await request(`${root}api/jobs/default/active`));if(!Array.isArray(board)||JSON.stringify(board)!==JSON.stringify(raw))fail('board and embedded inventories disagree')
 const listedById=new Map(jobs.map(job=>[job.jobId,job]))
 const inventorySha256=hash(rawBody)
 const verifiedJobs=[],detailFailures=[]
 for(const native of raw){
  const id=String(native.id),url=`${root}jobdetails/${id}`
  let body
  try{
   body=await request(url)
  }catch(error){
   signal?.throwIfAborted()
   if(error.responseUrl!==url||error.accessChallenge||![404,410].includes(error.httpStatus))throw error
   detailFailures.push({id,reason:'native-detail-unavailable',status:error.httpStatus})
   continue
  }
  const doc=readNativeDocument(body)
  const ids=doc.nodes(n=>Object.hasOwn(n.attrs,'selectedjobid')).map(n=>n.attrs.selectedjobid)
  const titles=doc.nodes(n=>n.tag==='h1'&&Object.hasOwn(n.attrs,'title'))
  const descriptions=doc.nodes(n=>doc.hasClass(n,'job-description-container'))
  const description=text(native.description)
  if(!ids.length||ids.some(value=>value!==id)||titles.length!==1||descriptions.length!==1
   ||text(doc.text(titles[0]))!==text(native.title)||text(doc.text(descriptions[0]))!==description){
   detailFailures.push({id,reason:'native-detail-disagrees-with-listing'})
   continue
  }
  const job=listedById.get(id)
  if(!job)continue
  job.sourceNativePayload=native
  job.sourceNativeInventorySha256=inventorySha256
  job.sourceNativeDescriptionSha256=hash(native.description)
  job.sourceDetailComplete=description.length>=80
  if(!job.sourceDetailComplete){
   job.sourceDetailFailureKind='limited-source-content'
   detailFailures.push({id,reason:'limited-source-content'})
  }
  verifiedJobs.push(job)
 }
 await request(config.officialUrl)
 await request(config.portalShellUrl)
 const closing=JSON.parse(await request(active));const closingBoard=JSON.parse(await request(`${root}api/jobs/default/active`));if(JSON.stringify(closing)!==JSON.stringify(raw)||JSON.stringify(closingBoard)!==JSON.stringify(raw))fail('current full inventory changed during detail hydration')
 const result=finishCurrentKekaInventory(verifiedJobs,{raw,unknown,detailFailures,scope,evidence:{surface:active,firstParty:true,pagesFetched:1,verifiedAt:new Date().toISOString(),reason:'official-keka-full-array-both-group-APIs-board-closing-and-active-source-scope-reconciliation-native-details'}})
 if(unknown.length||detailFailures.length||scope.gaps.size){
  attachSourceObservationEvidence(result,{source:config.source,recordKind:'vacancy-rows',
   observedRecordCount:raw.length,observedVacancyCount:raw.length,sourceScopeComplete:false})
  Object.defineProperty(result,'nativeCollectionEvidence',{value:{
   ...result.nativeCollectionEvidence,
   verifiedIndiaRoles:result.filter(job=>job.sourceDetailComplete).length,
   unresolvedWorksiteJobIds:unknown.map(role=>String(role.id)),
   detailFailures,
   unreviewedHiringSurfaces:[...scope.gaps],
   closingRosterMatched:true,
   lifecycleCleanupAllowed:false,
  }})
 }
 return result
}
