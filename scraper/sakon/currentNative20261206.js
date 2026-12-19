import {createHash} from 'node:crypto'
import {activeHead,activeRecruitmentNavigationDeclarations,extractActiveDescription,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {buildHttpError} from '../../scraper-support/utils/fetch.js'

const PAGE='https://www.sakon.com/join-us',API='https://api.lever.co/v0/postings/sakon'
const CLIENT='https://www.sakon.com/hubfs/hub_generated/module_assets/1/197201943578/1770388374084/module_careers-n-jobs.min.js'
const CLIENT_SHA='22833a3c73f5352f2189eb7e01766b1fa5db0dfbe17a5e98dc7f6abccc9b909e'
const norm=value=>String(value??'').replace(/\s+/g,' ').trim(),sha=value=>createHash('sha256').update(value).digest('hex')
const current=(condition,message)=>{if(!condition)throw Error('Sakon current native inventory: '+message)}
const one=(nodes,label)=>{current(nodes.length===1,'one active '+label+' is required');return nodes[0]}
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const bound=(value,fallback,max)=>{const n=value??fallback;current(Number.isInteger(n)&&n>0&&n<=max,'invalid source bound');return n}
const text=value=>norm(extractActiveDescription(value))
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(?:T\S+)?$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value.slice(0,10)
// Frame fallback text is inert; its separate declaration flag still changes scope.
const hasActiveFrame=node=>node.activeFrame===true||!node.inert&&(node.children||[]).some(child=>typeof child==='object'&&hasActiveFrame(child))

function publisher(html){
 const doc=readNativeDocument(html)
 current(activeHead(html).titles.length===1&&activeHead(html).titles[0]==='Careers','publisher title changed')
 current(one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'publisher canonical').attrs.href===PAGE,'publisher canonical changed')
 current(doc.text(one(doc.nodes(n=>n.tag==='h1'),'publisher heading'))==='Join the Team Powering the Intelligence Behind Global Telecom','publisher identity changed')
 one(doc.nodes(n=>n.tag==='h2'&&doc.text(n)==='Ready to Join Us?'),'recruitment heading')
 one(doc.nodes(n=>n.tag==='div'&&n.attrs.id==='target'),'jobs target')
 one(doc.nodes(n=>n.tag==='select'&&n.attrs.id==='dept-dropdown'),'department filter')
 one(doc.nodes(n=>n.tag==='select'&&n.attrs.id==='loc-dropdown'),'location filter')
 one(doc.nodes(n=>n.tag==='script'&&n.attrs.src===CLIENT),'declared complete-inventory controller')
 current(!hasActiveFrame(doc.nodes(()=>true)[0]),'additional embedded inventory is unreviewed')
 current(activeRecruitmentNavigationDeclarations(html).every(link=>link.href===PAGE),'additional recruitment navigation leaves scope unqualified')
 for(const node of doc.nodes(n=>n.tag==='a'&&n.attrs.href)){
  const url=new URL(node.attrs.href,PAGE)
  if(/\b(?:jobs?|careers?|openings?|positions?|apply)\b/i.test(doc.text(node))||/\/(?:jobs?|careers?)(?:\/|$)/i.test(url.pathname)||/lever\.co|greenhouse|ashbyhq|myworkdayjobs/i.test(url.hostname))
   current(url.href===PAGE,'additional recruitment handoff leaves scope unqualified')
 }
}

function inventory(body){
 let rows;try{rows=JSON.parse(body)}catch{throw Error('Sakon current native inventory: invalid feed JSON')}
 current(Array.isArray(rows)&&rows.length<=100,'full native array missing or exceeds source bound')
 const ids=new Set()
 for(const row of rows){
  current(plain(row)&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(row.id)&&!ids.has(row.id),'invalid or duplicate native identity');ids.add(row.id)
  current(typeof row.text==='string'&&norm(row.text).length>=3&&plain(row.categories)&&typeof row.categories.location==='string'&&norm(row.categories.location),'native title/location missing')
  current(row.hostedUrl==='https://jobs.lever.co/sakon/'+row.id&&row.applyUrl===row.hostedUrl+'/apply','native employer tenant or role URL changed')
 }
 return rows
}

