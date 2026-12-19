import {isDeepStrictEqual} from 'node:util'
import {activeIframeSources, readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {nativeCountryName} from '../../scraper-support/shared/nativeJobPosting.js'

export const CAREERS='https://www.mobileum.com/about/careers-and-culture'
export const RECRUIT='https://mobileum-node.my.salesforce-sites.com/Recruit/'
const SOURCE='mobileum',COMPANY='Mobileum',norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const failure=message=>Object.assign(Error('Mobileum current applicant portal: '+message),{softFailure:true,abortRetries:true,failureKind:'parser_or_contract_error',lifecycleCleanupAllowed:false})
const need=(ok,message)=>{if(!ok)throw failure(message)}
const cells=row=>row.children.filter(n=>typeof n!=='string'&&['td','th'].includes(n.tag)&&!n.inert)
const HEADERS=['Vacancy Name','Vacancy No','Employment Type','Location Country','Location City']
export const hasCurrentCareersSignal=html=>{
 const d=readNativeDocument(html)
 return d.nodes(n=>/^h[1-6]$/.test(n.tag)&&d.text(n)==='Job Opportunities').length===1
   && activeIframeSources(html).filter(src=>{try{return new URL(src,CAREERS).href===RECRUIT}catch{return false}}).length===1
}
const publicRoleUrl=value=>{
 try{const u=new URL(value,RECRUIT);return u.origin===new URL(RECRUIT).origin&&u.pathname==='/Recruit/fRecruit__ApplyJob'&&!u.username&&!u.password&&!u.hash
   && /^VN\d+$/.test(u.searchParams.get('vacancyNo')??'')&&u.searchParams.get('portal')==='Vacancies'&&[...u.searchParams.keys()].length===2?u.href:null}catch{return null}
}
export function readApplicantInventory(html){
 const d=readNativeDocument(html),tables=d.nodes(n=>n.tag==='table').filter(table=>{
  const headers=d.nodes(n=>n.tag==='th',table).map(n=>d.text(n).replace(/[▲▼]/g,'').trim())
  return isDeepStrictEqual(headers,HEADERS)
 })
 need(d.nodes(n=>n.tag==='h1'&&d.text(n)==='Applicant Portal').length===1&&d.nodes(n=>n.tag==='h2'&&d.text(n)==='Current Vacancies').length===1&&tables.length===1,'Vacancy table identity changed')
 const bodies=d.nodes(n=>n.tag==='tbody',tables[0]);need(bodies.length===1,'Vacancy table body absent/ambiguous')
 const children=bodies[0].children.filter(n=>typeof n!=='string'),jobs=[],held=[],rows=d.nodes(n=>n.tag==='tr'&&d.hasClass(n,'dataRow'),bodies[0]),ids=new Set()
 if(children.length!==rows.length||children.some(n=>n.inert||n.tag!=='tr'||!d.hasClass(n,'dataRow')))held.push({reason:'Unqualified or inactive table rows prevent complete inventory'})
 for(const [index,row]of rows.entries()){
  try{
   const columns=cells(row);need(columns.length===5,'Vacancy columns changed')
   const values=columns.map(d.text),links=d.nodes(n=>n.tag==='a'&&n.attrs.href,columns[0]);need(links.length===1,'Vacancy link absent/ambiguous')
   const url=publicRoleUrl(links[0].attrs.href);need(url,'Vacancy URL changed')
   const id=new URL(url).searchParams.get('vacancyNo');need(id===values[1]&&values[0]===d.text(links[0])&&values[0]&&!ids.has(id),'Vacancy identity duplicate/mismatch')
   const countries=values[3].split('/').map(nativeCountryName)
   need(values[3]&&countries.every(Boolean)&&(!countries.includes('India')||countries.length===1&&values[4]),'Explicit vacancy country/city missing or ambiguous');ids.add(id)
   jobs.push({title:values[0],jobId:id,employmentType:values[2]||null,country:countries.length===1?countries[0]:values[3],city:values[4]||null,location:[values[4],values[3]].filter(Boolean).join(', '),applyUrl:url,sourceUrl:url,link:url})
  }catch(error){held.push({index,reason:error.message})}
 }
 const panels=d.nodes(n=>d.hasClass(n,'pagingPanel')),match=panels.length===1?d.text(panels[0]).match(/^First Previous Page (\d+) of (\d+) Next Last$/):null
 const page=Number(match?.[1]),pages=Number(match?.[2]),controls=panels.flatMap(p=>d.nodes(n=>['a','button','input'].includes(n.tag),p))
 const search=d.nodes(n=>n.tag==='input'&&n.attrs.placeholder==='Search vacancies')
 const complete=page===1&&pages===1&&!controls.length&&search.length===1&&!search[0].attrs.value&&!held.length
 return{jobs,held,observedRows:rows.length,page:Number.isFinite(page)?page:null,pages:Number.isFinite(pages)?pages:null,complete}
}
export const extractCurrentApplicantJobs=html=>readApplicantInventory(html).jobs
export function readApplicantDetail(html,job,url,at=new Date().toISOString()){
 need(publicRoleUrl(url)===job.sourceUrl,'Detail response URL changed')
 const d=readNativeDocument(html),tables=d.nodes(n=>n.tag==='table'&&d.hasClass(n,'detailList'))
 need(tables.length===1,'Detail table absent/ambiguous')
 const fields=new Map()
 for(const row of d.nodes(n=>n.tag==='tr',tables[0])){
  const columns=cells(row);need(columns.length===2&&columns[0].tag==='th'&&columns[1].tag==='td','Detail field layout changed')
  const key=d.text(columns[0]);need(key&&!fields.has(key),'Duplicate detail field');fields.set(key,d.text(columns[1]))
 }
 for(const [key,value]of [['Vacancy Name',job.title],['Vacancy No',job.jobId],['Location Country',job.country],['Location City',job.city],['Employment Type',job.employmentType]])need(fields.get(key)===value,'Detail identity/geography changed: '+key)
 need(d.nodes(n=>n.tag==='h2'&&d.text(n)==='Job Details: '+job.title).length===1,'Detail heading changed')
 const form=d.nodes(n=>n.tag==='form'&&n.attrs.action==='/Recruit/fRecruit__ApplyJob')
 need(form.length===1&&d.nodes(n=>n.tag==='input'&&n.attrs.type==='submit'&&n.attrs.value==='Apply'&&!Object.hasOwn(n.attrs,'disabled'),form[0]).length>0,'Current application control missing')
 for(const key of ['Description','Key Responsibilities','Must-have skills'])need(norm(fields.get(key)).length>=50,'Full native criteria absent: '+key)
 // Preserve every authored non-identity field, including optional criteria.
 const description=[...fields].filter(([key,value])=>!HEADERS.includes(key)&&value).map(([key,value])=>key+'\n'+value).join('\n\n')
 const schemas=d.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json'&&!n.attrs.src)
 need(schemas.length===1,'Native posting schema absent/ambiguous')
 let schema;try{schema=JSON.parse(schemas[0].raw)}catch{throw failure('Native posting schema malformed')}
 const address=schema.jobLocation?.address
 need(schema['@type']==='JobPosting'&&schema.title===job.title&&schema.employmentType===job.employmentType
   &&!Array.isArray(schema.jobLocation)&&nativeCountryName(address?.addressCountry)===job.country&&address?.addressLocality===job.city
   &&norm(schema.description)===fields.get('Description')&&norm(schema.responsibilities)===fields.get('Key Responsibilities'),'Native schema contradicts visible vacancy identity, geography or criteria')
 need(!schema.hiringOrganization?.name||schema.hiringOrganization.name==='Mobileum','Native hiring employer conflicts with current first-party handoff')
 const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value
 need(date(schema.datePosted)&&Date.parse(schema.datePosted)<=Date.parse(at),'Native publication date invalid/future')
 if(schema.validThrough)need(date(schema.validThrough)&&Date.parse(schema.validThrough)+86399999>=Date.parse(at),'Native closing date invalid/expired')
 return{sourceDescription:description,jobDescription:description,sourceDetailComplete:true,sourceDetailStatus:'full',sourceNativeFields:Object.fromEntries(fields),sourceNativeSchema:schema,
  postingDate:schema.datePosted,sourcePostingDate:schema.datePosted,sourceDateEvidence:'current-employer-declared-salesforce-native-jobposting',
  ...(schema.validThrough?{closingDate:schema.validThrough,sourceClosingDate:schema.validThrough}:{}),experienceRequired:schema.experienceRequirements||null}
}
export async function runCurrentApplicant(options={}){
 const at=(typeof options.now==='function'?options.now():options.now)??new Date().toISOString(),signal=options.signal
 signal?.throwIfAborted();need(Number.isFinite(Date.parse(at)),'Invalid observation clock')
 const denied=new Map(),audit={source:SOURCE,originalResponses:[],heldVacancies:[],observedRows:0,complete:false}
 const read=async url=>{
  signal?.throwIfAborted();const origin=new URL(url).origin;if(denied.has(origin))throw denied.get(origin)
  let page
  if(options.fetchText){page={status:200,url,html:await options.fetchText(url,{signal}),headers:{}}}
  else{
   const response=await (options.fetchImpl??globalThis.fetch)(url,{method:'GET',redirect:'manual',credentials:'omit',signal:AbortSignal.any([...(signal?[signal]:[]),AbortSignal.timeout(20000)])})
   const body=await response.text();need(Buffer.byteLength(body)<=4*1024*1024,'Response body exceeds source budget')
   page={status:response.status,url:response.url||url,headers:Object.fromEntries(response.headers.entries()),html:body}
  }
  audit.originalResponses.push({requestedUrl:url,status:page.status,url:page.url,headers:page.headers})
  if([401,403,406,407,429,451].includes(page.status)||page.headers['cf-mitigated']==='challenge'||/captcha|challenge/i.test(page.headers.location??'')||/<title[^>]*>\s*(?:Just a moment|Access Denied|Attention Required)/i.test(page.html)){
   const error=Object.assign(failure('Public origin access denied'),{status:page.status,url,failureKind:'blocked_or_access_denied',originalResponse:page});denied.set(origin,error);throw error
  }
  need(page.status===200&&page.url===url,'Current public response status/URL changed: '+url+' (HTTP '+page.status+')')
  return page.html
 }
 need(hasCurrentCareersSignal(await read(CAREERS)),'Current employer applicant handoff missing')
 const inventory=readApplicantInventory(await read(RECRUIT)),jobs=[]
 audit.observedRows=inventory.observedRows;audit.heldVacancies.push(...inventory.held)
 const india=inventory.jobs.filter(j=>j.country==='India'),cap=options.maxJobs??1000
 need(Number.isSafeInteger(cap)&&cap>=0,'Invalid job cap')
 let deniedDetail=false
 for(const job of india.slice(0,cap)){
  const normalized={...job,company:COMPANY,source:SOURCE,scrapedAt:at,companyCareerPage:CAREERS,jobDescription:null,sourceDetailComplete:false}
  try{Object.assign(normalized,readApplicantDetail(await read(job.sourceUrl),job,job.sourceUrl,at))}
  catch(error){signal?.throwIfAborted();audit.heldVacancies.push({jobId:job.jobId,reason:error.message,failureKind:error.failureKind});if(error.failureKind==='blocked_or_access_denied')deniedDetail=true}
  jobs.push(normalized);if(deniedDetail)break
 }
 let closing=null
 if(!deniedDetail)closing=readApplicantInventory(await read(RECRUIT))
 const complete=inventory.complete&&closing?.complete&&isDeepStrictEqual(inventory,closing)&&jobs.length===india.length&&jobs.every(j=>j.sourceDetailComplete)
 Object.assign(audit,{complete,lifecycleCleanupAllowed:complete,companyGlobalTotal:inventory.observedRows,companyIndiaTotal:india.length,openingClosingMatched:isDeepStrictEqual(inventory,closing),fullDescriptionJobs:jobs.filter(j=>j.sourceDetailComplete).length})
 for(const job of jobs)Object.assign(job,{sourceListingComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:inventory.observedRows,observedVacancyCount:inventory.observedRows,sourceScopeComplete:complete})
 return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):'coverage-gap',surface:RECRUIT,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,reportedTotal:jobs.length===0&&complete?0:inventory.observedRows,indiaFacetCount:india.length,pagesFetched:closing?2:1,verifiedAt:at,reason:complete?'complete-current-employer-declared-applicant-inventory-and-native-criteria':'current-applicant-inventory-or-native-criteria-incomplete'})
}
