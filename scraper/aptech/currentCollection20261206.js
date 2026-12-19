import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import profile from './currentProfile20261206.json' with {type:'json'}
import deployment from './currentDeployment20261218.json' with {type:'json'}
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {CANONICAL_CITIES} from '../../scraper-support/utils/cities.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

export const APTECH_HOME='https://www.aptech-worldwide.com/'
const DECLARED=APTECH_HOME+'careers-with-aptech',CAREERS=DECLARED+'/',API='https://api.aptech-worldwide.com/careers/getlist'
const sha=v=>createHash('sha256').update(v).digest('hex')
const norm=v=>typeof v==='string'?v.replace(/\s+/g,' ').trim():''
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('Aptech current collection: '+message),{failureKind:'coverage_gap',abortRetries:true})}
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const one=(values,message)=>{need(values.length===1,message);return values[0]}
const header=(packet,key)=>packet.headers instanceof Headers?packet.headers.get(key):packet.headers?.[key]
const httpError=status=>Object.assign(Error('Aptech public HTTP '+status+'; acquisition stopped'),{status,publicReadFailure:true,abortRetries:true})

export function waitAptech(promise,signal){
 return new Promise((resolve,reject)=>{
  let settled=false
  const finish=(fn,value)=>{if(settled)return;settled=true;signal.removeEventListener('abort',abort);fn(value)}
  const abort=()=>finish(reject,signal.reason)
  signal.addEventListener('abort',abort,{once:true})
  Promise.resolve(promise).then(value=>finish(resolve,value),error=>finish(reject,error))
  if(signal.aborted)abort()
 })
}

export async function fetchAptechPage(url,{signal}={}){
 const requestSignal=AbortSignal.any([AbortSignal.timeout(25000),...(signal?[signal]:[])])
 const response=await fetch(url,{method:'GET',credentials:'omit',redirect:'manual',signal:requestSignal,headers:{Accept:'text/html,application/json,application/javascript,text/css;q=0.9'}})
 if([401,403,429,451].includes(response.status)){
  // Disposal is best-effort; a rejected or stalled body must not replace or
  // delay the already-known status. Never acquire its reader.
  try{Promise.resolve(response.body?.cancel()).catch(()=>{})}catch{}
  throw httpError(response.status)
 }
 const reader=response.body?.getReader(),chunks=[];let bytes=0
 try{if(reader)for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;need(bytes<=12000000,'public response exceeds byte bound');chunks.push(Buffer.from(part.value))}}
 finally{if(reader){try{await reader.cancel()}catch{}reader.releaseLock()}}
 return{status:response.status,url:response.url,html:Buffer.concat(chunks,bytes).toString('utf8'),headers:Object.fromEntries(response.headers)}
}

function publicationCarriers(html){
 const doc=readNativeDocument(html),carriers=[]
 const inspect=(node,foreign=false)=>{
  const foreignContext=foreign||['svg','math'].includes(node.tag)
  if(node.tag==='template'&&!foreignContext)return
  if(['base','link','script','style'].includes(node.tag))carriers.push({tag:node.tag,foreign:foreignContext,
   attrs:Object.fromEntries(Object.entries(node.attrs).sort(([a],[b])=>a.localeCompare(b))),
   ...(['script','style'].includes(node.tag)?{rawSHA256:sha(node.raw??''),rawBytes:Buffer.byteLength(node.raw??'')}:{})})
  for(const child of node.children)if(typeof child!=='string')inspect(child,foreignContext)
 }
 inspect(doc.nodes(node=>node.tag==='root')[0])
 return sha(JSON.stringify(carriers))
}

