import {readOriginalNativeCriteria} from '../../scraper-support/native-sources/currentNativeCriteria20261106.js'
import {createHash} from 'node:crypto'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {createPublishingGapAtsScraper} from '../../scraper-support/utils/publishingGapAts.js'
import {attachInventoryEvidence,readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

export const CURRENT_HEADOUT_CLIENT='https://assets.headout.com/hobrandpages/_next/static/chunks/app/careers/page-ca49d493ce1106d7.js'
const ROUTE_CLIENT='https://assets.headout.com/hobrandpages/_next/static/chunks/14738-819489188d7a4ba4.js'
const CLIENT_CONTRACTS=[
 {client:'https://assets.headout.com/hobrandpages/_next/static/chunks/app/careers/page-92dcf415f9bb8d8f.js',
  clientSHA256:'982b075ae5ad6105bac23a3dc9bf8df9f021f4f78861188a6aba7b6a3e214958',
  routeClient:'https://assets.headout.com/hobrandpages/_next/static/chunks/73256-fe3969b23f0183f6.js',
  routeSHA256:'61166d0f949b5d4913e1f16d6faeb56ce138a96be2d4f2fe3e482524e689e180',
  httpClient:'https://assets.headout.com/hobrandpages/_next/static/chunks/56859-57f96655d950bf51.js',
  httpSHA256:'2491b3ee99ac047e66a3f428c787092033103e8a3b0a1bb6d5dcc0b6425e9790',
  carrierSHA256:'248c380bf31b6e34e363f4474c83509daecc4b507317433b2e1fbbc3c1931483'},
 {client:'https://assets.headout.com/hobrandpages/_next/static/chunks/app/careers/page-9403eee8cf2dead2.js',
  clientSHA256:'6a5db5dade8a64954d2294df9ad2d0ea7c50f134ee46c178cf8ee037baa89370',
  routeClient:'https://assets.headout.com/hobrandpages/_next/static/chunks/15759-61a76e5c9193156c.js',
  routeSHA256:'fdcd073f8b9857e607dc2c782a6a37b9f7722a8e04a4a49701b074c3a0795f5a',
  httpClient:'https://assets.headout.com/hobrandpages/_next/static/chunks/56859-57f96655d950bf51.js',
  httpSHA256:'2491b3ee99ac047e66a3f428c787092033103e8a3b0a1bb6d5dcc0b6425e9790',
  carrierSHA256:'97f7a97a8a34691865eb16724e1ee5ad8ea9088e63cb10f58f8b21e1f44f4855'},
 {client:CURRENT_HEADOUT_CLIENT,clientSHA256:'34afeb68012af3d67ac7deb102eee769a68859ff5a376ab7eaf05d10faf94998',
  routeClient:ROUTE_CLIENT,routeSHA256:'5e873050f8e9fd728c1a239c0a0dc32dd2c0ffc0c7e0375f3daddccc8b98952d'},
 {client:'https://assets.headout.com/hobrandpages/_next/static/chunks/app/careers/page-d59c407845719081.js',
  clientSHA256:'50b379ac219e7fa71c3e7aab40e20e9747dca14f9d1e046c678ac3293c9685b7',
  routeClient:'https://assets.headout.com/hobrandpages/_next/static/chunks/15617-e6822aa4087e6d71.js',
  routeSHA256:'3087f239b9fda549317c3e71583661de714fef626675ae21a77e467c2a944f46',
  httpClient:'https://assets.headout.com/hobrandpages/_next/static/chunks/85347-e87915fe98af72d0.js',
  httpSHA256:'aa812ce59c044768db744f610691957d0f95e36cbbab3f92ba3bb73f47c5b799'},
]
export const CURRENT_HEADOUT_CLIENTS=Object.freeze(CLIENT_CONTRACTS.map(contract=>contract.client))
const CAREERS='https://www.headout.com/careers/',PUBLISHER='https://www.headout.com/brand-pages/api/open-roles/',NATIVE='https://api.ashbyhq.com/posting-api/job-board/headout'
const sha=value=>createHash('sha256').update(value).digest('hex')
const need=(ok,message)=>{if(!ok)throw Error('Headout current Ashby: '+message)}
const canonical=value=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item)
const normalized=rows=>canonical([...rows].sort((a,b)=>String(a.id??a.url).localeCompare(String(b.id??b.url))))
// Whole original declaration context for the reviewed current deployments.
// Walk hidden ancestors too: browser script/base authority is not visibility.
const carrierFingerprint=html=>{
 const doc=readNativeDocument(html,{sourceRanges:true}),declarations=[]
 const visit=node=>{
  if(typeof node==='string')return
  if(node.tag==='template'&&node.sourceNamespace==='html')return
  need(!['iframe','frame','frameset','object','embed'].includes(node.tag)&&!Object.hasOwn(node.attrs,'srcdoc')&&!(node.tag==='meta'&&(node.attrs['http-equiv']??'').toLowerCase()==='refresh'),'original browser-active delegated document declaration context changed')
  if(node.tag==='base'||node.tag==='script')declarations.push({tag:node.tag,namespace:node.sourceNamespace,attrs:Object.fromEntries(Object.entries(node.attrs).sort(([a],[b])=>a.localeCompare(b))),bodySHA256:sha(node.raw??'')})
  for(const child of node.children??[])visit(child)
 }
 visit(doc.nodes(n=>n.tag==='root')[0]);return sha(JSON.stringify(declarations))
}
const declaration=html=>{
 const doc=readNativeDocument(html)
 need(activeHead(html).titles.some(t=>t==='Careers at Headout — Help the world head out')
  &&doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===CAREERS).length===1,'current official careers identity changed')
 const advertised=url=>doc.nodes(n=>n.tag==='script'&&n.attrs.src===url
  &&!Object.hasOwn(n.attrs,'nomodule')&&['','module','text/javascript','application/javascript'].includes(n.attrs.type||'')).length
 const matches=CLIENT_CONTRACTS.filter(contract=>advertised(contract.client)>0)
 need(matches.length===1,'current advertised jobs client handoff changed')
 const contract=matches[0]
 if(contract.carrierSHA256)need(carrierFingerprint(html)===contract.carrierSHA256,'original browser-active base/program declaration context changed')
 for(const url of [contract.client,contract.routeClient,contract.httpClient].filter(Boolean))need(advertised(url)===1,'current advertised jobs client handoff changed')
 return contract
}
const roles=payload=>{
 need(payload&&canonical(Object.keys(payload))===canonical(['roles'])&&Array.isArray(payload.roles)&&payload.roles.length<=2000,'publisher roles envelope changed')
 const ids=new Set()
 for(const row of payload.roles){
  need(row&&typeof row.title==='string'&&row.title.trim()&&typeof row.team==='string'&&Array.isArray(row.locations)&&row.locations.length>0
   &&row.locations.every(value=>typeof value==='string'&&value.trim())&&typeof row.employmentType==='string'
   &&(row.workplaceType===null||typeof row.workplaceType==='string')
   &&/^https:\/\/jobs\.ashbyhq\.com\/headout\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(row.url)
   &&!ids.has(row.url),'publisher role identity changed')
  ids.add(row.url)
 }
 return payload.roles
}
const reconcile=(publisher,payload)=>{
 need(Array.isArray(payload?.jobs)&&payload.jobs.length===publisher.length,'publisher and native membership conflict')
 const byUrl=new Map(payload.jobs.map(row=>[row.jobUrl,row]))
 need(byUrl.size===payload.jobs.length&&publisher.every(row=>{const native=byUrl.get(row.url)
  return native?.isListed===true&&native.title===row.title&&native.department===row.team
   &&canonical([native.location,...(native.secondaryLocations||[]).map(location=>location.location)])===canonical(row.locations)
   &&native.applyUrl===row.url+'/application'
 }),'publisher and native title, location or public identity conflict')
}
const criteriaFor=row=>{
 const doc=readNativeDocument(row.descriptionHtml??''),root=doc.nodes(n=>n.tag==='root')[0]
 const visit=node=>{
  if(typeof node==='string')return
  // This cohort's rich criteria use only these original text-formatting
  // carriers. Unknown CSS/attributes can load or conceal unread requirements;
  // a keyword blacklist would miss escaped URLs, custom properties and fonts.
  need(['root','h1','h2','p','ul','li','strong','br','div','a','u'].includes(node.tag),'unreviewed native criteria element')
  for(const [name,value]of Object.entries(node.attrs)){
   if(name==='style')need(['min-height:1.5em','min-height:1.2em;margin-top:0px;margin-bottom:0px'].includes(value),'unreviewed native criteria presentation style')
   else if(node.tag==='a'&&name==='href')need(['https://www.linkedin.com/in/diegovalera','https://www.linkedin.com/in/parth-maheshwari-72592726/','https://www.linkedin.com/in/peltier-jean/'].includes(value),'unreviewed native criteria link')
   else if(node.tag==='a'&&name==='target')need(value==='_blank','unreviewed native criteria link target')
   else if(node.tag==='a'&&name==='rel')need(value==='noopener noreferrer nofollow','unreviewed native criteria link relation')
   else need(false,'unreviewed native criteria presentation attribute')
  }
  need(!['img','picture','source','video','audio','track','canvas','svg','math'].includes(node.tag),'unread native criteria media')
  need(!(node.tag==='a'&&(Object.hasOwn(node.attrs,'download')||/\.(?:pdf|docx?|pptx?|xlsx?|png|jpe?g|webp)(?:[?#]|$)/i.test(node.attrs.href??''))),'unread native criteria attachment')
  for(const child of node.children??[])visit(child)
 }
 visit(root)
 const criteria=readOriginalNativeCriteria(row.descriptionHtml,message=>Error('Headout native criteria: '+message))
 need(criteria.sourceDetailComplete,'complete original native criteria unavailable')
 return criteria
}
const qualifyCurrentRecords=(publisher,payload,check)=>{
 const byURL=new Map(publisher.map(row=>[row.url,row])),criteria=new Map(),heldRecords=[]
 for(const row of payload.jobs){
  check();const authored=byURL.get(row.jobUrl),reasons=[]
  // Only this exact current spelling pair has been reviewed. Unknown or
  // conflicting values stay held alongside the untouched two producer models.
  if(authored.employmentType!=='Full-time'||row.employmentType!=='FullTime')reasons.push('native-publisher-employment-type-unreconciled')
  if(!isSameWorkplace(authored.workplaceType,row.workplaceType))reasons.push('native-publisher-workplace-type-unreconciled')
  let content
  try{content=criteriaFor(row)}catch(error){reasons.push('native-full-criteria-unverified:'+error.message)}
  if(reasons.length)heldRecords.push({jobId:row.id,sourceUrl:row.jobUrl,reasons,nativeRecord:structuredClone(row),publisherRecord:structuredClone(authored)})
  else criteria.set(row.id,content)
 }
 check();return{criteria,heldRecords}
}
const isSameWorkplace=(publisher,native)=>[null,'Hybrid','Remote'].includes(publisher)&&publisher===native
const scopedPayload=payload=>{
 const value=structuredClone(payload)
 for(const row of value.jobs){
  // This is an explicit country in this role's own location label, reconciled
  // above with the current employer publisher. Preserve the untouched producer
  // record in the audit; the postal field below is only a mapper projection.
  if(row.location==='Remote (India)'&&row.address==null&&row.secondaryLocations?.length===0
   &&[null,true].includes(row.isRemote)&&[null,'Remote'].includes(row.workplaceType)){
   row.address={postalAddress:{addressCountry:'India'}}
   row.primaryCountryScopeEvidence={country:'India',method:'same-role-native-and-official-publisher-explicit-country-location',
    nativeLocation:row.location,publisherUrl:PUBLISHER,jobId:row.id}
  }
 }
 return value
}

export async function runCurrentHeadout({careersHtml,fetchText,fetchJson,signal,maxJobs=null,now=()=>new Date().toISOString(),check=()=>signal?.throwIfAborted()}){
 const contract=declaration(careersHtml),pairedPrograms=Boolean(contract.carrierSHA256)
 const observedAt=pairedPrograms?new Date(now()).toISOString():null
 check()
 // The careers program supplies /api/open-roles/ to its declared helper.
 // The helper adds the exact /brand-pages prefix.
 need(sha(await fetchText(contract.client))===contract.clientSHA256,'unreviewed jobs client contract')
 need(sha(await fetchText(contract.routeClient))===contract.routeSHA256,'unreviewed publisher route client contract')
 if(contract.httpClient)need(sha(await fetchText(contract.httpClient))===contract.httpSHA256,'unreviewed HTTP client contract')
 const publisher=roles(await fetchJson(PUBLISHER,{signal})),payload=await fetchJson(NATIVE,{signal})
 reconcile(publisher,payload)
 check()
 const qualified=pairedPrograms?qualifyCurrentRecords(publisher,payload,check):null
 const mappingPayload=qualified?{...payload,jobs:payload.jobs.filter(row=>qualified.criteria.has(row.id))}:payload
 const jobs=await createPublishingGapAtsScraper({source:'headout',companyName:'Headout',companyDomain:'headout.com',
  companyCareerPage:CAREERS,atsPlatform:'ashby',boardToken:'headout',sourceScopeComplete:false}).run({signal,
   fetchJson:async url=>{need(url===NATIVE,'unadvertised native read');return scopedPayload(mappingPayload)}})
 check()
 const closingPublisher=roles(await fetchJson(PUBLISHER,{signal})),closingNative=await fetchJson(NATIVE,{signal})
 reconcile(closingPublisher,closingNative)
 need(normalized(publisher)===normalized(closingPublisher)&&normalized(payload.jobs)===normalized(closingNative.jobs),'public roles changed during extraction')
 need(declaration(await fetchText(CAREERS))===contract,'advertised jobs client changed during extraction')
 if(pairedPrograms){
  need(sha(await fetchText(contract.client))===contract.clientSHA256,'unreviewed jobs client contract at closing')
  need(sha(await fetchText(contract.routeClient))===contract.routeSHA256,'unreviewed publisher route client contract at closing')
  need(sha(await fetchText(contract.httpClient))===contract.httpSHA256,'unreviewed HTTP client contract at closing')
 }
 const evidence=readInventoryEvidence(jobs),audit={...jobs.nativeCollectionEvidence,nativeRecords:structuredClone(payload.jobs),nativePayload:structuredClone(payload),publisherRoles:publisher,
  publisherUrl:PUBLISHER,...(qualified?{heldRecords:qualified.heldRecords}:{}),currentDeclaredBoard:'headout',closingReconciled:true,sourceCompanyWideScopeComplete:false,lifecycleCleanupAllowed:false}
 const selected=Number.isFinite(maxJobs)?jobs.slice(0,maxJobs):jobs
 for(const job of selected)Object.assign(job,{...(pairedPrograms?{scrapedAt:observedAt,...qualified.criteria.get(job.jobId)}:{}),atsPlatform:'ashby',sourceDetailComplete:true,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,
  ...((pairedPrograms||job.sourceNativeCountryEvidence)?{nativeSourceRecord:structuredClone(payload.jobs.find(row=>row.id===job.jobId))}:{})})
 Object.defineProperty(selected,'nativeCollectionEvidence',{value:audit,configurable:true})
 attachInventoryEvidence(selected,{...evidence,...(pairedPrograms?{verifiedAt:observedAt,reportedTotal:payload.jobs.length,...(qualified.heldRecords.length?{indiaFacetCount:null}:{})}:{}),status:'coverage-gap',listingComplete:false,lifecycleCleanupAllowed:false,
  reason:(evidence?.reason||'')+';current-first-party-publisher-and-native-Ashby-identity-reconciled;company-scope-unproved'+(qualified?.heldRecords.length?';native-records-held-for-full-criteria-or-contract-disagreement='+qualified.heldRecords.length:'')+(selected.length!==jobs.length?';caller-cap':'')})
 check();return selected
}
