import {createHash} from 'node:crypto'
import {isDeepStrictEqual as equal} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {boundedDeclaredPublicGet} from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import {isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'
import {normalizeCity} from '../../scraper-support/utils/cityNormalizer.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE='boeingindia',HOME='https://www.boeing.com/careers/',LANDING='https://jobs.boeing.com/',SEARCH=LANDING+'search-jobs/India/185/2/1269750/22/79/50/2'
const need=(condition,message)=>{if(!condition)throw Object.assign(Error('Boeing current collection: '+message),{failureKind:'coverage_gap',abortRetries:true})}
const one=(values,message)=>{need(values.length===1,message);return values[0]}
const norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const fold=value=>norm(value).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/national capital territory of delhi/g,'delhi').replace(/bengaluru/g,'bangalore')
const sha=value=>createHash('sha256').update(value).digest('hex')
const textOf=html=>{const doc=readNativeDocument(html);return doc.text(doc.nodes(n=>n.tag==='root')[0])}
const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value
const pageURL=page=>page===1?SEARCH:SEARCH+'?p='+page
const nativeRoleURL=url=>{try{const value=new URL(url);return value.origin==='https://jobs.boeing.com'&&!value.username&&!value.password&&!value.search&&!value.hash&&/^\/job\/[^/]+\/[^/]+\/185\/\d+$/.test(value.pathname)}catch{return false}}
const number=(value,label)=>{need(/^\d+$/.test(value??'')&&Number.isSafeInteger(Number(value)),label);return Number(value)}

export function parseCurrentBoeingListing(html,page=1){
 const doc=readNativeDocument(html)
 need(activeHead(html).titles.some(t=>/\bBoeing\b/.test(t)),'active search publisher missing')
 const section=one(doc.nodes(n=>n.attrs['data-selector-name']==='searchresults'),'native search container missing'),attrs=section.attrs
 need(attrs['data-location']==='India'&&attrs['data-location-path']==='1269750'&&attrs['data-organization-ids']==='185'&&attrs['data-keywords']==='','native India/employer query changed')
 const total=number(attrs['data-total-job-results'],'native total missing'),pages=number(attrs['data-total-pages'],'native page count missing')
 need(total<=10000&&pages>=1&&pages<=100&&number(attrs['data-current-page'],'native current page missing')===page,'native pagination invalid')
 need(number(attrs['data-total-results'],'native result total missing')===total,'native totals disagree')
 const links=doc.nodes(n=>n.tag==='a'&&doc.hasClass(n,'search-results__job-link'),section)
 const cards=doc.nodes(n=>n.tag==='li'&&doc.nodes(n=>n.tag==='a'&&doc.hasClass(n,'search-results__job-link'),n).length===1,section).map(node=>{
  const link=one(doc.nodes(n=>n.tag==='a'&&doc.hasClass(n,'search-results__job-link'),node),'native card link missing')
  const sourceUrl=new URL(link.attrs.href,LANDING).href,jobId=link.attrs['data-job-id'],title=doc.text(link)
  need(nativeRoleURL(sourceUrl)&&/^\d+$/.test(jobId??'')&&sourceUrl.endsWith('/'+jobId)&&title,'native card identity changed')
  const location=doc.text(one(doc.nodes(n=>doc.hasClass(n,'location'),node),'native card location missing'))
  const posted=doc.text(one(doc.nodes(n=>doc.hasClass(n,'date'),node),'native card date missing'))
  const match=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(posted);need(match,'native card date format changed')
  const postingDate=`${match[3]}-${match[1]}-${match[2]}`;need(date(postingDate),'native card date invalid')
  return{jobId,title,location,postingDate,sourceUrl}
 })
 need(cards.length===links.length&&new Set(cards.map(c=>c.jobId)).size===cards.length,'missing or duplicate native cards')
 need(total===0?cards.length===0&&attrs['data-no-results']==='true'&&doc.text(section).includes('0 results found in India'):cards.length>0&&cards.length<=total,'native count does not match cards')
 return{page,pages,total,cards}
}

