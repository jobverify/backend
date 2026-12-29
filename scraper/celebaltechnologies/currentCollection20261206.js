import {createHash} from 'node:crypto'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {nativeDate} from '../../scraper-support/shared/nativeJobPosting.js'
import {hasSourceDescription} from '../../src/utils/jobSourceContent.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {hasPublishedOfficeHandoff,readIndiaOfficeWorksites} from './officeWorksites.js'
import profile from './collectionProfile20261206.json' with {type:'json'}
import currentProfile from './collectionProfile20261219.json' with {type:'json'}

const source='celebaltechnologies',origin=new URL(profile.careers).origin
const listPath='/_next/static/chunks/pages/careers-bad0b5b6681eceac.js'
const detailPath='/_next/static/chunks/pages/careers/%5Bid%5D-5d4e8d0a54482d18.js'
const replacedScripts=new Map([
 ['/_next/static/chunks/pages/_app-c6bddec37adf0d18.js','/_next/static/chunks/pages/_app-475f8e5ec348c874.js'],
 ['/_next/static/chunks/9512-eadf6e1e03f57edd.js','/_next/static/chunks/9512-5a46924e5d77ea2a.js'],
 [new URL(currentProfile.listClient.url).pathname,listPath],
 [new URL(currentProfile.detailClient.url).pathname,detailPath],
])
// The current programs consume the same public list and same-role detail API
// and render the original criterion fields. Pin both clients and both plans.
const nextProfile={
 ...currentProfile,reviewedAt:'2026-12-28T18:34:50.924Z',
 listClient:{url:origin+listPath,sha256:'52c7ac04ab156d5ec90c1f81562b688119364757050c66377d27856c16077342'},
 detailClient:{url:origin+detailPath,sha256:'4098e533212bc1097387a5b3d74d4f13cf3affb6bf8912219df81b17230c1bba'},
 pages:Object.fromEntries(Object.entries(currentProfile.pages).map(([kind,page])=>[kind,{
  ...page,buildId:'JzKL3blmitB7fYsVthNg8',
  scripts:page.scripts.map(script=>replacedScripts.has(script.src)?{...script,src:replacedScripts.get(script.src)}:script),
 }])),
}
const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v)
const hash=value=>createHash('sha256').update(value).digest('hex')
const check=(ok,reason)=>{if(!ok)throw Object.assign(Error('Celebal current collection '+reason),{code:'CELEBAL_CURRENT_COVERAGE_GAP',failureKind:'coverage_gap',abortRetries:true,lifecycleCleanupAllowed:false})}
const dataFor=doc=>{
 const nodes=doc.nodes(n=>n.tag==='script'&&n.attrs.id==='__NEXT_DATA__'&&n.attrs.type==='application/json')
 check(nodes.length===1,'publisher Next data changed')
 try{return JSON.parse(nodes[0].raw)}catch{check(false,'publisher Next data is malformed')}
}
function collectionProfile(html){
 const doc=readNativeDocument(html)
 return [profile,currentProfile,nextProfile].find(review=>doc.nodes(n=>n.tag==='script'&&n.attrs.src?.endsWith(new URL(review.listClient.url).pathname)).length>0)
}
export function usesCollection20261206(html){return Boolean(collectionProfile(html))}
function publisher(html,kind,build,review=profile){
 const doc=readNativeDocument(html),data=dataFor(doc),expected=review.pages[kind]
 check(!doc.nodes(n=>n.tag==='base').length,'publisher base URL changed')
 check(typeof data.buildId==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(data.buildId)&&(!build||build===data.buildId),'publisher deployment changed')
 check(canonical({...data,buildId:'{buildId}'})===canonical(expected.data),'publisher Next data contract changed')
 const scripts=doc.nodes(n=>n.tag==='script')
 const plan=scripts.map(n=>({...n.attrs,...n.attrs.src?{src:n.attrs.src.replace('/'+data.buildId+'/','/{buildId}/')}:{}}))
 check(canonical(plan)===canonical(expected.scripts),'publisher script declaration changed')
 check(scripts.every(n=>n.attrs.src?!n.raw?.trim():n.attrs.id==='__NEXT_DATA__'),'publisher inline client declaration changed')
 check(!doc.nodes(n=>Object.keys(n.attrs).some(k=>/^on/i.test(k))).length,'publisher inline event declaration changed')
 if(kind==='list'){
  const head=activeHead(html)
  check(head.titles.length===1&&head.titles[0]==='Careers - Celebal Technologies'
   &&head.metas.some(m=>m.name==='description'&&m.content==='Empower the future you imagine'),'publisher employer identity changed')
  check(hasPublishedOfficeHandoff(html),'publisher native office handoff changed')
 }
 return data.buildId
}

