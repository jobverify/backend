import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {createCurrentNativeReader} from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import {createPublishingGapAtsScraper} from '../../scraper-support/utils/publishingGapAts.js'
import {isGreenhouseProspectPost} from '../../scraper-support/utils/greenhouseProspects.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const profile=JSON.parse(readFileSync(new URL('./currentNativeProfile20261129.json',import.meta.url),'utf8'))
const sha=value=>createHash('sha256').update(value).digest('hex')
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const fail=(condition,message)=>{
 if(!condition)throw Object.assign(Error('Faire current public observation: '+message),{code:'FAIRE_CURRENT_CONTRACT',failureKind:'parser_or_contract_error',softFailure:false,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})
}
const identity=value=>(typeof value==='string'&&/^[1-9]\d*$/.test(value)&&Number.isSafeInteger(Number(value))||Number.isSafeInteger(value)&&value>0)?String(value):null
const talentPool=/talent (community|network|pool)|speculative|future opportunities|general application/i
const scopes=[['EMPLOYMENT','faire'],['CONSULTANT','faireconsultants']]
const departmentsURL=token=>`https://boards-api.greenhouse.io/v1/boards/${token}/departments`
const jobsURL=token=>`https://boards-api.greenhouse.io/v1/boards/${token}/jobs?content=true`
const declarations=html=>readNativeDocument(html).nodes(node=>node.tag==='script'&&node.attrs.src)
 .map(node=>({inert:node.inert,attrs:Object.fromEntries(Object.entries(node.attrs).filter(([key])=>key!=='nonce').sort(([a],[b])=>a.localeCompare(b)))}))

// This finite programme set binds only passive public accounts. It does not
// qualify the browser's dynamic HTTP handler, interceptors or application flow.
export function currentFaireAssets(html){
 const actual=declarations(html)
 if(!actual.some(node=>node.attrs.src.startsWith(profile.programmePrefix)))return null
 fail(isDeepStrictEqual(actual,profile.scriptDeclarations),'current declared programme graph changed')
 return {page:profile.pageURL,shared:profile.sharedURL}
}
export const isCurrentFaireAssets=assets=>assets.page===profile.pageURL&&assets.shared===profile.sharedURL

export function validateCurrentFaireSnapshot(career,programmes){
 fail(career?.url===profile.careerURL&&typeof career.body==='string'&&currentFaireAssets(career.body),'current official careers identity changed')
 fail(Array.isArray(programmes)&&programmes.length===profile.programmes.length,'incomplete declared programmes')
 const byURL=new Map(programmes.map(packet=>[packet.url,packet]))
 fail(byURL.size===profile.programmes.length,'duplicate declared programme response')
 for(const spec of profile.programmes){
  const packet=byURL.get(spec.url)
  fail(packet&&typeof packet.body==='string'&&packet.sha256===spec.sha256&&Buffer.byteLength(packet.body)===spec.bytes&&sha(packet.body)===spec.sha256,'complete declared programme bytes changed')
 }
 return {page:byURL.get(profile.pageURL).body,shared:byURL.get(profile.sharedURL).body}
}

export function createFaireReader(options){
 let fetchImpl=options.fetchImpl
 if(options.transport){
  fail(typeof options.transport==='function','invalid original HTTP transport')
  fetchImpl=async(url,init)=>{
   const response=await options.transport(url,init)
   fail(response&&typeof response.url==='string'&&Number.isInteger(response.status)&&response.headers&&response.bodyComplete===true&&response.body instanceof Uint8Array,'incomplete original transport response')
   return {url:response.url,status:response.status,headers:new Headers(response.headers),body:new Response(response.body).body}
  }
 }
 return createCurrentNativeReader({...options,...(fetchImpl?{fetchImpl}:{})},{source:'faire',admitted:[
  [profile.careerURL,'html'],...profile.programmes.map(spec=>[spec.url,'javascript']),
  ...scopes.flatMap(([,token])=>[[departmentsURL(token),'json'],[jobsURL(token),'json']]),
 ]})
}

// Departments are the actual advertised producer; content=true is the existing
// reviewed public account adapter. Reconcile every source identity before the
// adapter performs geography or prospect selection, retaining all DTO fields.
export function validateFairePublicScope(nativeDepartmentsPayload,nativeJobsPayload){
 fail(plain(nativeDepartmentsPayload)&&Array.isArray(nativeDepartmentsPayload.departments)&&nativeDepartmentsPayload.departments.length<=1000,'invalid native department envelope')
 fail(plain(nativeJobsPayload)&&Array.isArray(nativeJobsPayload.jobs)&&nativeJobsPayload.jobs.length<=10000&&plain(nativeJobsPayload.meta)
  &&nativeJobsPayload.meta.total===nativeJobsPayload.jobs.length,'invalid native jobs envelope or total')
 const departmentIds=new Set(),nativeRows=[]
 for(const department of nativeDepartmentsPayload.departments){
  // Greenhouse explicitly publishes the single unassigned department as0.
  // It is a grouping sentinel, never a role identity or a vacant posting.
  const unassigned=department?.id===0&&department.name==='No Department'&&department.parent_id===null&&Array.isArray(department.child_ids)&&department.child_ids.length===0
  const id=unassigned?'unassigned-department':identity(department?.id)
  fail(id&&!departmentIds.has(id)&&typeof department.name==='string'&&department.name.trim()&&Array.isArray(department.jobs),'invalid or duplicate department identity')
  departmentIds.add(id);nativeRows.push(...department.jobs)
 }
 const jobs=new Map()
 for(const job of nativeJobsPayload.jobs){
  const id=identity(job?.id)
  fail(id&&!jobs.has(id)&&job.company_name==='Faire'&&typeof job.title==='string'&&job.title.trim(),'invalid,foreign or duplicate native role identity')
  jobs.set(id,job)
 }
 const advertised=new Set()
 for(const row of nativeRows){
  const id=identity(row?.id),job=jobs.get(id)
  fail(id&&!advertised.has(id)&&job,'native department/job identities disagree')
  advertised.add(id)
  fail(Object.entries(row).every(([key,value])=>Object.hasOwn(job,key)&&isDeepStrictEqual(value,job[key])),'native department/job fields disagree')
 }
 fail(advertised.size===jobs.size,'native department/job coverage disagrees')
 return {observedRecordCount:jobs.size,observedVacancyCount:[...jobs.values()].filter(row=>!isGreenhouseProspectPost(row)&&!talentPool.test(row.title)).length,
  observedDepartmentCount:departmentIds.size,nativeIdentityAlignmentVerified:true}
}

