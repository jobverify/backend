import {createHash} from 'node:crypto'
import {isDeepStrictEqual as equal} from 'node:util'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {createZohoNativeInventoryScraper} from '../../scraper-support/utils/zohoNativeInventory.js'
import {readNativeDocument,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {attachInventoryEvidence,readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {KUMARAN_RSS_URL,readKumaranRss} from './currentRss20261206.js'
import criteriaProfile from './currentCriteriaProfile20261218.json' with {type:'json'}

const SOURCE='kumaransystems',OFFICIAL='https://kumaran.com/careers/',ROOT='https://careers.kumaran.com'
const BOARD=ROOT+'/jobs/Careers',API=ROOT+'/recruit/v2/public/Job_Openings',LIST=API+'?source=CareerSite&pagename=Careers'
const COMPONENT='https://kumaran.com/_astro/Careers.j26F8CzW.js'
const CURRENT_COMPONENT='https://kumaran.com/_astro/Careers.pBQTnVGU.js'
const DECEMBER_28_COMPONENT='https://kumaran.com/_astro/Careers.Ddc1Sx3z.js'
const EMBED='https://static.zohocdn.com/recruit/embed_careers_site/javascript/v1.1/embed_jobs.js'
const hashes={
 [OFFICIAL]:'72635f2d8d4e16ed628eb1ca9147979a3d004348bd9edb8b65468ec2702e10af',
 [COMPONENT]:'cb2af185ceb139efa158d3a07dca9c7ac52eb1b9c4ce7a45cddd62af33f8d789',
 [CURRENT_COMPONENT]:'3e9af068ad4c5e8ada3073151046941b001ce89a22901cd3359ef24d9929eafa',
 [DECEMBER_28_COMPONENT]:'85e5fdeff63b1588bb4eb7b72606a0f03e42065703a870935c1728e93544be66',
 [EMBED]:'854825e083f61b7d9e413473a57be237bc6d54b615b4317ac9f754e596696c5f',
}
// November 29 changes the stylesheet filename. December 6 also adds the declared
// chatbot and changes cookie-banner handling. The complete Careers mount and
// Careers/Zoho programs are unchanged in both retained publisher originals.
// December 18 changes six declared build filenames and three import filenames
// in the Careers program. Its complete widget configuration and all remaining
// program bytes are unchanged. Each original publisher binds its own program;
// profiles qualify configured public inventory, not company-wide totals.
// December 28 changes four declared build filenames and two Careers import
// filenames. Independent captures satisfy the existing complete fingerprints
// with those specific names restored for comparison.
const publisherProfiles=new Map([
 [hashes[OFFICIAL],COMPONENT],
 ['b07981821197343f08c34fda3f18b1fc08587520aa373ef3526c9065408541b3',COMPONENT],
 ['acd689184e2e0a0b2f7ff288ec2104795118745cfe3ecc0b2dbde1d8dab6597c',COMPONENT],
 ['3c9c276496f8f4b68693ebfa95f68ffff1af8106181114186a813b50f42c0a1a',CURRENT_COMPONENT],
 ['8efda5bbb4123655e0113dc8105caac0bf92e5891e910770db9743426847d5c7',DECEMBER_28_COMPONENT],
])
const config={source:SOURCE,company:'Kumaran Systems',companyDomain:'kumaran.com',boardUrl:BOARD,
 orgId:'31840000000127009',pageId:'31840000000127273',nativeCompany:'Kumaran Systems'}
const sha=value=>createHash('sha256').update(value).digest('hex')
const norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const detailURL=id=>API+'/'+id+'?source=CareerSite&pagename=Careers'
const fail=message=>Object.assign(Error('Kumaran current native: '+message),{abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false})
const need=(value,message)=>{if(!value)throw fail(message)}
const inventoryByNativeId=payload=>{
 const rows=payload?.data
 need(Array.isArray(rows)&&rows.every(row=>row&&typeof row.id==='string'&&/^\d{8,30}$/.test(row.id))
  &&new Set(rows.map(row=>row.id)).size===rows.length,'whole native listing identities are invalid or duplicate')
 // Only inventory row order is nonsemantic. Keep all envelope metadata and
 // complete row/nested-array values; neither original response is rewritten.
 return {...payload,data:[...rows].sort((left,right)=>left.id<right.id?-1:left.id>right.id?1:0)}
}
const fields=new Set(['Remote_Job','Posting_Title','Role_Type','Is_Locked','City','$appy_url','Required_Skills','Industry','Job_Description',
 'Work_Experience','Job_Type','Job_Opening_Name','Skills','State','Currency','Country','Zip_Code','id','Department_Name','Publish','Date_Opened','Keep_on_Career_Site'])
function completeCriteria(record){
 if(Object.keys(record).some(key=>!fields.has(key)))return false
 if(typeof record.Job_Description!=='string')return false
 const raw=readNativeDocument(record.Job_Description),visible=readVisibleNativeDocument(record.Job_Description,{strict:true})
 const root=raw.nodes(node=>node.tag==='root')[0],shown=visible.nodes(node=>node.tag==='root')[0]
 // Walk the complete parsed tree, including hidden and foreign-content nodes.
 // Observed text alone cannot prove complete criteria when media, unknown CSS
 // or a separately published attachment remains unread.
 const qualified=node=>{
  if(typeof node==='string')return true
  const allowed=criteriaProfile.tags[node.tag]
  return Boolean(allowed)&&!node.activeFrame
   &&Object.entries(node.attrs??{}).every(([key,value])=>Object.hasOwn(allowed,key)&&allowed[key].includes(value))
   &&(node.children??[]).every(qualified)
 }
 if(!qualified(root))return false
 const allText=node=>typeof node==='string'?decodeNativeEntities(node):typeof node.raw==='string'?decodeNativeEntities(node.raw):node.children.map(allText).join(' ')
 const content=shown&&norm(visible.text(shown))
 const preview=/\bpreview\s+only\b|\b(?:complete|full|detailed)\s+(?:job\s+)?(?:description|requirements?|qualifications?|criteria)\b[^.!?]{0,100}\b(?:on|upon)\s+request\b/i
 return content&&content.length>=100&&!preview.test(content)&&norm(allText(root))===content
}
function rssCriteriaMatches(row,native){
 // The retained RSS originals publish full criteria within this finite
 // metadata/link envelope. Qualify the whole intervening HTML before comparing
 // text, including material outside the selected spans. Reviewed formatting
 // can differ between snapshots; media or additional requirements cannot.
 const prefix=`Category: ${native.Industry} <br><br>Location: ${native.City??''} ${native.State??''} ${native.Country??''} <br><br><br>`
 const suffix=`<br><br><br><a href='${row.url}'>Details</a> `
 if(!row.description.startsWith(prefix)||!row.description.endsWith(suffix))return false
 const criteria=row.description.slice(prefix.length,-suffix.length)
 if(!completeCriteria({Job_Description:criteria}))return false
 const own=readNativeDocument(native.Job_Description),published=readNativeDocument(criteria)
 return own.text(own.nodes(node=>node.tag==='root')[0])===published.text(published.nodes(node=>node.tag==='root')[0])
}
function inspectBoardHandoffs(html){
 const doc=readNativeDocument(html),layout=doc.nodes(n=>n.tag==='input'&&n.attrs.id==='pageJson')
 // The complete retained layout has one jobs section, Home/Jobs navigation,
 // ordinary social profiles and the same-board RSS feed, reconciled below.
 need(layout.length===1&&sha(layout[0].attrs.value)==='bc1449ca0669f086bcb43d0f02f3163c3d0c901a9fd5014bed3789d620c91a2e','native board scope configuration changed')
 const visit=node=>{
  if(typeof node!=='object'||!node)return
  if(node.activeFrame)throw fail('additional board frame handoff')
  if(node.inert&&node.tag!=='object')return
  need(!['a','base','object','embed'].includes(node.tag)
   &&!Object.keys(node.attrs??{}).some(k=>/^on/i.test(k))
   &&!(node.tag==='meta'&&node.attrs['http-equiv']?.toLowerCase()==='refresh'),'additional board navigation handoff')
  for(const child of node.children??[])visit(child)
 }
 visit(doc.nodes(n=>n.tag==='root')[0])
}
export async function runCurrentKumaran(options={}){
 options.signal?.throwIfAborted()
 need(!options.fetchText&&!options.fetchJson&&!options.fetchPage,'metadata-aware native fetchImpl required; body-only clients unqualified')
 need(options.maxJobs==null&&options.maxPages==null,'native inventory caps unsupported')
 const owner=new AbortController(),signal=options.signal?AbortSignal.any([owner.signal,options.signal]):owner.signal
 const io=createBoundedPublicCareerTransport({...options,signal,source:SOURCE,allowedURL:(url,method)=>method==='GET'&&(
  [OFFICIAL,COMPONENT,CURRENT_COMPONENT,DECEMBER_28_COMPONENT,EMBED,BOARD,LIST].includes(url)||new RegExp('^'+API.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'/[0-9]{8,30}\\?source=CareerSite&pagename=Careers$').test(url))})
 const originals=[],jsonReads=new Map(),heldRecords=[],coverageIssues=[]
 let complete=false,nativeInventoryEvidence=null,rss=null,boardReads=0
 const audit=()=>({source:SOURCE,originalResponses:originals,rawNativeOpeningInventory:jsonReads.get(LIST)?.[0]??null,
  rawNativeClosingInventory:jsonReads.get(LIST)?.[1]??null,heldRecords,coverageIssues,nativeInventoryEvidence,
  declaredRss:rss?.rows??null,declaredRssReconciled:Boolean(rss)&&!coverageIssues.some(reason=>reason.startsWith('declared-rss')),
  sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,
  companyGlobalTotal:null,companyIndiaTotal:null,browserEquivalenceComplete:false,applicationSubmitted:false})
 const read=async(url,kind='html')=>{
  io.signal.throwIfAborted()
  try{
   const value=await(kind==='json'?io.fetchJson(url):kind==='js'?io.fetchScript(url):io.fetchText(url))
   io.signal.throwIfAborted();originals.push({url,kind,original:structuredClone(value)})
   if(kind==='json'){const previous=jsonReads.get(url)??[];previous.push(structuredClone(value));jsonReads.set(url,previous)}
   return value
  }catch(error){owner.abort(error);throw error}
 }
 let publisherDigest=null
 const publisher=async()=>{
  const html=await read(OFFICIAL),doc=readNativeDocument(html)
  const digest=sha(html),component=publisherProfiles.get(digest)
  need(component&&!doc.nodes(node=>node.tag==='base').length,'whole current first-party publisher tuple changed')
  need(publisherDigest===null||publisherDigest===digest,'whole current first-party publisher tuple changed during closing')
  publisherDigest=digest
  const islands=doc.nodes(node=>node.tag==='astro-island'&&node.attrs['component-url']===new URL(component).pathname)
  need(islands.length===1&&islands[0].attrs.client==='visible'&&Object.hasOwn(islands[0].attrs,'ssr')
   &&islands[0].attrs['component-export']==='default'&&doc.nodes(node=>node.attrs.id==='rec_job_listing_div').length===1,
  'active current Careers component/widget identity changed')
  for(const url of [component,EMBED])need(sha(await read(url,'js'))===hashes[url],'whole declared public widget program changed')
 }
 try{
  await publisher()
  // The own-domain board is admitted only after the exact actual publisher's
  // mounted Careers component and its complete Zoho loader have been reviewed.
  // Serial own-role reads keep denial boundaries terminal and avoid racing
  // native observations while taking the opening inventory snapshot.
  const acquired=await createZohoNativeInventoryScraper(config).run({signal:io.signal,detailConcurrency:1,
   now:typeof options.now==='function'?options.now:()=>options.now??new Date().toISOString(),
   fetchPage:async url=>{
    if(url===BOARD&&++boardReads===2){
     // Close the selected native details and publisher before the adapter's
     // final portal/API snapshot; membership must cover these last role reads.
     for(const[url,values]of [...jsonReads])if(url!==LIST&&values[0]?.data?.[0]?.Country==='India')await read(url,'json')
     await publisher()
     rss=await readKumaranRss({...options,signal:io.signal,callerSignal:options.signal})
     originals.push({url:KUMARAN_RSS_URL,kind:'xml',original:rss.body})
    }
    const html=await read(url);inspectBoardHandoffs(html);return{url,status:200,html}
   },fetchJson:url=>read(url,'json')})
  nativeInventoryEvidence=readInventoryEvidence(acquired)
  const listing=jsonReads.get(LIST)
  need(listing?.length===2&&equal(inventoryByNativeId(listing[0]),inventoryByNativeId(listing[1])),'whole closing native listing model changed')
  const jobs=[]
  for(const job of acquired){
   const url=detailURL(job.jobId),opening=jsonReads.get(url)?.[0],closing=jsonReads.get(url)?.[1]
   if(!equal(opening,closing)){heldRecords.push({jobId:job.jobId,reason:'whole-native-detail-closing-changed',opening,closing});continue}
   const native=opening?.data?.[0]
   if(!native||!completeCriteria(native)){heldRecords.push({jobId:job.jobId,reason:'unreviewed-native-fields-or-full-visible-criteria',opening,closing});continue}
   const rssRow=rss?.rows.find(row=>row.id===job.jobId)
   if(rssRow&&!rssCriteriaMatches(rssRow,native)){
    const reason='declared-rss-native-criteria-not-reconciled'
    coverageIssues.push(reason+':'+job.jobId)
    heldRecords.push({jobId:job.jobId,reason,opening,closing,rss:structuredClone(rssRow)})
    continue
   }
   const originalListing=listing[0].data.find(record=>record.id===job.jobId)
   jobs.push({...job,jobDescription:native.Job_Description,sourceDescription:native.Job_Description,
    sourceNativeListingRecord:structuredClone(originalListing),sourceNativeDetailRecord:structuredClone(native),
    sourceNativeClosingDetailRecord:structuredClone(closing.data[0]),sourceDetailComplete:true,sourceClosingQualified:true,
    sourceNativeCountry:native.Country,
    applicationSubmitted:false,browserEquivalenceComplete:false})
  }
  io.signal.throwIfAborted()
  const active=listing[1].data.filter(row=>row.Publish===true&&row.Is_Locked===false)
  if(!rss||rss.rows.length!==active.length||rss.rows.some(row=>!active.some(native=>native.id===row.id&&norm(native.Posting_Title)===row.title)))coverageIssues.push('declared-rss-native-identities-not-reconciled')
  for(const job of jobs){
   const row=rss?.rows.find(row=>row.id===job.jobId),doc=readNativeDocument(job.sourceNativeDetailRecord.Job_Description)
   if(!row||row.criteria!==doc.text(doc.nodes(n=>n.tag==='root')[0]))coverageIssues.push('declared-rss-native-criteria-not-reconciled:'+job.jobId)
  }
  complete=nativeInventoryEvidence?.listingComplete===true&&!heldRecords.length&&!coverageIssues.length
  for(const job of jobs)Object.assign(job,{sourceListingComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete})
  const evidence=audit(),raw=listing[0].data
  Object.assign(evidence,{configuredPublicRecordCount:raw.length,configuredPublicActiveRecordCount:active.length,fullCriteriaClosingReconciled:!heldRecords.length,companyInventoryComplete:false})
  // Keep the complete raw audit as an own data property. Observation markers
  // must not replace it with their smaller count-only projection.
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence})
  if(!complete)attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:raw.length,
   observedVacancyCount:raw.length,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
  return attachInventoryEvidence(jobs,{status:complete?(raw.length?'complete-inventory':'verified-empty'):'coverage-gap',surface:BOARD,firstParty:true,listingComplete:complete,
   lifecycleCleanupAllowed:complete,reportedTotal:raw.length,indiaFacetCount:complete?jobs.length:null,pagesFetched:originals.length,
   verifiedAt:typeof options.now==='function'?options.now():options.now??new Date().toISOString(),reason:complete?'configured-public-publisher-portal-api-rss-full-India-details-and-final-membership-reconciled':
    ['configured-public-inventory-incomplete',nativeInventoryEvidence?.listingComplete?null:nativeInventoryEvidence?.reason,...coverageIssues,...heldRecords.map(record=>record.reason+':'+record.jobId)].filter(Boolean).join(';')})
 }catch(error){
  options.signal?.throwIfAborted()
  if(error&&typeof error==='object')Object.defineProperty(error,'nativeCollectionEvidence',{configurable:true,value:audit()})
  throw error
 }finally{io.close();options.signal?.throwIfAborted()}
}