const fields=new Set(['area','createdAt','dbId','description','desiredSkills','exp','goodToHave','id','jobDetails','location','overview','qualifications','responsibilities','skills','slug','status','title','workMode'])
const labels={department:'Department',employmentType:'Employment type',areaOfInterest:'Area of interest',numberOfOpenings:'Number of openings',closingDate:'Closing date',ctcBand:'Compensation'}
const plainObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
function inventory(text){
 let value;try{value=JSON.parse(text)}catch{check(false,'inventory envelope is not JSON')}
 check(plainObject(value)&&Object.keys(value).length===1&&Array.isArray(value.data)&&value.data.length<=500,'inventory pagination or envelope changed')
 const ids=new Set(),dbIds=new Set()
 for(const row of value.data){
  check(plainObject(row)&&Object.keys(row).every(k=>fields.has(k)),'inventory native field contract changed')
  // The pinned list renderer links row.id. The API also retains optional
  // editorial slugs, including a different slug on an already removed row.
  check(typeof row.id==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.id)
   &&(row.slug==null||typeof row.slug==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug))
   &&Number.isSafeInteger(row.dbId)&&row.dbId>0&&!ids.has(row.id)&&!dbIds.has(row.dbId),'inventory native identity changed or repeated')
  check(['title','location','createdAt'].every(k=>typeof row[k]==='string'&&row[k].trim())&&['live','removed','archive'].includes(row.status),'inventory native status or identity changed')
  check(row.overview==null||typeof row.overview==='string','inventory overview native field type changed')
  check(['area','exp','workMode'].every(k=>row[k]==null||typeof row[k]==='string'),'inventory native field type changed')
  check(row.jobDetails==null||plainObject(row.jobDetails)&&Object.entries(row.jobDetails).every(([k,v])=>Object.hasOwn(labels,k)
   &&(v==null||typeof v==='string'||k==='numberOfOpenings'&&Number.isSafeInteger(v)&&v>=0)),'inventory native job detail fields changed')
  ids.add(row.id);dbIds.add(row.dbId)
 }
 return value.data
}
const snapshot=rows=>canonical([...rows].sort((a,b)=>a.dbId-b.dbId))

const indiaCities={Ahmedabad:'Ahmedabad',Jaipur:'Jaipur',Noida:'Noida',Gurgaon:'Gurugram',Gurugram:'Gurugram',Bengaluru:'Bangalore',Bangalore:'Bangalore',Pune:'Pune',Hyderabad:'Hyderabad',Jalpaiguri:'Jalpaiguri'}
function workplace(row,offices){
 const native=row.location.trim(),addresses=offices.indiaOfficeAddresses
 const evidence={nativeCountry:null,nativeRoleLocation:row.location,includesIndia:true,officePageURL:profile.officeURL,multipleCountries:false}
 if(/^India \(Jaipur\)(?:\s*[–—-]\s*co-location with the core team expected)?$/i.test(native))
  return {...evidence,method:'literal-native-India-workplace',nativeCountry:'India',matchedIndiaCities:['Jaipur']}
 if(/^All CT office\s*\/\s*Onsite\s*\(\s*CT office\s*\)$/i.test(native))
  return {...evidence,method:'all-current-employer-offices-include-India',multipleCountries:true,matchedOfficeAddresses:addresses,matchedIndiaCities:[]}
 let normalized=native
 if(/^Jaipur\s*[–—-]\s*Mansarovar \(HQ\)$/.test(native)){
  if(!addresses.some(a=>/\bJaipur\b/.test(a)&&/\bMansarovar\b/.test(a)))return null
  normalized='Jaipur'
 }else if(native==='Jaipur, Rajasthan (with frequent travel across India)')normalized='Jaipur'
 else normalized=normalized.replace(/\s*\|\s*Work from Office$/i,'')
 const places=normalized.split(/[,|]/).map(s=>s.trim()).filter(Boolean),matched=[],other=[]
 // The mixed role labels name Jaipur alongside other workplaces. Only the
 // Jaipur component establishes India eligibility; no other city is relabeled.
 const mixed=/^Houston\s*\|\s*Calgary\s*\|\s*Jaipur\s*\|\s*Bogotá$/.test(native)
 for(const place of places){
  const city=indiaCities[place]
  if(!city){if(mixed){other.push(place);continue}return null}
  const proof=addresses.filter(address=>new RegExp('\\b'+city+'\\b').test(address))
  if(!proof.length)return null
  matched.push({nativeCity:place,officeCity:city,addresses:proof})
 }
 if(!matched.length)return null
 return {...evidence,method:'native-role-workplace-matched-to-current-India-office',multipleCountries:other.length>0,
  matchedIndiaCities:[...new Set(matched.map(m=>m.officeCity==='Bangalore'?'Bengaluru':m.officeCity))],matchedOfficeAddresses:[...new Set(matched.flatMap(m=>m.addresses))],otherNativeWorkplaces:other}
}

