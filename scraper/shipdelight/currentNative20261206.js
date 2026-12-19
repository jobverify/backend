import {createHash} from 'node:crypto'
import {activeHead,activeRecruitmentNavigationDeclarations,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {buildHttpError} from '../../scraper-support/utils/fetch.js'

const PAGE='https://shipdelight.com/career',CLIENT='https://shipdelight.com/_next/static/chunks/app/career/page-1a5c3a998a8b992e.js'
const CLIENT_SHA='23776c7675dac9dce3fe122b72ee93f11b0b8d39623aef56417c9dfb36207f71'
const sha=value=>createHash('sha256').update(value).digest('hex')
const current=(condition,message)=>{if(!condition)throw Error('Shipdelight current public inventory: '+message)}
const one=(nodes,label)=>{current(nodes.length===1,'one active '+label+' is required');return nodes[0]}
const bound=(value,fallback,max)=>{const n=value??fallback;current(Number.isInteger(n)&&n>0&&n<=max,'invalid source bound');return n}
// Inspect declared frames without treating their inert fallback as job content.
const hasActiveFrame=node=>node.activeFrame===true||!node.inert&&(node.children||[]).some(child=>typeof child==='object'&&hasActiveFrame(child))
const containsJobPosting=raw=>{
 let found=false
 JSON.parse(raw,(key,value)=>{if(key==='@type'&&(Array.isArray(value)?value:[value]).some(type=>typeof type==='string'&&/(?:^|[/#])JobPosting$/i.test(type)))found=true;return value})
 return found
}

function emptyPage(html){
 const doc=readNativeDocument(html),titles=activeHead(html).titles
 current(titles.length===1&&titles[0]==='Join Our Team: Careers','publisher title changed')
 const main=one(doc.nodes(n=>n.tag==='main'),'careers main content')
 one(doc.nodes(n=>n.tag==='h2'&&doc.text(n)==='Unleash Your Career With ShipDelight',main),'employer heading')
 one(doc.nodes(n=>n.tag==='h2'&&doc.text(n)==="ShipDelight's People First Culture",main),'employer culture heading')
 const section=one(doc.nodes(n=>n.tag==='section'&&doc.nodes(h=>h.tag==='h2'&&doc.text(h)==='Current Job Openings',n).length===1,main),'current openings section')
 current(doc.text(section)==='Openings Current Job Openings No open position available!','complete current openings content changed')
 one(doc.nodes(n=>n.tag==='h4'&&doc.text(n)==='No open position available!',section),'explicit empty assertion')
 current(doc.nodes(n=>['a','button','input','select','form','iframe','script'].includes(n.tag),section).length===0,'openings contain an unreviewed control or handoff')
 one(doc.nodes(n=>n.tag==='script'&&n.attrs.src&&new URL(n.attrs.src,PAGE).href===CLIENT),'declared careers renderer')
 current(!hasActiveFrame(doc.nodes(()=>true)[0]),'embedded recruitment scope is unreviewed')
 current(activeRecruitmentNavigationDeclarations(html).every(link=>link.href===PAGE),'additional recruitment navigation leaves scope unqualified')
 current(doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json').every(n=>!containsJobPosting(n.raw)),'published JobPosting contradicts empty state')
 for(const node of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  const url=new URL(node.attrs.href,PAGE)
  if(/\b(?:jobs?|careers?|openings?|positions?|apply)\b/i.test(doc.text(node))||/\/(?:jobs?|careers?)(?:\/|$)/i.test(url.pathname)||/lever\.co|greenhouse|ashbyhq|myworkdayjobs/i.test(url.hostname)){
   url.hash='';current(url.href===PAGE,'additional recruitment handoff leaves scope unqualified')
  }
 }
 return doc.text(section)
}

export async function runCurrentShipdelight({fetchImpl=globalThis.fetch,signal,maxRequests,sourceTimeoutMs}={}){
 const limit=bound(maxRequests,4,6),timeout=AbortSignal.timeout(bound(sourceTimeoutMs,60000,120000)),combined=signal?AbortSignal.any([signal,timeout]):timeout
 const receipts=[];let requests=0
 async function read(url){
  combined.throwIfAborted();current(++requests<=limit,'source request bound reached')
  const response=await fetchImpl(url,{method:'GET',redirect:'error',credentials:'omit',headers:{Accept:'text/html,application/javascript','User-Agent':'JobverifyScraper/1.0'},signal:AbortSignal.any([combined,AbortSignal.timeout(15000)])})
  if(response.status!==200){const error=buildHttpError(response,url);if([403,429].includes(response.status))error.abortRetries=true;await response.body?.cancel().catch(()=>{});throw error}
  current(!response.url||response.url===url,'HTTP response identity changed')
  const reader=response.body?.getReader(),chunks=[];let bytes=0
  if(reader)try{for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.length;current(bytes<=4*1024*1024,'response body bound reached');chunks.push(Buffer.from(part.value))}}finally{await reader.cancel().catch(()=>{})}
  combined.throwIfAborted();const body=Buffer.concat(chunks).toString();receipts.push({url,status:200,bytes,sha256:sha(body)});return body
 }
 const opening=emptyPage(await read(PAGE))
 // The reviewed current page component renders the empty h4 unconditionally;
 // it has no jobs-loading effect, request, filter or pagination branch.
 current(sha(await read(CLIENT))===CLIENT_SHA,'unreviewed careers renderer')
 current(emptyPage(await read(PAGE))===opening,'closing public inventory changed')
 const jobs=[],audit={source:'shipdelight',scope:'complete-current-public-openings-section',nativeInventoryCount:0,indiaRecords:0,returnedJobs:0,heldRecords:[],observedInventoryComplete:true,qualifiedInventoryComplete:true,sourceScopeComplete:true,lifecycleCleanupAllowed:true,receipts}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return attachInventoryEvidence(jobs,{status:'verified-empty',surface:PAGE,firstParty:true,listingComplete:true,lifecycleCleanupAllowed:true,pagesFetched:requests,reportedTotal:0,indiaFacetCount:0,verifiedAt:new Date().toISOString(),reason:'active-complete-current-openings-empty-assertion+reviewed-unconditional-renderer+matching-closing-page'})
}
