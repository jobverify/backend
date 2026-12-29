import {createHash} from 'node:crypto'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {normalizeNativeAttributeBoundaries} from '../../scraper-support/utils/nativeHtmlAttributes.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

export const CURRENT_CAREERS_URL='https://www.riotgames.com/en/work-with-us'
const source='riotgames',norm=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const hash=value=>createHash('sha256').update(value).digest('hex')
const requireProof=(condition,message)=>{if(!condition)throw Error('['+source+'] '+message)}
const foreignCountries=new Set(['USA','China','Australia','Korea','Ireland','Germany','Japan','UK'])
const nativeLocation=value=>{
 const label=norm(value)
 const country=label==='Singapore'?'Singapore':label.includes(',')?label.split(',').at(-1).trim():null
 requireProof(country==='India'||country==='Singapore'||foreignCountries.has(country),'native country unresolved: '+label)
 return {label,nativeCountry:country,countryEvidence:'explicit-native-office-country-label'}
}

// This public listing is server rendered as well as supplied to its client
// filter. Both copies and the visible unfiltered count must reconcile.
export const readCurrentRiotPublicInventory=html=>{
 const head=activeHead(html),doc=readNativeDocument(normalizeNativeAttributeBoundaries(html))
 requireProof(head.titles.length===1&&head.titles[0]==='Work With Us | Riot Games'
  &&head.metas.some(m=>m.property==='og:site_name'&&m.content==='Riot Games')
  &&head.metas.some(m=>m.property==='og:url'&&m.content===CURRENT_CAREERS_URL),'current public careers identity missing')
 const components=doc.nodes(n=>doc.hasClass(n,'js-job-list-wrapper')&&n.attrs['data-props'])
 requireProof(components.length===1,'one active native public listing required')
 const component=components[0]
 let model
 try{model=JSON.parse(component.attrs['data-props'])}catch{throw Error('['+source+'] malformed native public listing model')}
 const keys=new Set(['jobs','filterData','columns','subDisciplines','title','filter'])
 requireProof(model&&typeof model==='object'&&!Array.isArray(model)&&Object.keys(model).every(key=>keys.has(key))
  &&model.title==='Work with us'&&model.filter===null&&Array.isArray(model.jobs)&&model.jobs.length<=2000
  &&Array.isArray(model.columns)&&model.columns.includes('office'),'unfiltered native public listing contract missing')
 const totals=doc.nodes(n=>doc.hasClass(n,'job-list__subheading'),component).map(n=>doc.text(n))
 requireProof(totals.length===1&&/^Open Positions:\s*\d+$/.test(totals[0])
  &&Number(totals[0].match(/\d+$/)[0])===model.jobs.length,'native public total mismatch')
 const anchors=doc.nodes(n=>n.tag==='a'&&doc.hasClass(n,'js-job-url'),component)
 requireProof(anchors.length===model.jobs.length,'native visible row count mismatch')
 requireProof(doc.nodes(n=>n.tag==='a',component).length===anchors.length
  &&!doc.nodes(n=>n.tag==='iframe'||n.attrs.rel==='next'||Object.hasOwn(n.attrs,'data-page'),component).length,'additional native listing channel unresolved')
 const visible=new Map()
 for(const anchor of anchors){
  requireProof(/^\/en\/j\/\d+$/.test(anchor.attrs.href||'')&&!visible.has(anchor.attrs.href),'native visible role identity invalid')
  const titles=doc.nodes(n=>doc.hasClass(n,'job-row__col--primary'),anchor)
  const columns=doc.nodes(n=>doc.hasClass(n,'job-row__col--secondary'),anchor)
  requireProof(titles.length===1&&columns.length===model.columns.length,'native visible role fields incomplete')
  visible.set(anchor.attrs.href,{title:doc.text(titles[0]),office:doc.text(columns[model.columns.indexOf('office')])})
 }
 const ids=new Set(),records=[]
 for(const row of model.jobs){
  requireProof(row&&/^\/j\/\d+$/.test(row.url||'')&&norm(row.title)&&norm(row.internalId)
   &&(!Object.hasOwn(row,'additionalOfficeNames')||Array.isArray(row.additionalOfficeNames)),'native role model fields incomplete')
  const id=row.url.slice(3),url='/en'+row.url,rendered=visible.get(url)
  requireProof(!ids.has(id)&&rendered&&rendered.title===norm(row.title)&&rendered.office===norm(row.office),'native visible/model role identity mismatch')
  ids.add(id)
  records.push({jobId:id,requisitionId:row.internalId,title:norm(row.title),sourceUrl:new URL(url,CURRENT_CAREERS_URL).href,
   nativeLocations:[row.office,...(row.additionalOfficeNames||[])].map(nativeLocation)})
 }
 requireProof(!records.some(row=>row.nativeLocations.some(location=>location.nativeCountry==='India')),'India roles require current native detail; zero-India proof refused')
 return records.sort((a,b)=>a.jobId.localeCompare(b.jobId))
}