function detail(html,row){
 const doc=readNativeDocument(html),head=activeHead(html)
 current(head.titles.length===1&&head.titles[0]==='Sakon - '+row.text&&head.metas.filter(m=>m.property==='og:url'&&m.content===row.hostedUrl).length===1,'native detail URL/title identity disagrees')
 const schemaNode=one(doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json'),'native JobPosting')
 let schema;try{schema=JSON.parse(schemaNode.raw)}catch{throw Error('Sakon current native inventory: invalid native JobPosting JSON')}
 current(schema?.['@type']==='JobPosting'&&schema.title===row.text&&schema.hiringOrganization?.name==='Sakon','native hiring employer/title is not qualified')
 const header=one(doc.nodes(n=>doc.hasClass(n,'posting-headline')),'native role header')
 current(doc.text(one(doc.nodes(n=>n.tag==='h2',header),'native role title'))===norm(row.text),'active native title differs')
 current(doc.text(one(doc.nodes(n=>doc.hasClass(n,'location'),header),'native role location'))===norm(row.categories.location),'active native location differs')
 current(schema.jobLocation?.address?.addressLocality===row.categories.location,'structured native location differs')
 current(doc.nodes(n=>n.tag==='a'&&n.attrs.href===row.applyUrl&&doc.text(n)==='Apply for this job').length>=1,'active current application link missing')
 current(typeof row.country==='string'&&/^[A-Z]{2}$/.test(row.country)&&!['ZZ','XA','XB','XK'].includes(row.country)
  &&Boolean(new Intl.DisplayNames(['en'],{type:'region',fallback:'none'}).of(row.country)),'native role country is unknown')
 current(Array.isArray(row.categories.allLocations)&&row.categories.allLocations.length===1&&row.categories.allLocations[0]===row.categories.location,'multiple native locations require additional country proof')
 current(!schema.jobLocation.address.addressCountry||schema.jobLocation.address.addressCountry===row.country,'native country evidence conflicts')
 current(['onsite','hybrid'].includes(row.workplaceType),'remote eligibility country requires additional proof')
 current(typeof row.description==='string'&&text(row.description).length>=150&&Array.isArray(row.lists)&&row.lists.length>0,'full native description missing')
 const parts=[text(row.description)]
 for(const list of row.lists){current(plain(list)&&typeof list.text==='string'&&norm(list.text)&&typeof list.content==='string'&&text(list.content),'native criteria section incomplete');parts.push(norm(list.text)+' '+text(list.content))}
 current(typeof row.additional==='string','native additional description missing');if(text(row.additional))parts.push(text(row.additional))
 const content=one(doc.nodes(n=>doc.hasClass(n,'posting-page')),'native posting body')
 const sections=doc.nodes(n=>doc.hasClass(n,'section')&&doc.hasClass(n,'page-centered')&&!doc.hasClass(n,'posting-header')&&!doc.hasClass(n,'last-section-apply')&&n.attrs['data-qa']!=='ai-disclaimer',content)
 current(sections.length===parts.length&&sections.every((section,i)=>doc.text(section)===parts[i]),'active full native description differs from feed')
 const description=parts.join('\n\n'),countryEvidence={kind:'declared-native-country-and-single-onsite-location',countryCode:row.country,location:row.categories.location,workplaceType:row.workplaceType,detailUrl:row.hostedUrl}
 return {schema,description,countryEvidence}
}

export async function runCurrentSakon({fetchImpl=globalThis.fetch,signal,maxDetails,maxJobs,maxRequests,sourceTimeoutMs}={}){
 const detailLimit=bound(maxDetails,40,100),requestLimit=bound(maxRequests,45,105),jobLimit=maxJobs==null?null:bound(maxJobs,40,100)
 const timeout=AbortSignal.timeout(bound(sourceTimeoutMs,90000,120000)),combined=signal?AbortSignal.any([signal,timeout]):timeout
 const receipts=[],jobs=[],heldRecords=[],foreignCountryEvidence=[];let requests=0,indiaRecords=0,foreignRecords=0
 async function read(url){
  combined.throwIfAborted();current(++requests<=requestLimit,'source request bound reached')
  const response=await fetchImpl(url,{method:'GET',redirect:'error',credentials:'omit',headers:{Accept:'application/json,text/html,application/javascript','User-Agent':'JobverifyScraper/1.0'},signal:AbortSignal.any([combined,AbortSignal.timeout(15000)])})
  if(response.status!==200){const error=buildHttpError(response,url);if([403,429].includes(response.status))error.abortRetries=true;await response.body?.cancel().catch(()=>{});throw error}
  current(!response.url||response.url===url,'HTTP response URL changed')
  const reader=response.body?.getReader(),chunks=[];let bytes=0
  if(reader)try{for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.length;current(bytes<=4*1024*1024,'response body bound reached');chunks.push(Buffer.from(part.value))}}finally{await reader.cancel().catch(()=>{})}
  combined.throwIfAborted();const body=Buffer.concat(chunks).toString();receipts.push({url,status:200,bytes,sha256:sha(body)});return body
 }
 publisher(await read(PAGE))
 // This pinned current module fetches one complete array. View More only reveals
 // rows already in that response; #no-data is a hidden filter default.
 current(sha(await read(CLIENT))===CLIENT_SHA,'unreviewed complete-inventory controller')
 const opening=inventory(await read(API));current(opening.length<=detailLimit,'native detail bound reached')
 for(const row of opening){
  const html=await read(row.hostedUrl)
  try{
   const {schema,description,countryEvidence}=detail(html,row)
   if(row.country!=='IN'){foreignRecords++;foreignCountryEvidence.push({jobId:row.id,...countryEvidence});continue}
   indiaRecords++
   const required=row.lists.filter(list=>/^(?:qualifications|requirements|required qualifications|what you bring|what we[’']re looking for):?$/i.test(norm(list.text)))
   current(required.length===1&&text(required[0].content).length>=80&&readNativeDocument(required[0].content).nodes(n=>n.tag==='li').length>=2,'full required India criteria are missing or ambiguous')
   current(/^\d{4}-\d{2}-\d{2}$/.test(schema.datePosted)&&validDate(schema.datePosted)&&Date.parse(schema.datePosted)<=Date.now(),'native posting date missing or invalid')
   if(schema.validThrough!=null)current(validDate(schema.validThrough)&&Date.parse(schema.validThrough)+(schema.validThrough.length===10?86400000:0)>Date.now(),'native closing date is invalid or expired')
   jobs.push({source:'sakon',company:'Sakon',title:row.text,jobId:row.id,country:'India',countryCode:'IN',location:row.categories.location,locations:row.categories.allLocations,
    sourceUrl:row.hostedUrl,jobUrl:row.hostedUrl,link:row.hostedUrl,applyUrl:row.applyUrl,companyCareerPage:PAGE,jobDescription:description,description,postingDate:schema.datePosted,closingDate:schema.validThrough||null,
    employmentType:row.categories.commitment||null,remoteStatus:row.workplaceType==='onsite'?'On-site':'Hybrid',sourceCountryEvidence:countryEvidence,
    sourceEmployerVerified:true,sourceDetailComplete:true,sourceDescriptionComplete:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,scrapedAt:new Date().toISOString()})
  }catch(error){if(combined.aborted||error.abortRetries)throw error;heldRecords.push({jobId:row.id,title:row.text,reason:error.message})}
 }
 const closing=inventory(await read(API));current(JSON.stringify(opening)===JSON.stringify(closing),'closing native inventory changed')
 if(jobLimit&&jobs.length>jobLimit){for(const job of jobs.splice(jobLimit))heldRecords.push({jobId:job.jobId,reason:'source-result-bound-reached'})}
 const complete=heldRecords.length===0&&indiaRecords===jobs.length
 for(const job of jobs){job.sourceListingComplete=complete;job.sourceScopeComplete=complete;job.lifecycleCleanupAllowed=complete}
 const audit={source:'sakon',scope:'complete-current-first-party-declared-Lever-array',nativeInventoryCount:opening.length,indiaRecords:heldRecords.length?null:indiaRecords,knownIndiaRecords:indiaRecords,foreignRecords,
  detailsRead:opening.length,heldRecords,foreignCountryEvidence,returnedJobs:jobs.length,observedInventoryComplete:true,qualifiedInventoryComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,receipts}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):(jobs.length?'discovery-only':'coverage-gap'),surface:PAGE,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,
  pagesFetched:requests,reportedTotal:complete&&!jobs.length?0:opening.length,indiaFacetCount:audit.indiaRecords,verifiedAt:new Date().toISOString(),reason:'current-declared-complete-Lever-array-and-native-detail-country; '+(complete?'complete-public-India-inventory':'native-records-held')})
}