const schemaKeys=new Set(['@context','@type','baseSalary','datePosted','description','educationRequirements','employmentType','identifier','industry','title','url','workHours','directApply','hiringOrganization','jobLocation'])
export function parseCurrentBoeingDetail(html,listing,stamp){
 const doc=readNativeDocument(html,{sourceRanges:true})
 need(one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'native canonical missing').attrs.href===listing.sourceUrl,'native canonical identity changed')
 const section=one(doc.nodes(n=>n.attrs['data-selector-name']==='jobdetails'),'native detail container missing')
 need(section.attrs['data-org-id']==='185'&&section.attrs['data-job-id']===listing.jobId,'native employer or detail ID changed')
 const title=doc.text(one(doc.nodes(n=>n.tag==='h1'&&doc.hasClass(n,'job-description__job-title'),section),'native role title missing'))
 need(title===listing.title,'native listing/detail titles disagree')
 const schemas=doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json').flatMap(n=>{const value=JSON.parse(n.raw);return value['@graph']??[value]})
 const schema=one(schemas.filter(s=>s['@type']==='JobPosting'),'native job schema missing')
 need(schema.url===listing.sourceUrl&&norm(schema.title)===title&&schema.hiringOrganization?.name==='Boeing','native structured employer/title identity changed')
 const requisitionId=schema.identifier?.value
 need(/^JR\d+$/.test(requisitionId??'')&&schema.identifier.name==='Job ID','native requisition identifier invalid')
 const visibleId=doc.text(one(doc.nodes(n=>doc.hasClass(n,'job-id'),section),'native visible requisition missing')).replace(/^Job ID\s*/,'')
 need(visibleId===requisitionId,'native visible and structured requisitions disagree')
 const links=doc.nodes(n=>n.tag==='a'&&doc.hasClass(n,'job-apply'),section)
 need(links.length>0,'native application declaration missing')
 const applyURL=links[0].attrs.href
 // The native role declares both revisionless requisitions and positive numeric
 // revisions. Match the complete requisition segment, not a substring prefix.
 const applicationPath=new RegExp('^/EXTERNAL_CAREERS/job/[^/]+/[^/]+_'+requisitionId+'(?:-[1-9]\\d*)?/apply$')
 for(const link of links){
  const address=new URL(link.attrs.href)
  need(address.origin==='https://boeing.wd1.myworkdayjobs.com'&&!address.username&&!address.password&&!address.search&&!address.hash
   &&applicationPath.test(address.pathname)
   &&link.attrs.href===applyURL&&link.attrs['data-apply-url']===applyURL&&link.attrs['data-job-id']===listing.jobId&&link.attrs['data-job-organization-id']==='185','native application identity changed')
 }
 const visibleLocation=doc.text(one(doc.nodes(n=>doc.hasClass(n,'job-description__job-location'),section),'native visible workplace missing'))
 const descriptionNode=one(doc.nodes(n=>n.attrs.id==='ats-description',section),'native description missing')
 const descriptionHtml=html.slice(descriptionNode.sourceOpenEnd,descriptionNode.sourceCloseStart),description=doc.text(descriptionNode)
 const raw={listing,schema,visibleLocation,descriptionHtml,description,applyUrl:applyURL}
 let reason=null
 if(Object.keys(schema).some(key=>!schemaKeys.has(key)))reason='native-schema-unqualified'
 else if(typeof schema.description!=='string'||description.length<100||textOf(schema.description)!==description)reason='native-criteria-conflict'
 else if(!date(schema.datePosted)||schema.datePosted!==listing.postingDate||Date.parse(schema.datePosted)>Date.parse(stamp))reason='native-publication-date-conflict'
 const places=Array.isArray(schema.jobLocation)?schema.jobLocation:[]
 if(!places.length||places.some(p=>!p?.address||!['India','IN','United States','US'].includes(p.address.addressCountry)))reason??='native-country-unqualified'
 const india=places.filter(p=>['India','IN'].includes(p?.address?.addressCountry))
 if(!india.length&&/\bIndia\b/.test(listing.location))reason??='native-country-conflict'
 if(india.some(p=>!norm(p.address.addressRegion)||!fold(visibleLocation).includes(fold(p.address.addressRegion))
  ||norm(p.address.addressLocality)&&!fold(visibleLocation).includes(fold(p.address.addressLocality))))reason??='native-location-conflict'
 if(reason||!india.length)return{...raw,reason:reason??'no-native-india-workplace',job:null,excluded:!reason&&!india.length}
 const locations=places.map(p=>[p.address.addressLocality,p.address.addressRegion,p.address.addressCountry].filter(Boolean).join(', '))
 const value=className=>{const values=doc.nodes(n=>doc.hasClass(n,className),section);return values.length===1?doc.text(values[0]).replace(/^(?:Category|Role Type)\s*/,''):null}
 const job={source:SOURCE,company:'Boeing India',companyDomain:'jobs.boeing.com',companyCareerPage:SEARCH,atsPlatform:'talentbrew-radancy',
  jobId:listing.jobId,requisitionId,title,sourceUrl:listing.sourceUrl,applyUrl:applyURL,link:applyURL,location:visibleLocation,locations,country:'India',city:india.length===1?normalizeCity(india[0].address.addressLocality||india[0].address.addressRegion):null,
  sourceCountryEvidence:{method:'explicit-native-role-address-country',nativeLocations:structuredClone(places),includesForeignWorkplace:places.length!==india.length},
  department:value('job-category'),remoteStatus:value('job-role-type'),employmentType:schema.employmentType==='Regular'?'Full-time':schema.employmentType,
  postingDate:schema.datePosted,closingDate:null,jobDescription:description,sourceDescription:descriptionHtml,nativeJobPosting:structuredClone(schema),nativeVisibleLocation:visibleLocation,
  sourceDetailComplete:true,sourceRenderedCriteriaComplete:false,sourceApplicationQualificationComplete:false,sourceAvailabilityVerified:false,activeApplyVerified:false,
  sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,scrapedAt:stamp}
 return{...raw,reason:null,job,excluded:false}
}