function qualifyPage(html,url,publication){
 need(publicationCarriers(html)===deployment.publicationCarriers[publication.client.url]?.[url],'publisher executable and style declarations changed')
 const doc=readNativeDocument(html),head=activeHead(html)
 need(head.titles.length===1&&/\bAptech\b/.test(head.titles[0]),'active publisher title changed')
 need(one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'canonical publisher declaration missing').attrs.href===url,'canonical publisher identity changed')
 const main=one(doc.nodes(n=>n.tag==='script'&&n.attrs.src?.startsWith('/static/js/main.')),'declared public client missing')
 need(new URL(main.attrs.src,url).href===publication.client.url&&main.attrs.defer!==undefined,'declared public client changed')
 for(const node of doc.nodes(n=>n.tag==='script')){
  if(node===main||node.attrs.type==='application/ld+json')continue
  if(node.attrs.src){const address=new URL(node.attrs.src,url);need(address.origin==='https://www.googletagmanager.com'&&['/gtm.js','/gtag/js'].includes(address.pathname),'unreviewed publisher script declaration')}
  else need(profile.inlineScriptSha256.includes(sha(node.raw??'')),'unreviewed inline publisher program')
 }
 const styles=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='stylesheet').map(n=>new URL(n.attrs.href,url).href)
 need(isDeepStrictEqual(styles,profile.styles.map(s=>s.url))&&!doc.nodes(n=>n.tag==='style').length,'publisher stylesheet declarations changed')
 need(doc.nodes(n=>n.tag==='div'&&n.attrs.id==='root').length===1,'rendered application root missing')
 return doc
}
export const isCurrentAptechHome=html=>{
 const doc=readNativeDocument(html)
 return activeHead(html).titles.some(title=>/\bAptech\b/.test(title))
  &&doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===APTECH_HOME).length===1
  &&doc.nodes(n=>n.tag==='div'&&n.attrs.id==='root'&&doc.text(n).length>0).length===1
}
function qualifyHome(html,publication){
 const doc=qualifyPage(html,APTECH_HOME,publication)
 // The visible reader conservatively scans style text. Remove only actual
 // inert HTML templates from its projection, so their literal CSS cannot
 // hide a real handoff. Original documents and carrier checks are retained.
 const raw=readNativeDocument(html,{sourceRanges:true}),templates=[]
 const inspect=(node,foreign=false)=>{
  const foreignContext=foreign||['svg','math'].includes(node.tag)
  if(node.tag==='template'&&!foreignContext){templates.push([node.sourceStart,node.sourceEnd??html.length]);return}
  for(const child of node.children)if(typeof child!=='string')inspect(child,foreignContext)
 }
 inspect(raw.nodes(node=>node.tag==='root')[0])
 let projected=html
 for(const[start,end]of templates.reverse())projected=projected.slice(0,start)+' '.repeat(end-start)+projected.slice(end)
 const visible=readVisibleNativeDocument(projected,{strict:true})
 need(visible.nodes(n=>n.tag==='a'&&new URL(n.attrs.href??'',APTECH_HOME).href===DECLARED&&visible.text(n)==='Careers with Aptech').length>0,'employer careers handoff changed')
 const schemas=doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json').map(n=>JSON.parse(n.raw))
 need(schemas.some(s=>s['@type']==='EducationalOrganization'&&s.name==='Aptech Worldwide'&&s.url===APTECH_HOME),'native employer identity changed')
}

const criteriaFields=[['brief_job_description','Brief Job Description'],['desired_candidate_profile','Desired Candidate Profile'],['required_skill_set','Required Skill Set'],['soft_skills','Soft Skills']]
const recordKeys=new Set(['_id','careerId','brand_id','title','location',...criteriaFields.map(([field])=>field),'apply_to','publish_date','order','status','created_by','created_at','updated_by','updated_at','__v'])
const cityAliases=new Map(Object.entries(CANONICAL_CITIES).filter(([,city])=>city&&city!=='None'&&city!=='Remote').map(([alias,city])=>[alias.toLowerCase(),city]))
const countries=new Map(),display=new Intl.DisplayNames(['en'],{type:'region'})
for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){const code=String.fromCharCode(a,b),name=display.of(code);if(name&&name!==code&&!['ZZ','UN','EU','QO','XA','XB'].includes(code)){countries.set(name.toLowerCase(),name);countries.set(code.toLowerCase(),name)}}

