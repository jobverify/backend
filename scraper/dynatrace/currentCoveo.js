import {createHash} from 'node:crypto'
import {activeHead,readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const PUBLISHER='https://www.dynatrace.com/careers/jobs/'
const SEARCH='https://www.dynatrace.com/api/coveo/search/'
const CLIENT_SHA='e7732c9d8e4401842bf64a88cd5da3aa4509aed57c2e3b1b701b3e1123f90f59'
// The reviewed native component makes this one unfiltered read, then paginates
// its results in the browser. Its separate analytics POSTs are not inventory.
const SEARCH_BODY=JSON.stringify({q:null,numberOfResults:1000,wildcards:true,
 fieldsToInclude:['team','office_locations','country','seniority','technologies','flex_option','department','employment_type','is_karriere_at','job_id','region'],
 facets:['team','office_locations','country','seniority','technologies','flex_option'].map(field=>({field,numberOfValues:1000,currentValues:[]}))})
const REVIEWED_WARNING='The searchHub in the query parameters was overridden by the searchHub in the token.'
// Only evidenced country labels may exclude a role from the India inventory.
// New or unqualified labels require review; a nonempty label is not country proof.
const REVIEWED_COUNTRIES=new Set(['Germany','United States','Singapore','Switzerland','Austria','Spain','Sweden','India','United Arab Emirates','United Kingdom','Australia','Canada','Israel','Mexico','Japan','Chile','Brazil'])
const sha=value=>createHash('sha256').update(value).digest('hex')
const norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const requireCurrent=(condition,message)=>{if(!condition)throw new Error('Dynatrace current Coveo: '+message)}
const bound=(value,fallback,ceiling)=>{const n=value??fallback;requireCurrent(Number.isInteger(n)&&n>0&&n<=ceiling,'invalid source bound');return n}

function publisherClient(html){
 const doc=readNativeDocument(html),titles=activeHead(html).titles
 requireCurrent(titles.length===1&&titles[0]==='Job Overview | Dynatrace Careers'
  &&doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='All Dynatrace jobs').length===1,'publisher identity is unqualified')
 const islands=doc.nodes(n=>n.tag==='astro-island'&&n.attrs['component-export']==='JobOverview')
 requireCurrent(islands.length===1&&islands[0].attrs.client==='load','current native component declaration missing')
 const attrs=islands[0].attrs
 requireCurrent(/^\/_deployments\/warthog\/[^/?#]+\/_astro\/JobOverview\.[a-zA-Z0-9_-]+\.js$/.test(attrs['component-url']||''),'native component declaration is unqualified')
 let props
 try{props=JSON.parse(attrs.props)}catch{throw new Error('Dynatrace current Coveo: native component properties are invalid')}
 requireCurrent(props&&Object.keys(props).length===1&&JSON.stringify(props.className)==='[0,"z-10"]','publisher native inventory is not the reviewed unfiltered board')
 return new URL(attrs['component-url'],PUBLISHER).href
}

function parseInventory(body){
 let data
 try{data=JSON.parse(body)}catch{throw new Error('Dynatrace current Coveo: native inventory response is not JSON')}
 requireCurrent(Number.isInteger(data.totalCount)&&data.totalCount>=0&&data.totalCount<=1000
  &&data.totalCountFiltered===data.totalCount&&Array.isArray(data.results)&&data.results.length===data.totalCount,'native inventory count does not reconcile')
 requireCurrent(Array.isArray(data.warnings)&&data.warnings.every(warning=>warning===REVIEWED_WARNING),'unreviewed native search warning')
 const ids=new Set(),urls=new Set(),countries=new Map()
 for(const row of data.results){
  requireCurrent(typeof row.title==='string'&&norm(row.title)&&/^https:\/\/www\.dynatrace\.com\/careers\/jobs\/\d+\/$/.test(row.uri||'')
   &&/^\d+$/.test(row.raw?.job_id||'')&&!ids.has(row.raw.job_id)&&!urls.has(row.uri),'invalid or duplicate native role identity')
  ids.add(row.raw.job_id);urls.add(row.uri)
  const values=row.raw.country
   requireCurrent(Array.isArray(values)&&values.length>0&&values.every(value=>REVIEWED_COUNTRIES.has(value))&&new Set(values).size===values.length,'native role country is unknown or unreviewed')
  for(const value of values)countries.set(value,(countries.get(value)||0)+1)
 }
 const facets=Array.isArray(data.facets)?data.facets.filter(facet=>facet.field==='country'):[]
 requireCurrent(facets.length===1&&facets[0].moreValuesAvailable===false&&Array.isArray(facets[0].values),'native country facet completeness is unknown')
 const values=facets[0].values,seen=new Set()
 for(const item of values){
  requireCurrent(typeof item.value==='string'&&!seen.has(item.value)&&item.state==='idle'&&Number.isInteger(item.numberOfResults)
   &&item.numberOfResults===(countries.get(item.value)||0),'native country facet count does not reconcile')
  seen.add(item.value)
 }
 requireCurrent([...countries.keys()].every(country=>seen.has(country)),'native country facet omitted a country')
 return {rows:data.results,total:data.totalCount,indiaCount:countries.get('India')||0,warnings:data.warnings}
}

function signature(inventory){
 return JSON.stringify(inventory.rows.map(row=>({title:row.title,uri:row.uri,raw:{job_id:row.raw.job_id,country:row.raw.country,office_locations:row.raw.office_locations,team:row.raw.team,employment_type:row.raw.employment_type}})).sort((a,b)=>a.uri.localeCompare(b.uri)))
}

function sectionText(doc,container,heading){
 const children=container.children,at=children.findIndex(node=>typeof node!=='string'&&node.tag==='h2'&&doc.text(node)===heading)
 if(at<0)return ''
 const text=[]
 for(const node of children.slice(at+1)){
  if(typeof node!=='string'&&/^h[12]$/.test(node.tag))break
  text.push(typeof node==='string'?norm(node):doc.text(node))
 }
 return norm(text.join(' '))
}

function qualifyDetail(html,row,now){
 const doc=readNativeDocument(html,{sourceRanges:true})
 const headings=doc.nodes(n=>n.tag==='h1').map(n=>doc.text(n))
 requireCurrent(headings.length>0&&headings.every(title=>title===norm(row.title)),'visible role identity differs from native listing')
 const postings=[]
 for(const node of doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')){
  let value;try{value=JSON.parse(node.raw)}catch{continue}
  for(const item of Array.isArray(value)?value:[value])if(item?.['@type']==='JobPosting')postings.push(item)
 }
 requireCurrent(postings.length===1,'structured role identity is unqualified')
 const posting=postings[0],pageID=new URL(row.uri).pathname.split('/').filter(Boolean).at(-1)
 requireCurrent(posting.url===row.uri&&posting.title===norm(row.title)&&String(posting.identifier?.value)===pageID,'structured role identity differs from current detail')
 requireCurrent(posting.hiringOrganization?.name==='Dynatrace'&&posting.hiringOrganization?.url==='https://www.dynatrace.com'
  &&posting.identifier?.name==='Dynatrace','structured employer is unqualified')
 const boxes=doc.nodes(n=>n.attrs['data-slot']==='info-box')
 requireCurrent(boxes.length===1,'role country metadata container is unqualified')
 const metadata=doc.nodes(n=>n.tag==='p',boxes[0]).map(n=>doc.text(n))
 requireCurrent(metadata.filter(text=>text==='India').length===1&&row.raw.country.includes('India'),'role country conflicts with the native inventory')
 const locations=Array.isArray(posting.jobLocation)?posting.jobLocation:[posting.jobLocation]
 const countries=locations.flatMap(place=>place?.address&&typeof place.address==='object'&&place.address.addressCountry!=null?[place.address.addressCountry]:[])
 requireCurrent(countries.every(country=>/^(?:India|IN)$/i.test(norm(typeof country==='string'?country:country?.name))),'structured country conflicts with the native inventory')
 requireCurrent(metadata.filter(text=>text===`Job Id: ${row.raw.job_id}`).length===1,'visible requisition identity differs from the native inventory')
 const descriptions=doc.nodes(n=>n.tag==='div'&&doc.hasClass(n,'job-detail-text'))
 requireCurrent(descriptions.length===1,'active full criteria container missing or ambiguous')
 const container=descriptions[0]
 requireCurrent(Number.isInteger(container.sourceOpenEnd)&&Number.isInteger(container.sourceCloseStart),'full criteria container is unterminated')
 requireCurrent(sectionText(doc,container,'Your role at Dynatrace').length>=100
  &&sectionText(doc,container,'What will help you succeed').length>=100,'full required criteria are incomplete')
 const descriptionHtml=html.slice(container.sourceOpenEnd,container.sourceCloseStart),description=extractActiveDescription(descriptionHtml)
 requireCurrent(description&&description.length>=200&&!/lorem ipsum/i.test(description),'full required criteria are unqualified')
 requireCurrent(typeof posting.datePosted==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(posting.datePosted)
  &&Number.isFinite(Date.parse(posting.datePosted))&&Date.parse(posting.datePosted)<=now.getTime(),'posted date is unqualified')
 let closingDate
 if(posting.validThrough!=null){
  requireCurrent(typeof posting.validThrough==='string'&&Number.isFinite(Date.parse(posting.validThrough))&&Date.parse(posting.validThrough)>now.getTime(),'explicit closing date is expired or unqualified')
  closingDate=new Date(posting.validThrough).toISOString()
 }
 return {jobId:String(row.raw.job_id),title:norm(row.title),company:'Dynatrace',companyName:'Dynatrace',source:'dynatrace',
  location:[...(row.raw.office_locations||[]),'India'].join(', '),country:'India',countryCode:'IN',
  description,descriptionHtml,sourceDescription:descriptionHtml,postedDate:new Date(posting.datePosted).toISOString(),...(closingDate?{closingDate}:{}),
  jobUrl:row.uri,url:row.uri,applyUrl:row.uri,employmentType:posting.employmentType?.join(', '),workplaceType:posting.jobLocationType,
  sourceListingUrl:PUBLISHER,sourceDetailUrl:row.uri,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
  sourceEmployerVerified:true,sourceCountryVerified:true,sourceDescriptionComplete:true,nativePublisherPageId:pageID,
 }
}

export async function runCurrentDynatrace({fetchImpl=globalThis.fetch,signal,now=new Date(),maxDetails,maxRequests,sourceTimeoutMs}={}){
 requireCurrent(now instanceof Date&&Number.isFinite(now.getTime()),'invalid current time')
 const detailLimit=bound(maxDetails,60,100),requestLimit=bound(maxRequests,80,140),deadline=AbortSignal.timeout(bound(sourceTimeoutMs,90000,180000))
 const combined=signal?AbortSignal.any([signal,deadline]):deadline,receipts=[],heldRecords=[];let requests=0,detailsRead=0
 combined.throwIfAborted()
 async function read(url,body){
  combined.throwIfAborted();requireCurrent(++requests<=requestLimit,'request bound reached')
  const response=await fetchImpl(url,{method:body?'POST':'GET',body,credentials:'omit',redirect:'error',
   headers:{Accept:body?'application/json':'text/html,application/javascript',...(body?{'Content-Type':'application/json'}:{})},signal:AbortSignal.any([combined,AbortSignal.timeout(18000)])})
  requireCurrent(response.status===200,`native request HTTP ${response.status}`)
  requireCurrent(!response.url||response.url===url,'native request redirected unexpectedly')
  const text=await response.text();requireCurrent(Buffer.byteLength(text)<=6*1024*1024,'response body bound reached')
  receipts.push({url,method:body?'POST':'GET',status:response.status,bodySHA256:sha(text),bodyBytes:Buffer.byteLength(text)})
  return text
 }
 const client=publisherClient(await read(PUBLISHER))
 requireCurrent(sha(await read(client))===CLIENT_SHA,'unreviewed native client contract')
 const opening=parseInventory(await read(SEARCH,SEARCH_BODY)),jobs=[]
 for(const row of opening.rows.filter(row=>row.raw.country.includes('India'))){
  if(detailsRead>=detailLimit){heldRecords.push({id:String(row.raw.job_id),reason:'detail-bound-reached'});continue}
  const html=await read(row.uri);detailsRead++
  try{jobs.push(qualifyDetail(html,row,now))}catch(error){heldRecords.push({id:String(row.raw.job_id),reason:error.message})}
 }
 const closing=parseInventory(await read(SEARCH,SEARCH_BODY))
 requireCurrent(opening.total===closing.total&&opening.indiaCount===closing.indiaCount&&signature(opening)===signature(closing),'closing inventory changed; cannot reconcile current membership')
 requireCurrent(publisherClient(await read(PUBLISHER))===client,'publisher client declaration changed during the read')
  // The publisher declares this unfiltered board as "All Dynatrace jobs".
  // Its complete country census and every matching India detail establish the
  // public inventory scope; application submission is not an inventory check.
  const complete=heldRecords.length===0&&jobs.length===opening.indiaCount
  for(const job of jobs){
   job.sourceListingComplete=complete
   job.sourceScopeComplete=complete
   job.lifecycleCleanupAllowed=complete
  }
 const evidence={source:'dynatrace',surface:PUBLISHER,nativeContract:'first-party-coveo-search',reportedTotal:opening.total,
   observedRecords:opening.rows.length,indiaFacetCount:opening.indiaCount,observedInventoryComplete:true,qualifiedInventoryComplete:complete,
  foreignRecords:opening.rows.length-opening.indiaCount,detailsRead,detailBoundReached:opening.indiaCount>detailLimit,heldRecords,returnedJobs:jobs.length,
   sourceScopeComplete:complete,publicRoleLinksVerified:complete,lifecycleCleanupAllowed:complete,searchWarnings:opening.warnings,
   scope:'employer-declared-all-jobs-public-inventory; complete-native-country-census; matching-current-India-detail-pages',
   remainingConditions:heldRecords.length?['native-records-held']:[],receipts}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence,configurable:true})
  return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):(jobs.length?'discovery-only':'coverage-gap'),surface:PUBLISHER,firstParty:true,listingComplete:complete,
   lifecycleCleanupAllowed:complete,pagesFetched:requests,reportedTotal:complete&&!jobs.length?0:opening.total,indiaFacetCount:opening.indiaCount,verifiedAt:new Date().toISOString(),
   reason:'current-coveo-native-inventory; '+(complete?'complete-declared-public-inventory-and-India-country-census':'native-records-held')})
}