// Passive transcription of the pinned native f/h/y text renderer. This never
// executes downloaded scripts or turns the source strings into active HTML.
function criterion(value){
 return String(value??'').replace(/<br\s*\/?>|<\/(p|li|div)>/gi,'\n')
  .replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi,'**$2**').replace(/<(em|i)>([\s\S]*?)<\/\1>/gi,'__$2__')
  .replace(/<li[^>]*>/gi,'\n• ').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>')
  .replace(/\r\n?/g,'\n').replace(/\s*[•●▪◦]\s*/g,'\n• ').split('\n').map(s=>s.trim()).filter(Boolean)
  .map(s=>s.replace(/\*\*([\s\S]+?)\*\*|__([\s\S]+?)__/g,(_,bold,italic)=>bold??italic)).join('\n')
}
function criteria(row){
 const arrays=['skills','responsibilities','qualifications','desiredSkills','goodToHave']
 if(typeof row.description!=='string'||!arrays.every(k=>Array.isArray(row[k])&&row[k].every(s=>typeof s==='string')))return null
 const description=criterion(row.description)
 if(!hasSourceDescription({jobDescription:description})||description.length<120||!row.responsibilities.some(s=>criterion(s))||!row.qualifications.some(s=>criterion(s)))return null
 const sections=[description]
 for(const[k,label]of[['responsibilities','Responsibilities'],['qualifications','Qualifications'],['skills','Skills'],['desiredSkills','Desired skills'],['goodToHave','Good to have']]){
  const values=row[k].map(criterion).filter(Boolean)
  if(values.length)sections.push(label+':\n'+values.join('\n'))
 }
 const additional=Object.entries(row.jobDetails??{}).filter(([,v])=>v!=null&&String(v).trim()).map(([k,v])=>labels[k]+': '+String(v))
 if(additional.length)sections.push(additional.join('\n'))
 return sections.join('\n\n')
}
function dates(row,now){
 const posted=nativeDate(row.createdAt,{required:true})
 check(posted.exact&&Date.parse(posted.iso)<=Date.parse(now),'native publication is future or not exact')
 let close=null
 if(row.jobDetails?.closingDate!=null&&row.jobDetails.closingDate!==''){
  const match=/^(\d{2})-(\d{2})-(\d{4})$/.exec(row.jobDetails.closingDate)
  check(match,'native closing date format changed')
  close=`${match[3]}-${match[2]}-${match[1]}`;nativeDate(close,{required:true})
  check(close>=posted.iso.slice(0,10)&&close>=now.slice(0,10),'native live role is expired or closes before publication')
 }
 return {postingDate:row.createdAt,closingDate:close}
}

export function createCelebalTransport(options={}){
 const transport=createBoundedPublicCareerTransport({source,...options,allowedURL:(url,method)=>{
  if(method!=='GET')return false
  const target=new URL(url)
  if(target.search||target.hash)return false
  return url===profile.careers||url===profile.officeURL||url===profile.api+'getAllJobs'
   ||url.startsWith(profile.api+'getJob/')&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(url.slice((profile.api+'getJob/').length))
   ||target.origin===origin&&(/^\/careers\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(target.pathname)||/^\/_next\/static\/chunks\/[A-Za-z0-9_%[\]/.-]+\.js$/.test(target.pathname))
 }})
 return {...transport,readText:async url=>url.startsWith(profile.api)?JSON.stringify(await transport.fetchJson(url)):url.endsWith('.js')?transport.fetchScript(url):transport.fetchText(url)}
}