function locations(value){
 const parts=norm(value).split(',').map(norm);need(parts.length>0&&parts.every(Boolean),'native workplace unavailable')
 const cities=parts.map(p=>cityAliases.get(p.toLowerCase())??null)
 if(cities.every(Boolean))return{country:'India',city:cities.length===1?cities[0]:null,locations:parts,
  evidence:{method:'existing-public-location-scope-exact-native-city-list',nativeLocations:parts,normalizedCities:cities,countryInferredFromCity:true}}
 const explicitCountry=countries.get(parts.at(-1).toLowerCase())
 if(explicitCountry&&parts.length>1){
  need(explicitCountry==='India'||!cities.some(Boolean),'native city and explicit country conflict')
  return{country:explicitCountry,city:null,locations:[norm(value)],evidence:{method:'explicit-native-location-country',nativeLocation:value,countryInferredFromCity:false}}
 }
 need(false,'native workplace country unresolved')
}
function criteria(row){
 const sections=[]
 for(const[field,label]of criteriaFields){
  const html=row[field]??'';need(typeof html==='string'&&html.length<=100000,'native criteria field unavailable or oversized')
  if(!html.trim())continue
  // The current renderer sanitizes these complete fields. Only the reviewed
  // plain formatting vocabulary is eligible for an equivalent text/HTML view.
  need(!/<!--/.test(html)&&[...html.matchAll(/<[^>]*>/g)].every(([tag])=>/^<\/?(?:ul|ol|li|p|strong|em|b|i|br)\s*\/?>$/i.test(tag)),'unreviewed native criteria markup')
  const doc=readNativeDocument(html);need(doc.text(doc.nodes(n=>n.tag==='root')[0]).length>0,'native criteria are empty')
  sections.push('<h2>'+label+'</h2>\n'+html)
 }
 need(sections.length>0&&norm(row.brief_job_description),'full native description missing')
 return sections.join('\n\n')
}
function parseRole(row,stamp){
 need(plain(row)&&Object.keys(row).every(k=>recordKeys.has(k)),'native role schema changed')
 need(row.brand_id===1&&row.status===1,'native employer or publication state unqualified')
 need(typeof row.title==='string'&&norm(row.title)&&row.title===norm(row.title)&&!/[<>]/.test(row.title),'native role title unavailable')
 need(/^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/.test(row.publish_date??'')&&new Date(row.publish_date).toISOString()===row.publish_date&&Date.parse(row.publish_date)<=Date.parse(stamp),'native publication date unqualified')
 need(row.apply_to==='careers@aptech.co.in','native application mailbox changed')
 const geography=locations(row.location),description=criteria(row),applyUrl='mailto:'+row.apply_to+'?subject='+encodeURIComponent('Ref: Application for '+row.title)
 return{source:'aptech',company:'Aptech',companyDomain:'aptech-worldwide.com',companyCareerPage:CAREERS,atsPlatform:'first-party-careers-api',jobId:String(row.careerId),requisitionId:String(row.careerId),title:row.title,
  location:row.location,locations:geography.locations,city:geography.city,country:geography.country,sourceCountryEvidence:geography.evidence,
  sourceUrl:CAREERS,detailUrl:CAREERS,applyUrl,link:applyUrl,postingDate:row.publish_date.slice(0,10),sourcePostingDate:row.publish_date,closingDate:null,
  jobDescription:description,sourceDescription:description,sourceDetailComplete:true,sourceNativeRole:structuredClone(row),scrapedAt:stamp}
}
function inventory(payload){
 need(plain(payload)&&Object.keys(payload).every(k=>['Careers','page_name'].includes(k))&&payload.page_name==='Career Notification'&&Array.isArray(payload.Careers)&&payload.Careers.length<=500,'native API inventory envelope changed')
 need(payload.Careers.every(r=>plain(r)&&Number.isSafeInteger(r.careerId)&&r.careerId>0)&&new Set(payload.Careers.map(r=>r.careerId)).size===payload.Careers.length,'duplicate or unqualified native role identifiers')
 return payload
}

