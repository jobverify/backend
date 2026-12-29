import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {recruitmentProgramProfile} from '../../scraper-support/utils/recruitmentProgramProfile.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const source='klue',surface='https://klue.com/careers'
const reviewedRendererProfiles=new Set([
 // December 6 renderer and the December 29 release that preserves the
 // declared Ashby request, listed-row rendering and local pagination.
 '50e2c1989c9f89055d7a7a063788f3d987fb532dd91b2acbc20ffd49133fdd6a',
 'e3b33106b9f21ed0f099f706d9d1e6ec5566ec38c076007e6c255465d5847010',
])
const hash=value=>createHash('sha256').update(value).digest('hex')
const norm=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const requireProof=(condition,message)=>{if(!condition)throw Error('['+source+'] '+message)}

export const readCurrentKlueCareers=html=>{
 const head=activeHead(html),doc=readNativeDocument(html)
 requireProof(head.titles.length===1&&head.titles[0]==='Careers at Klue | Innovate in Competitive Intelligence'
  &&head.metas.some(m=>m.property==='og:site_name'&&m.content==='Klue')
  &&head.metas.some(m=>m.property==='og:url'&&m.content===surface),'current careers publisher identity missing')
 const sections=doc.nodes(n=>n.tag==='section'&&doc.hasClass(n,'job-listing'))
 const widgets=doc.nodes(n=>n.attrs.id==='jobs-teams-id')
 requireProof(sections.length===1&&widgets.length===1&&widgets[0].attrs['data-api']==='ashby'
  &&doc.nodes(n=>n===widgets[0],sections[0]).length===1
  &&doc.nodes(n=>n.tag==='h2'&&doc.text(n)==='Open Opportunities',sections[0]).length===1
  &&doc.nodes(n=>n.attrs.id==='paginated-list',sections[0]).length===1
  &&doc.nodes(n=>n.attrs.id==='paginated-list').length===1,'active current careers widget missing or changed')
 requireProof(!doc.nodes(n=>['a','iframe','form'].includes(n.tag),sections[0]).length,'additional current careers widget channel')
 const filters=doc.nodes(n=>n.tag==='select',sections[0])
 requireProof(filters.length===2&&filters.every(n=>doc.nodes(o=>o.tag==='option'&&Object.hasOwn(o.attrs,'selected')
  &&o.attrs['data-filter']==='all',n).length===1)
  &&doc.nodes(n=>n.tag==='input'&&n.attrs.type==='search'&&!n.attrs.value,sections[0]).length===1,'current public listing is filtered')
 const communityLinks=[]
 for(const anchor of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  if(!/career|jobs?|vacan|recruit|ashbyhq|greenhouse|lever\.co|breezy\.hr/i.test(anchor.attrs.href+' '+doc.text(anchor)))continue
  const url=new URL(anchor.attrs.href,surface)
  if(url.href==='https://competitiveenablementjobs.com/'&&doc.text(anchor)==='Job Board The best PMM & competitive jobs in one spot'){
   communityLinks.push({url:url.href,label:doc.text(anchor),reason:'separate-professional-community-job-board'});continue
  }
  requireProof(url.href===surface,'additional current employer recruitment channel: '+url.href)
 }
 const scripts=doc.nodes(n=>n.tag==='script'&&/^https:\/\/klue\.com\/wp-content\/cache\/autoptimize\/js\/autoptimize_[a-f0-9]+\.js$/.test(n.attrs.src||'')
  &&(!n.attrs.type||['text/javascript','application/javascript'].includes(n.attrs.type)))
 requireProof(scripts.length===1,'current careers renderer declaration missing')
 return {surface,rendererURL:scripts[0].attrs.src,widgetId:'jobs-teams-id',selectedAPI:'ashby',communityLinks}
}

// The reviewed program binds data-api=ashby to one JSON request, renders every
// isListed job and paginates the resulting DOM locally. Compare its complete
// executable AST; do not execute downloaded code or accept a loose URL match.
export const readCurrentKlueRenderer=body=>{
 const tree=parse(body,{ecmaVersion:'latest'}),candidates=[]
 const walk=node=>{
  if(!node||typeof node.type!=='string')return
  if(node.type==='Literal'&&typeof node.value==='string'&&node.value.startsWith('https://api.ashbyhq.com/'))candidates.push(node)
  for(const value of Object.values(node))if(Array.isArray(value))value.forEach(walk);else if(value?.type)walk(value)
 };walk(tree)
 requireProof(candidates.length===1,'reviewed current renderer contract changed')
 const programProfile=recruitmentProgramProfile(tree,candidates[0])
 requireProof(reviewedRendererProfiles.has(programProfile),'reviewed current renderer contract changed')
 const apiURL=candidates[0].value
 requireProof(apiURL==='https://api.ashbyhq.com/posting-api/job-board/klue?includeCompensation=true','current employer account declaration changed')
 return {apiURL,account:'klue',programProfile,method:'current-active-widget-and-declared-renderer',
  rendersAllListedJobs:true,pagination:'local-dom-only',arbitraryProgramExecution:false}
}

const nativeLocation=(location,address)=>{
 const label=norm(location),country=norm(address?.postalAddress?.addressCountry)
 requireProof(label&&['India','Canada','United Kingdom'].includes(country),'native country unresolved: '+label)
 requireProof(country!=='India','India roles require current extraction; zero-India proof refused')
 requireProof(!/\bindia\b/i.test(label),'native country conflicts with location label')
 return {label,nativeCountry:country,nativeAddress:structuredClone(address.postalAddress),countryEvidence:'native-address.postalAddress.addressCountry'}
}

