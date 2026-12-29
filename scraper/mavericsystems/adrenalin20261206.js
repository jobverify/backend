import {readFileSync} from 'node:fs'
import {createHash,createCipheriv,pbkdf2Sync} from 'node:crypto'
import {isDeepStrictEqual as equal} from 'node:util'
import {readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {clientScriptDeclarations} from '../../scraper-support/utils/reviewedClientProgram.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

export const CAREERS='https://maveric-systems.com/careers/'
export const PORTAL='https://iris.myadrenalin.com/CANDMICROSITE/'
export const BOARD=PORTAL+'#/?CompanyID=MAVERICCLD&GroupId=defaultOU'
export const CONFIG=PORTAL+'assets/config/config.json'
export const API='https://peoplesync1.myadrenalin.com/CANDMICROSITE/'
export const VACANCIES=API+'CPVacancyDetails/GetVacancyInformationWithoutToken'
export const POSITIONS=API+'CPCandidateportalconfiguration/GetCandidatePortalConfigWithoutToken'
const modules=['CAND_RECR_00_20','CAND_CRAC_00_16','CAND_RECR_00_20','CGEN','CANP','GENR','CORE']
export const LABELS=API+'CMLandingpage/GetMLMLable/?CompanyId=MAVERICCLD&Language=ENG&ModuleCodes='+encodeURIComponent(JSON.stringify(modules))
const profile=JSON.parse(readFileSync(new URL('./adrenalinProfile20261206.json',import.meta.url),'utf8'))
const currentMain={url:PORTAL+'main-EVITJBM7.js',sha256:'abb4fdd978e0f87166a4ae095f426cdbf77a12277fca68d52df2d29041da17bf'}
const programmeProfiles=[profile.programmes,[...profile.programmes.slice(0,-1),currentMain]]
const sha=value=>createHash('sha256').update(value).digest('hex')
const check=(condition,reason)=>{if(!condition)throw Object.assign(Error('Maveric Adrenalin: '+reason),{mavericQualificationHold:true})}
const text=value=>typeof value==='string'?value.trim():''
const id=value=>typeof value==='string'&&/^[a-f\d]{16}$/i.test(value)
const fields=new Set(['IMG','FUNCTION_ID','FUNCTION_NAME','CITY','CITYID','LOCATION_ID','CAND_VACY_lblLoc~D','CAND_VACY_lblExp~D','CAND_VACY_lblPos~D','CAND_VACY_lblKew~D','EXPERIENCE','POSTED_ON','FUNCTIONAL_AREA','FUNCTION_DESC','NUMBER_OF_POST','FUNCTION_RESPONSIBILITY','JOB_REQUEST_CODE','Status','AppliedStatus','SavedOrNotSaved','VAC_EMP_CATG_CODE','LOCATION_NAME','POSITION_ID','PSM_PREAPPLY_TEMPLATE','APPLY_END_DATE'])

// The encoder is shipped in the public portal. It wraps tenant/OU/job IDs;
// it does not authenticate a candidate and no private token is acquired.
export const encodePublicId=value=>{
 const cipher=createCipheriv('aes-128-cbc',pbkdf2Sync('a2e8561c71ee4011','3282f38ed1c84d4c',100,16,'sha1'),Buffer.from('2b8bc20d2604437d'))
 return Buffer.concat([cipher.update(value,'utf8'),cipher.final()]).toString('base64')
}
const tenantBody={CompanyID:encodePublicId('MAVERICCLD'),OU_ID:encodePublicId('defaultOU')}
export const vacancyBody=(jobId='')=>JSON.stringify({CompanyID:tenantBody.CompanyID,Flag:'OP',OU_ID:tenantBody.OU_ID,JOBID:jobId?encodePublicId(jobId):''})
export const jobURL=jobId=>{check(id(jobId),'invalid job link identity');return BOARD+'&JobID='+encodeURIComponent(encodePublicId(jobId))}

const envelope=value=>{
 check(value&&value.IsValid===true&&!value.ErrorMessage&&Array.isArray(value.Data),'invalid public response envelope')
 check(!value.Warning?.length&&!value.ValidationMessages?.length,'public response contains warning/validation messages')
 check(Object.keys(value).every(k=>['IsValid','ErrorMessage','ValidationMessages','Warning','InfoMessage','Data','FormAccess','UIModelList'].includes(k)),'unreviewed envelope/continuation fields')
 return value.Data
}
const inventory=value=>{
 const data=envelope(value)
 check(data.length===1&&data[0]&&equal(Object.keys(data[0]).sort(),['AppliedStatus','JOBID','VacancyInformation']),'changed inventory or pagination schema')
 const rows=data[0].VacancyInformation
 check(Array.isArray(rows)&&rows.length<=5000,'invalid or oversized vacancy inventory')
 check(rows.every(r=>r&&id(r.JOB_REQUEST_CODE))&&new Set(rows.map(r=>r.JOB_REQUEST_CODE)).size===rows.length,'missing/duplicate vacancy identity')
 return{rows,selectedId:data[0].JOBID}
}
const dictionary=value=>{
 const data=envelope(value)
 check(data.length===1&&data[0]&&typeof data[0]==='object'&&!Array.isArray(data[0]),'invalid public labels')
 return data[0]
}
const configModel=value=>{
 const data=envelope(value),first=data[0]
 check(first&&Array.isArray(first.PositionList)&&Array.isArray(first.LocationList)&&Array.isArray(first.SettingList),'invalid position/location catalog')
 check(first.PositionList.length<=20000&&first.LocationList.length<=2000,'oversized position/location catalog')
 return first
}
const label=(value,labels)=>{
 check(typeof value==='string'&&text(value),'missing native display value')
 const translated=Object.hasOwn(labels,value)?labels[value]:value
 check(typeof translated==='string'&&text(translated),'invalid native display translation')
 const [content,status]=translated.split('~')
 check(status!=='H'&&text(content),'hidden native display value')
 return text(content)
}
const date=value=>{
 check(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(value),'unqualified native calendar date')
 const day=value.slice(0,10),parsed=new Date(day+'T00:00:00Z')
 check(Number.isFinite(+parsed)&&parsed.toISOString().slice(0,10)===day,'invalid native calendar date')
 return day
}
const qualify=(rows,catalog,labels)=>{
 const records=[],failures=[]
 for(const row of rows){
  try{
   check(Object.keys(row).every(k=>fields.has(k)),'unreviewed vacancy fields')
   check(row.Status==='0'&&id(row.FUNCTION_ID)&&id(row.POSITION_ID)&&id(row.LOCATION_ID)&&id(row.CITYID),'invalid open-vacancy identity/status')
   const positions=catalog.PositionList.filter(p=>p.PositionId===row.POSITION_ID)
   const locations=catalog.LocationList.filter(p=>p.LocationId===row.LOCATION_ID)
   check(positions.length===1&&positions[0].Status==='A','missing/ambiguous current native position')
   check(locations.length===1&&locations[0].Status==='A','missing/ambiguous current native location')
   check(row.CITY===row.LOCATION_NAME&&locations[0].LocationTitle===row.CITY,'conflicting native workplace fields')
   const city=label(row.CITY,labels),geography=profile.geography[city]
   check(geography&&city===row.CITY,'unknown or translated native workplace')
   const heading=label(row.FUNCTION_NAME,labels),title=label(positions[0].PositionShortTitle,labels)
   const description=extractActiveDescription(row.FUNCTION_DESC),responsibilities=extractActiveDescription(row.FUNCTION_RESPONSIBILITY)
   check(description&&responsibilities&&text(row.EXPERIENCE),'missing full native role criteria')
   records.push({native:row,position:positions[0],location:locations[0],heading,title,city,geography,description,responsibilities,
    postingDate:date(row.POSTED_ON),closingDate:date(row.APPLY_END_DATE)})
  }catch(error){if(!error.mavericQualificationHold)throw error;failures.push({jobId:row.JOB_REQUEST_CODE,reason:error.message,native:row})}
 }
 return{records,failures}
}
const stable=rows=>[...rows].sort((a,b)=>a.JOB_REQUEST_CODE.localeCompare(b.JOB_REQUEST_CODE))
const stableModels=rows=>[...rows].sort((a,b)=>a.native.JOB_REQUEST_CODE.localeCompare(b.native.JOB_REQUEST_CODE))

export const reviewedPublicProgrammes=html=>{
 const scripts=clientScriptDeclarations(html).filter(script=>script.attrs.src)
  .map(script=>({attrs:script.attrs,url:new URL(script.attrs.src,PORTAL).href}))
 const mains=scripts.filter(script=>script.url.startsWith(PORTAL)&&/^main-[\w-]+\.js$/i.test(script.url.slice(PORTAL.length)))
 if(mains.length!==1||mains[0].url===currentMain.url&&mains[0].attrs.type!=='module')return null
 return programmeProfiles.find(programmes=>programmes.every(programme=>scripts.filter(script=>script.url===programme.url).length===1))??null
}

export async function runCurrentMaveric(options={}){
 options.signal?.throwIfAborted()
 if(options.maxJobs!==undefined)check(Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0,'invalid caller job limit')
 const permittedGet=new Set([CAREERS,PORTAL,CONFIG,LABELS,...programmeProfiles.flatMap(programmes=>programmes.map(programme=>programme.url))])
 const allowedURL=(url,method,body)=>method==='GET'?permittedGet.has(url):method==='POST'&&(
  url===POSITIONS&&body===JSON.stringify(tenantBody)||url===VACANCIES&&typeof body==='string'&&(()=>{
   try{const p=JSON.parse(body);return equal(Object.keys(p).sort(),['CompanyID','Flag','JOBID','OU_ID'])&&p.CompanyID===tenantBody.CompanyID&&p.OU_ID===tenantBody.OU_ID&&p.Flag==='OP'&&typeof p.JOBID==='string'&&p.JOBID.length<=64}catch{return false}
  })())
 const io=createBoundedPublicCareerTransport({...options,source:'mavericsystems',allowedURL})
 const receipts=[]
 const read=async(url,kind='json',body)=>{
  check(receipts.length<24,'public request budget exhausted')
  const request=body===undefined?{}:{method:'POST',body,headers:{'Content-Type':'application/json',Accept:'application/json'}}
  const value=await (kind==='html'?io.fetchText:kind==='js'?io.fetchScript:io.fetchJson)(url,request)
  const serialized=typeof value==='string'?value:JSON.stringify(value)
  receipts.push({url,method:body===undefined?'GET':'POST',bytes:Buffer.byteLength(serialized),sha256:sha(serialized)})
  check(receipts.reduce((sum,r)=>sum+r.bytes,0)<=40*1024*1024,'aggregate response byte budget exhausted')
  return value
 }
 const delegation=async expectedProgrammes=>{
  const html=await read(CAREERS,'html'),doc=readNativeDocument(html)
  check(doc.nodes(n=>n.tag==='a'&&n.attrs.href===BOARD&&/find your next job/i.test(doc.text(n))).length>0,'current employer recruitment delegation changed')
  const root=await read(PORTAL,'html'),native=readNativeDocument(root)
  const bases=native.nodes(n=>n.tag==='base')
  check(bases.length>0&&bases.every(n=>n.attrs.href==='/CANDMICROSITE/'),'native document base changed')
  const programmes=reviewedPublicProgrammes(root)
  check(programmes,'public program declaration changed')
  check(!expectedProgrammes||programmes===expectedProgrammes,'public program declaration changed during acquisition')
  for(const programme of programmes){
   // The reviewed capture used Response.text(), which strips the initial UTF-8
   // BOM. Preserve raw receipts, but compare the same decoded program text.
   check(sha((await read(programme.url,'js')).replace(/^\uFEFF/,''))===programme.sha256,'public inventory/encoder program changed')
  }
  const apiConfig=await read(CONFIG)
  check(apiConfig.CANDIDATE_URL===API,'public API delegation changed')
  return programmes
 }
 const snapshot=async()=>{
  const labels=dictionary(await read(LABELS)),catalog=configModel(await read(POSITIONS,'json',JSON.stringify(tenantBody)))
  const feed=inventory(await read(VACANCIES,'json',vacancyBody()))
  check(!feed.selectedId,'unfiltered inventory unexpectedly selected a vacancy')
  return{...feed,...qualify(feed.rows,catalog,labels)}
 }
 try{
  const programmes=await delegation(),opening=await snapshot()
  const first=opening.records.find(r=>r.geography.country==='India')??opening.records[0]
  let jobLinkConfirmed=opening.rows.length===0
  if(first){
   const selected=inventory(await read(VACANCIES,'json',vacancyBody(first.native.JOB_REQUEST_CODE)))
   check(selected.selectedId===first.native.JOB_REQUEST_CODE&&equal(stable(selected.rows),stable(opening.rows)),'public job link does not select the same native vacancy')
   jobLinkConfirmed=true
  }
  // Close the delegation and full criteria/catalog snapshots, then fetch the
  // final unfiltered inventory. No earlier listing can conceal changed details.
  await delegation(programmes);const closing=await snapshot()
  const finalNativeInventoryMatch=equal(stable(opening.rows),stable(closing.rows))&&equal(stableModels(opening.records),stableModels(closing.records))
  const failures=[...opening.failures,...closing.failures]
  const reasons=[...new Set(failures.map(f=>f.reason))]
  if(!finalNativeInventoryMatch)reasons.push('native inventory or own criteria changed during acquisition')
  if(!jobLinkConfirmed)reasons.push('native job-link identity unqualified')
  const india=opening.records.filter(r=>r.geography.country==='India')
  const collectionCompleteBeforeLimit=reasons.length===0
  if(options.maxJobs!==undefined&&options.maxJobs<india.length)reasons.push('caller-job-limit')
  const complete=reasons.length===0,now=new Date().toISOString()
  const jobs=india.slice(0,options.maxJobs??india.length).map(r=>{
   const native=r.native,description=`${r.description}\n\nRoles & Responsibilities\n${r.responsibilities}\n\nExperience: ${native.EXPERIENCE}`
   const url=jobURL(native.JOB_REQUEST_CODE)
   return{source:'mavericsystems',company:'Maveric Systems',companyDomain:'maveric-systems.com',companyCareerPage:CAREERS,
    atsPlatform:'adrenalin',jobId:native.JOB_REQUEST_CODE,requisitionId:native.JOB_REQUEST_CODE,title:r.title,
    sourcePublishedHeading:r.heading,sourceNativeRecord:native,sourceNativePosition:r.position,sourceNativeLocation:r.location,
    sourceTitleEvidence:{vacancyField:'POSITION_ID',positionKey:'PositionId',titleField:'PositionShortTitle',url:POSITIONS},
    location:r.city+', India',city:r.city,country:'India',sourceNativeCountry:null,sourceCountryInferredFromLocation:true,
    sourceCountryEvidence:{nativeField:'CITY',nativeLocationId:native.LOCATION_ID,corroboratingField:'LOCATION_NAME',...r.geography},
    department:text(native.FUNCTIONAL_AREA)||null,jobDescription:description,sourceDescription:description,
    postingDate:r.postingDate,sourceNativePostingDate:native.POSTED_ON,sourcePostingDateIsExact:false,sourcePostingDatePrecision:'date',
    validThrough:r.closingDate,sourceNativeClosingDate:native.APPLY_END_DATE,
    sourceUrl:url,applyUrl:url,link:url,sourceDetailComplete:true,sourceScopeComplete:complete,sourceListingComplete:complete,
    lifecycleCleanupAllowed:complete,applicationSubmitted:false,applicationFlowExecuted:false,scrapedAt:now}
  })
  attachInventoryEvidence(jobs,{status:complete?(opening.rows.length?'complete-inventory':'verified-empty'):'coverage-gap',surface:BOARD,
   firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:receipts.length,
   reportedTotal:complete?opening.rows.length:null,indiaFacetCount:complete?india.length:null,verifiedAt:now,
   reason:complete?'current-delegated-unpaginated-native-inventory-and-all-role-criteria-reconciled':reasons.join(';')})
  attachSourceObservationEvidence(jobs,{source:'mavericsystems',recordKind:'vacancy-rows',observedRecordCount:opening.rows.length,
   observedVacancyCount:opening.rows.length,sourceScopeComplete:complete,companyGlobalTotal:null,companyIndiaTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{source:'mavericsystems',observedListingCount:opening.rows.length,
   qualifiedIndiaJobs:india.length,returnedJobs:jobs.length,excludedNonIndiaJobs:opening.records.filter(r=>r.geography.country!=='India'),
   failures,coverageReasons:reasons,finalNativeInventoryMatch,closingInventoryAfterDetails:true,collectionCompleteBeforeLimit,
   jobLinkConfirmed,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,companyGlobalTotal:null,companyIndiaTotal:null,
   applicationSubmitted:false,applicationFlowExecuted:false,browserEquivalenceComplete:false,receipts}})
  io.signal.throwIfAborted();return jobs
 }finally{io.close()}
}