export async function collectCurrentAptech({homepage,signal,now,options={}}){
 const responses=[],readPage=options.fetchPage??fetchAptechPage,stamp=now();need(Number.isFinite(Date.parse(stamp)),'invalid collection clock')
 const homeDocument=readNativeDocument(homepage.html)
 const declaredClient=one(homeDocument.nodes(node=>node.tag==='script'&&node.attrs.src?.startsWith('/static/js/main.')),'declared public client missing')
 const publication=new URL(declaredClient.attrs.src,APTECH_HOME).href===deployment.client.url?{...profile,client:deployment.client}:profile
 const add=(url,packet)=>{
  const body=packet.html??JSON.stringify(packet.json)
  need(typeof body==='string'&&Buffer.byteLength(body)<=12000000,'public body unavailable or oversized')
  responses.push({url,status:packet.status,finalUrl:packet.url,bytes:Buffer.byteLength(body),sha256:sha(body)})
  need(responses.length<=32&&responses.reduce((n,p)=>n+p.bytes,0)<=24000000,'public collection bound exceeded')
 }
 add(APTECH_HOME,homepage)
 const read=async(url,json=false)=>{
  signal.throwIfAborted()
  if(!options.fetchPage&&!options.fetchJson)await delay(800,undefined,{signal})
  const reader=json&&options.fetchJson?options.fetchJson:readPage
  const packet=await waitAptech(Promise.resolve().then(()=>reader(url,{signal})),signal)
  signal.throwIfAborted();add(url,packet)
  if(packet.status!==200&&!(url===DECLARED&&packet.status===301&&header(packet,'location')===CAREERS))throw httpError(packet.status)
  need(packet.url===url,'public final URL identity changed');return packet
 }
 const careers=async()=>{
  let page=await read(DECLARED)
  if(page.status===301)page=await read(CAREERS)
  need(page.status===200,'current careers page unavailable')
  const doc=qualifyPage(page.html,CAREERS,publication)
  need(doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='Careers with Aptech').length===1,'active careers heading changed')
 }
 const assets=async()=>{
  for(const item of [publication.client,...publication.styles]){const page=await read(item.url);need(sha(page.html)===item.sha256&&Buffer.byteLength(page.html)===item.bytes,'reviewed publisher asset changed: '+item.url)}
 }
 const api=async()=>{const page=await read(API,true);return inventory(page.json??JSON.parse(page.html))}
 qualifyHome(homepage.html,publication);await careers();await assets();const opening=await api()
 qualifyHome((await read(APTECH_HOME)).html,publication);await careers();await assets();const closing=await api()
 // Every API row contains its complete own criteria; this final response
 // checks membership and those fields after the closing native detail read.
 const finalInventory=await api(),closingInventoryMatches=isDeepStrictEqual(opening,closing)&&isDeepStrictEqual(opening,finalInventory)
 const closingById=new Map(closing.Careers.map(r=>[r.careerId,r])),finalById=new Map(finalInventory.Careers.map(r=>[r.careerId,r]))
 const failures=[],exclusions=[],observedDetails=[],qualified=[]
 for(const row of opening.Careers){
  try{
   need(isDeepStrictEqual(row,closingById.get(row.careerId))&&isDeepStrictEqual(row,finalById.get(row.careerId)),'native closing role criteria or membership changed')
   const job=parseRole(row,stamp);observedDetails.push(job)
   if(job.country==='India')qualified.push(job);else exclusions.push({stage:'native-country',id:job.jobId,country:job.country})
  }catch(error){failures.push({stage:'native-detail',id:String(row.careerId),failureKind:'native-role-unqualified',reason:error.message,nativeRole:structuredClone(row)})}
 }
 if(!closingInventoryMatches)failures.push({stage:'native-inventory',failureKind:'closing-inventory-changed'})
 const limited=Number.isSafeInteger(options.maxJobs)&&options.maxJobs>0&&options.maxJobs<qualified.length
 const complete=closingInventoryMatches&&!failures.length&&!limited,jobs=limited?qualified.slice(0,options.maxJobs):qualified
 const evidence={status:complete?'complete-inventory':'coverage-gap',surface:CAREERS,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,
  pagesFetched:responses.length,reportedTotal:complete?opening.Careers.length:null,indiaFacetCount:complete?qualified.length:null,verifiedAt:stamp,
  reason:'Current employer-declared careers client and styles verified; the complete native Careers array, own role criteria, original dates and final inventory reconciled. Exact project-supported city names or explicit native countries determine scope; other records remain held.'}
 const audit={source:'aptech',publication:'current-first-party-careers-api',sourceScopeComplete:complete,sourceDeclaredBoardScopeComplete:complete,sourceCompanyWideScopeComplete:false,sourceLifecycleCleanupVerified:complete,lifecycleCleanupAllowed:complete,
  candidateDetails:opening.Careers.length,extractedDetailJobs:jobs.length,observedDetails:structuredClone(observedDetails),exclusions,failures,limited,opening,closing,finalInventory,closingInventoryMatches,listingPaginationComplete:closingInventoryMatches,finalInventoryReadAfterDetails:true,responses,inventoryEvidence:evidence,productionWrites:false}
 for(const job of jobs)Object.assign(job,{sourceListingComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete})
 if(jobs.length)jobs[0].nativeCollectionEvidence=audit
 attachInventoryEvidence(jobs,evidence)
 if(!complete)attachSourceObservationEvidence(jobs,{source:'aptech',recordKind:'vacancy-rows',observedRecordCount:opening.Careers.length,observedVacancyCount:opening.Careers.length,sourceScopeComplete:false})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 if(options.onAudit)await waitAptech(Promise.resolve().then(()=>options.onAudit(audit)),signal)
 signal.throwIfAborted();return jobs
}