export async function collectCurrentBoeing({fetchImpl=globalThis.fetch,signal:callerSignal,requestIntervalMs=1000,now=()=>new Date().toISOString(),maxJobs=null,maxPages=Infinity}={}){
 need(maxJobs==null||Number.isSafeInteger(maxJobs)&&maxJobs>=0,'invalid job limit')
 need(maxPages===Infinity||Number.isSafeInteger(maxPages)&&maxPages>=1&&maxPages<=100,'invalid page limit')
 need(Number.isSafeInteger(requestIntervalMs)&&requestIntervalMs>=0&&(requestIntervalMs>=1000||fetchImpl!==globalThis.fetch),'invalid public request interval')
 const signal=AbortSignal.any([AbortSignal.timeout(180000),...(callerSignal?[callerSignal]:[])]),stamp=now();need(Number.isFinite(Date.parse(stamp)),'invalid collection clock')
 const responses=[],allowed=new Set([HOME,LANDING,SEARCH]);let bytesTotal=0,lastRead=0
 const read=async url=>{
  signal.throwIfAborted();need(allowed.has(url)&&responses.length<100,'undeclared native request or request bound')
  if(lastRead&&Date.now()-lastRead<requestIntervalMs)await delay(requestIntervalMs-(Date.now()-lastRead),undefined,{signal});lastRead=Date.now()
  const response=await boundedDeclaredPublicGet(url,{signal,fetchImpl:(target,init)=>fetchImpl(target,{...init,credentials:'omit'}),overflowError:Error('Boeing native response bound')})
  signal.throwIfAborted();need(response.url===url,'native response URL identity changed')
  const body=Buffer.from(response.bodyBase64,'base64');bytesTotal+=body.length;need(body.length<=4000000&&bytesTotal<=40000000,'native response byte bound')
  responses.push({url,status:response.status,bytes:body.length,sha256:sha(body)})
  const challenge=isHttpAccessChallenge({status:response.status,headers:new Headers(response.headers)})
  if(challenge||response.status!==200&&!(url===HOME&&response.status===301&&new URL(response.headers.location).href===LANDING))
   throw Object.assign(Error('Boeing native HTTP '+response.status),{status:response.status,httpStatus:response.status,accessChallenge:challenge,publicReadFailure:true,abortRetries:true})
  return{...response,html:body.toString('utf8')}
 }
 const publisher=async()=>{
  const entry=await read(HOME);need(entry.status===301,'employer careers redirect changed')
  const page=await read(LANDING),doc=readNativeDocument(page.html)
  need(activeHead(page.html).titles.some(t=>/\bBoeing\b/.test(t))&&doc.nodes(n=>n.tag==='a'&&n.attrs.href==='https://boeing.wd1.myworkdayjobs.com/en-US/EXTERNAL_CAREERS/login').length>0,'active careers employer identity changed')
 }
 const inventory=async()=>{
  const pages=[];let cards=[],total=null,expectedPages=null
  for(let page=1;page<=Math.min(expectedPages??100,maxPages);page++){
   const url=pageURL(page);allowed.add(url)
   const parsed=parseCurrentBoeingListing((await read(url)).html,page)
   need(total===null||total===parsed.total&&expectedPages===parsed.pages,'native pagination totals changed')
   total=parsed.total;expectedPages=parsed.pages;pages.push(parsed);cards.push(...parsed.cards)
  }
  need(new Set(cards.map(c=>c.jobId)).size===cards.length,'native pagination duplicates')
  const limited=pages.length<expectedPages
  need(limited||cards.length===total,'native pagination did not reconcile total')
  for(const card of cards)allowed.add(card.sourceUrl)
  return{pages,cards,total,limited}
 }
 const details=async cards=>{const rows=[];for(const card of cards)rows.push(parseCurrentBoeingDetail((await read(card.sourceUrl)).html,card,stamp));return rows}
 await publisher();const opening=await inventory(),selected=maxJobs?opening.cards.slice(0,maxJobs):opening.cards
 const first=await details(selected)
 await publisher();const closing=await inventory();need(equal(opening,closing),'closing native membership changed')
 const last=await details(selected);need(equal(first,last),'closing native full criteria changed')
 const final=await inventory();need(equal(opening,final),'final native membership changed after details')
 const jobs=last.flatMap(row=>row.job?[row.job]:[]),failures=last.filter(row=>!row.job&&!row.excluded).map(row=>({stage:'native-detail',nativeJobId:row.listing.jobId,sourceUrl:row.listing.sourceUrl,failureKind:row.reason}))
 const limited=opening.limited||selected.length<opening.cards.length
 const audit={source:SOURCE,observedListingCount:opening.cards.length,nativeBoardTotal:opening.total,candidateDetails:selected.length,extractedDetailJobs:jobs.length,
  sourceScopeComplete:false,lifecycleCleanupAllowed:false,sourceCompanyWideScopeComplete:false,sourceApplicationQualificationComplete:false,sourceRenderedCriteriaComplete:false,
  sourceHoldReasons:['public-application-unqualified','browser-rendering-unqualified'],limited,listingPaginationComplete:!limited,closingInventoryMatches:true,finalInventoryReadAfterDetails:true,
  opening,closing,final,openingDetails:first,closingDetails:last,observedDetails:structuredClone(jobs),jobs:jobs.map(j=>({id:j.jobId})),exclusions:last.filter(row=>row.excluded).map(row=>({id:row.listing.jobId,reason:row.reason})),failures,responses,productionWrites:false}
 // Audit snapshots own independent row objects before attaching batch evidence.
 const output=jobs.map(job=>({...job}))
 attachSourceObservationEvidence(output,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:opening.cards.length,observedVacancyCount:opening.cards.length,sourceScopeComplete:false})
 Object.defineProperty(output,'nativeCollectionEvidence',{value:audit,configurable:true});if(output.length)output[0].nativeCollectionEvidence=audit
 attachInventoryEvidence(output,{status:'coverage-gap',surface:SEARCH,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:responses.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:stamp,
  reason:'All sampled native cards and full details are paired and final membership is rechecked. Application/rendering qualification and any native location or criteria conflicts remain held.'})
 signal.throwIfAborted();return output
}