export const readCurrentKlueFeed=payload=>{
 requireProof(payload&&typeof payload==='object'&&!Array.isArray(payload)&&payload.apiVersion==='1'
  &&Object.keys(payload).every(key=>['apiVersion','jobs'].includes(key))&&Array.isArray(payload.jobs)&&payload.jobs.length<=2000,'unpaginated native public feed contract missing')
 const ids=new Set(),records=[],unlisted=[]
 for(const row of payload.jobs){
  requireProof(row&&/^[a-f0-9-]{36}$/.test(row.id||'')&&norm(row.title)&&typeof row.isListed==='boolean'
   &&row.jobUrl==='https://jobs.ashbyhq.com/klue/'+row.id&&row.applyUrl===row.jobUrl+'/application'
   &&!ids.has(row.id),'native role identity missing, duplicated or outside employer account')
  ids.add(row.id)
  if(!row.isListed){unlisted.push({jobId:row.id,reason:'native-isListed-false'});continue}
  requireProof(Array.isArray(row.secondaryLocations),'native secondary location scope missing')
  records.push({jobId:row.id,title:norm(row.title),sourceUrl:row.jobUrl,nativeLocations:[nativeLocation(row.location,row.address),
   ...row.secondaryLocations.map(location=>nativeLocation(location.location,location.address))],nativeRecordSHA256:hash(JSON.stringify(row))})
 }
 return {nativeRecordCount:payload.jobs.length,records:records.sort((a,b)=>a.jobId.localeCompare(b.jobId)),unlisted}
}

export const runCurrentKluePublicFeed=async(options={})=>{
 const observedAt=new Date(typeof options.now==='function'?options.now():new Date()).toISOString(),receipts=[],allowed=new Set([surface])
 requireProof(options.maxRequests==null||options.maxRequests>=6,'six current public reads required')
 const transport=createBoundedPublicCareerTransport({source,allowedURL:(url,method)=>allowed.has(url)&&method==='GET',fetchImpl:options.fetchImpl,
  fetchText:options.fetchText,fetchJson:options.fetchJson,signal:options.signal,timeoutMs:options.sourceTimeoutMs??45000,requestIntervalMs:options.requestIntervalMs??1000})
 let opening={nativeRecordCount:0,records:[],unlisted:[]}
 try{
  const read=async(url,format='page')=>{
   const value=await(format==='json'?transport.fetchJson(url):format==='script'?transport.fetchScript(url):transport.fetchText(url))
   const bytes=typeof value==='string'?value:JSON.stringify(value)
   receipts.push({requestedURL:url,finalURL:url,status:200,format,bodyBytes:Buffer.byteLength(bytes),
    ...(format==='json'?{parsedPayloadSHA256:hash(bytes)}:{bodySHA256:hash(bytes)})})
   return value
  }
  const declaration=readCurrentKlueCareers(await read(surface));allowed.add(declaration.rendererURL)
  const renderer=readCurrentKlueRenderer(await read(declaration.rendererURL,'script'));allowed.add(renderer.apiURL)
  opening=readCurrentKlueFeed(await read(renderer.apiURL,'json'))
  const closingDeclaration=readCurrentKlueCareers(await read(surface))
  requireProof(JSON.stringify(declaration)===JSON.stringify(closingDeclaration),'current careers declaration changed during closing read')
  const closingRenderer=readCurrentKlueRenderer(await read(closingDeclaration.rendererURL,'script'))
  requireProof(JSON.stringify(renderer)===JSON.stringify(closingRenderer),'current renderer declaration changed during closing read')
  const closing=readCurrentKlueFeed(await read(renderer.apiURL,'json'))
  requireProof(JSON.stringify(opening)===JSON.stringify(closing),'native inventory changed during closing read')
  const jobs=[],native={source,inventoryKind:'vacancy-rows',nativePublicRecordCount:opening.records.length,sourceScopeComplete:true,
   publicInventoryComplete:true,lifecycleCleanupAllowed:true,companyGlobalTotal:null,companyIndiaTotal:null,indiaRecordCount:0,
   observedAt,receipts,declaration,renderer,nonIndiaRecords:opening.records,unlistedRecords:opening.unlisted}
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:native,configurable:true})
  Object.defineProperty(jobs,Symbol.for('jobverify.verified-recruitment-observations'),{value:{source,observedAt,requestCount:receipts.length,
   nativeRecords:opening.nativeRecordCount,returnedIndiaJobs:0,sourceScopeComplete:true,lifecycleCleanupAllowed:true,unresolved:[],receipts,failures:[],
   nativeInventoryReads:[{kind:'current-declared-ashby-public-feed',surface:renderer.apiURL,reportedTotal:opening.records.length}],
   exclusions:[...opening.unlisted,...opening.records.map(row=>({jobId:row.jobId,reason:'explicit-native-non-india-countries'}))]},configurable:true})
  return attachInventoryEvidence(jobs,{status:opening.records.length?'complete-inventory':'verified-empty',surface,firstParty:true,listingComplete:true,
   lifecycleCleanupAllowed:true,pagesFetched:receipts.length,reportedTotal:opening.records.length,indiaFacetCount:0,verifiedAt:observedAt,
   reason:'current-widget-selects-declared-ashby-feed;all-listed-native-primary-and-secondary-countries-non-india;stable-closing-declaration-renderer-and-feed'})
 }catch(error){
  error.recruitmentObservations={source,observedAt,requestCount:receipts.length,nativeRecords:opening.nativeRecordCount,returnedIndiaJobs:0,
   sourceScopeComplete:false,lifecycleCleanupAllowed:false,receipts,unresolved:[error.message]};throw error
 }finally{transport.close()}
}