export const runCurrentRiotPublicInventory=async(options={})=>{
 const observedAt=new Date(typeof options.now==='function'?options.now():new Date()).toISOString(),receipts=[]
 requireProof(options.maxRequests==null||options.maxRequests>=2,'two public inventory reads required')
 const transport=createBoundedPublicCareerTransport({source,allowedURL:(url,method)=>url===CURRENT_CAREERS_URL&&method==='GET',
  fetchImpl:options.fetchImpl,fetchText:options.fetchText,signal:options.signal,timeoutMs:options.sourceTimeoutMs??45000,
  requestIntervalMs:options.requestIntervalMs??1000})
 let opening=[]
 try{
  const read=async()=>{
   const html=await transport.fetchText(CURRENT_CAREERS_URL)
   receipts.push({requestedURL:CURRENT_CAREERS_URL,finalURL:CURRENT_CAREERS_URL,status:200,format:'page',bodyBytes:Buffer.byteLength(html),bodySHA256:hash(html)})
   return readCurrentRiotPublicInventory(html)
  }
  opening=await read()
  const closing=await read()
  requireProof(JSON.stringify(opening)===JSON.stringify(closing),'native inventory changed during closing read')
  const jobs=[],native={source,inventoryKind:'vacancy-rows',nativePublicRecordCount:opening.length,
   sourceScopeComplete:true,publicInventoryComplete:true,companyGlobalTotal:null,companyIndiaTotal:null,indiaRecordCount:0,
   lifecycleCleanupAllowed:true,observedAt,receipts,nonIndiaRecords:opening}
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:native,configurable:true})
  Object.defineProperty(jobs,Symbol.for('jobverify.verified-recruitment-observations'),{value:{source,observedAt,
   requestCount:receipts.length,nativeRecords:opening.length,returnedIndiaJobs:0,sourceScopeComplete:true,lifecycleCleanupAllowed:true,
   unresolved:[],receipts,failures:[],nativeInventoryReads:[{kind:'riot-current-public-model-and-visible-rows',surface:CURRENT_CAREERS_URL,reportedTotal:opening.length}],
   exclusions:opening.map(row=>({jobId:row.jobId,reason:'explicit-native-non-india-countries'}))},configurable:true})
  return attachInventoryEvidence(jobs,{status:opening.length?'complete-inventory':'verified-empty',surface:CURRENT_CAREERS_URL,
   firstParty:true,listingComplete:true,lifecycleCleanupAllowed:true,pagesFetched:receipts.length,reportedTotal:opening.length,
   indiaFacetCount:0,verifiedAt:observedAt,reason:'current-unfiltered-public-model-visible-rows-and-total-reconcile;all-native-office-countries-non-india;stable-closing-read'})
 }catch(error){
  error.recruitmentObservations={source,observedAt,requestCount:receipts.length,nativeRecords:opening.length,returnedIndiaJobs:0,
   sourceScopeComplete:false,lifecycleCleanupAllowed:false,receipts,unresolved:[error.message]}
  throw error
 }finally{transport.close()}
}