function attachObservation(jobs,{career=null,programmes=[],bindings=[],observedScopes=[],stats={requests:0},capApplied=false}={}){
 const measured=career!==null&&observedScopes.length===2
 const count=key=>measured?observedScopes.reduce((total,scope)=>total+scope[key],0):null
 const observedRecordCount=count('observedRecordCount'),observedVacancyCount=count('observedVacancyCount')
 const observation={source:'faire',recordKind:observedRecordCount===observedVacancyCount?'vacancy-rows':'mixed',observedRecordCount,observedVacancyCount,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null}
 const audit={...observation,observedGlobalRecords:observedRecordCount,scopes:observedScopes,career,programmes,bindings,transport:stats,
  dynamicHTTPHandlerQualified:false,browserRenderingQualified:false,applicationQualified:false,nativeClosingReconciled:false,
  sourceAvailabilityVerified:false,sourceRenderedCriteriaComplete:false,companyInventoryComplete:false,sourceListingComplete:false,
  lifecycleCleanupAllowed:false,capApplied,verifiedAt:new Date().toISOString(),
  reasons:measured?['passive-bound-public-account-observations','dynamic-native-HTTP-handler-unqualified','browser-unqualified','application-unqualified','closing-unqualified','company-inventory-unqualified']
   :['caller-cap-zero-no-public-reads','inventory-unobserved']}
 if(measured)attachSourceObservationEvidence(jobs,observation)
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 Object.defineProperty(jobs,'nativeInventoryEvidence',{value:audit,configurable:true})
 if(measured)Object.defineProperty(jobs,Symbol.for('jobverify.verified-recruitment-observations'),{value:{...observation,nativeRecords:observedVacancyCount,lifecycleCleanupAllowed:false}})
 return attachInventoryEvidence(jobs,{status:'discovery-only',surface:profile.careerURL,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,
  pagesFetched:stats.requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:audit.verifiedAt,
  reason:measured?'passive-current-bound-Faire-public-account-observations;native-handler-browser-application-closing-and-company-scope-unqualified':'caller-cap-zero-no-public-reads;inventory-unobserved'})
}
export const emptyFaireObservation=()=>attachObservation([],{capApplied:true})

export async function runCurrentFaire(reader,career,assets,options,bind){
 const programmes=[]
 for(const spec of profile.programmes){
  const packet=await reader.read(spec.url)
  fail(packet.sha256===spec.sha256&&Buffer.byteLength(packet.body)===spec.bytes&&sha(packet.body)===spec.sha256,'complete declared programme bytes changed')
  programmes.push(packet)
 }
 const bodies=validateCurrentFaireSnapshot(career,programmes),bindings=bind(bodies.page,bodies.shared,assets)
 fail(isDeepStrictEqual(bindings.map(binding=>[binding.nativeWorkType,binding.boardToken]),scopes),'current native public account bindings changed')
 const observedScopes=[],all=[],identities=new Set()
 for(const binding of bindings){
  const token=binding.boardToken,departmentPacket=await reader.read(departmentsURL(token)),jobsPacket=await reader.read(jobsURL(token))
  const nativeDepartmentsPayload=JSON.parse(departmentPacket.body),nativeJobsPayload=JSON.parse(jobsPacket.body)
  const observation=validateFairePublicScope(nativeDepartmentsPayload,nativeJobsPayload)
  for(const row of nativeJobsPayload.jobs){const id=identity(row.id);fail(!identities.has(id),'duplicate role identity across native accounts');identities.add(id)}
  const jobs=await createPublishingGapAtsScraper({...binding,source:'faire',companyName:'Faire',companyCareerPage:profile.careerURL,
   sourceScopeComplete:false,zeroResultPolicy:'evidence-required'}).run({signal:options.signal,fetchJson:async requested=>{
    fail(requested===jobsURL(token),'unbound native public account request')
    reader.check();return structuredClone(nativeJobsPayload)
   }})
  for(const job of jobs)all.push({...job,officialAtsBinding:binding.bindingEvidence,nativeBoardWorkType:binding.nativeWorkType,
   sourceDescription:job.sourceDescription||job.jobDescription,sourceScopeComplete:false,sourceListingComplete:false,sourceDetailComplete:false,
   sourceAvailabilityVerified:false,sourceRenderedCriteriaComplete:false,sourceApplicationQualificationComplete:false,lifecycleCleanupAllowed:false})
  observedScopes.push({...observation,nativeWorkType:binding.nativeWorkType,boardToken:token,departmentsURL:departmentPacket.url,jobsURL:jobsPacket.url,
   departmentPacket,jobsPacket,nativeDepartmentsPayload,nativeJobsPayload,adapterEvidence:structuredClone(jobs.nativeCollectionEvidence)})
 }
 reader.check()
 return attachObservation(all.slice(0,options.maxJobs??Infinity),{career,programmes,bindings,observedScopes,stats:reader.stats(),capApplied:(options.maxJobs??Infinity)<all.length})
}