export async function readCollection20261206({html,readText,normalizeRole,now,maxJobs}){
 const profile=collectionProfile(html)
 check(profile,'publisher collection deployment is unreviewed')
 const build=publisher(html,'list',undefined,profile),observedAt=new Date(now()).toISOString()
 check(maxJobs==null||Number.isSafeInteger(maxJobs)&&maxJobs>0,'invalid job cap')
 let pagesFetched=1,bytes=Buffer.byteLength(html)
 const read=async url=>{check(++pagesFetched<=140,'public read budget exceeded');const value=await readText(url)
  check(typeof value==='string'&&(bytes+=Buffer.byteLength(value))<=24*1024*1024,'public response bytes exceeded');return value}
 const program=async client=>{check(hash(await read(client.url))===client.sha256,'client program changed')}
 await program(profile.listClient)
 const opening=inventory(await read(profile.api+'getAllJobs')),live=opening.filter(r=>r.status==='live')
 const offices=readIndiaOfficeWorksites(await read(profile.officeURL))
 const jobs=[],unknownCountry=[],criteriaHolds=[],lifecycleHolds=[],observations=new Map(opening.map(r=>[r.id,{nativeSourceRecord:r,nativeDetailRecord:null}]))
 const qualified=live.map(row=>({row,countryEvidence:workplace(row,offices)}))
 const selected=Number.isSafeInteger(maxJobs)?qualified.slice(0,maxJobs):qualified
 let detailProgramRead=false
 for(const {row,countryEvidence}of selected){
  publisher(await read(profile.careers+'/'+row.id),'detail',build,profile)
  if(!detailProgramRead){await program(profile.detailClient);detailProgramRead=true}
  const detailText=await read(profile.api+'getJob/'+encodeURIComponent(row.id))
  let response;try{response=JSON.parse(detailText)}catch{check(false,'native detail response invalid JSON')}
  check(plainObject(response)&&Object.keys(response).length===1&&canonical(response.data)===canonical(row),'native detail identity, country or criteria mismatch')
  observations.get(row.id).nativeDetailRecord=response.data
  if(!countryEvidence){unknownCountry.push({jobId:row.id,location:row.location});continue}
  const description=criteria(row)
  if(!description){criteriaHolds.push(row.id);continue}
  let date
  try{date=dates(row,observedAt)}catch(error){lifecycleHolds.push({jobId:row.id,reason:error.message});continue}
  const job=normalizeRole(row,{now:()=>observedAt,countryEvidence})
  jobs.push({...job,requisitionId:null,sourceNativePostingId:row.id,sourceNativeRecord:row,
   location:row.location,sourceNativeLocation:row.location,city:countryEvidence.matchedIndiaCities[0]??null,country:'India',
   jobDescription:description,requiredSkills:row.skills.map(criterion).filter(Boolean),
   minimumQualification:row.qualifications.map(criterion).filter(Boolean).join('\n')||null,preferredQualification:row.desiredSkills.map(criterion).filter(Boolean).join('\n')||null,
   department:row.jobDetails?.department?.trim()||row.area||null,employmentType:row.jobDetails?.employmentType?.trim()||job.employmentType,
   sourceCountryEvidence:countryEvidence,...date,sourceDetailComplete:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
   sourceApplicationEvidence:{method:'reviewed-native-role-application-dialog',url:profile.careers+'/'+row.id,submitted:false}})
 }
 publisher(await read(profile.careers),'list',build,profile);await program(profile.listClient)
 if(detailProgramRead){publisher(await read(profile.careers+'/'+selected[0].row.id),'detail',build,profile);await program(profile.detailClient)}
 const closingOffices=readIndiaOfficeWorksites(await read(profile.officeURL))
 check(closingOffices.model===offices.model,'closing native office country evidence changed')
 // This last complete API read happens after every detail, client and office
 // check; earlier rows cannot authorize cleanup if the inventory has changed.
 const closing=inventory(await read(profile.api+'getAllJobs'))
 check(snapshot(opening)===snapshot(closing),'closing whole native inventory or criteria changed')
 const requestedSample=selected.length<live.length,complete=!requestedSample&&!unknownCountry.length&&!criteriaHolds.length&&!lifecycleHolds.length
 for(const job of jobs)Object.assign(job,{sourceListingComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete})
 // The shared observation attachment describes incomplete acquisitions only.
 // Complete collections carry the source-owned audit without those reserved
 // observation fields; raw and live counts remain separately named below.
 const audit={source,...complete?{}:{recordKind:'vacancy-rows',observedRecordCount:opening.length,observedVacancyCount:opening.length},rawNativeRecords:opening.length,candidateRoles:live.length,
  sourceScopeComplete:complete,scope:'configured-employer-declared-public-API-inventory',companyGlobalTotal:null,companyIndiaTotal:null,
  configuredPublicLiveTotal:live.length,returnedIndia:jobs.length,lifecycleCleanupAllowed:complete,openingClosingStable:true,finalInventoryReadAfterDetails:true,
  publisherBuild:build,nativeListClient:profile.listClient,nativeDetailClient:detailProgramRead?profile.detailClient:null,
  unknownCountry,criteriaHolds,lifecycleHolds,requestedSample,observations:[...observations.values()],closingRecords:closing,
  officeCountryEvidence:offices,applicationSubmissions:0}
 if(!complete)attachSourceObservationEvidence(jobs,audit)
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 if(jobs.length)jobs[0].nativeCollectionEvidence=audit
 return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):'coverage-gap',surface:profile.careers,firstParty:true,
  listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched,reportedTotal:live.length,indiaFacetCount:complete?jobs.length:null,verifiedAt:observedAt,
  reason:complete?'current-declared-public-API;all-live-details;native-India-workplace-evidence;final-complete-inventory-reconciled':'current-public-API-retained-with-workplace-criteria-lifecycle-or-sampling-holds'})
}
