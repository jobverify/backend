import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {turboHireWorkplaces,turboHireDate,turboHireRecruitmentRecord} from '../../scraper-support/utils/turboHireNativeFacts.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {createCurrentDescriptionReader} from './currentDescription20261207.js'

const profile=JSON.parse(readFileSync(new URL('./currentDeployment20261207.json',import.meta.url)))
const norm=v=>String(v??'').replace(/\s+/g,' ').trim(),hash=v=>createHash('sha256').update(v).digest('hex')
const canonical=v=>JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))):x)
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('Britannia current inventory: '+message),{code:'BRITANNIA_CURRENT_CONTRACT',abortRetries:true})}
const uuid=/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i
const companyURL=v=>{try{const u=new URL(v);return u.origin==='https://www.britannia.co.in'&&u.pathname==='/'&&!u.search&&!u.hash&&!u.username&&!u.password}catch{return false}}
const employerNames=['Britannia Industries','Britannia Industries Limited']
const compact=v=>extractActiveDescription(String(v??'')).replace(/\s/g,'')
const rawRole=v=>({...turboHireRecruitmentRecord(v),JobDescriptionVideoUrl:v.JobDescriptionVideoUrl??null,AdditionalFields:v.AdditionalFields,ApplicationEnquiryTemplateId:v.ApplicationEnquiryTemplateId,RequisitionId:v.RequisitionId??null})
const safeRolePath=id=>typeof id==='string'&&/^(?:[A-Za-z\d_=+-]|%[a-f\d]{2})+$/i.test(id)

function organization(value,orgId){
 need(value&&value.OrgID===orgId&&employerNames.includes(value.OrgName)&&companyURL(value.OrgURL)&&value.CareerPageSubdomain==='britannia'&&value.IsCareerPagePublished===true,'public organization binding changed')
 return{OrgID:value.OrgID,OrgName:value.OrgName,OrgURL:value.OrgURL,CareerPageSubdomain:value.CareerPageSubdomain,IsCareerPagePublished:value.IsCareerPagePublished}
}
function listing(value,orgId){
 need(value&&Number.isSafeInteger(value.Total)&&value.Total>=0&&Array.isArray(value.Result)&&value.Result.length===value.Total&&value.Total<=10000&&Object.keys(value).every(k=>['Total','Result'].includes(k)),'native listing total, continuation or shape changed')
 const seen=new Set()
 for(const row of value.Result){need(uuid.test(row.JobId)&&!seen.has(row.JobId)&&norm(row.JobTitle)&&norm(row.JobCode)&&safeRolePath(row.JobIdObfuscated)&&row.OrgDetails?.OrgID===orgId&&row.OrgDetails?.OrgName==='Britannia Industries','native listing identity/employer changed');seen.add(row.JobId)}
 return{total:value.Total,records:value.Result,semantic:value.Result.map(rawRole).sort((a,b)=>a.JobId.localeCompare(b.JobId))}
}
function rolePage(html,row,origin,programs){
 const doc=readNativeDocument(html),roots=doc.nodes(n=>n.tag==='div'&&n.attrs.id==='root')
 need(roots.length===1,'missing active public role root')
 const nativeScripts=doc.nodes(n=>n.tag==='script'&&n.attrs.src&&new URL(n.attrs.src,origin).origin===origin)
 need(nativeScripts.length===4&&new Set(nativeScripts.map(n=>new URL(n.attrs.src,origin).href)).size===4&&nativeScripts.every(n=>Object.hasOwn(programs,new URL(n.attrs.src,origin).href)&&!Object.hasOwn(n.attrs,'nomodule')&&(!n.attrs.type||/^(?:module|(?:text|application)\/(?:x-)?(?:java|ecma)script)$/i.test(n.attrs.type))),'public role deployment declaration changed')
 need(doc.nodes(n=>n.tag==='iframe'||n.tag==='object'||n.tag==='embed').length===0,'unreviewed public role criteria carrier')
 const values=[]
 for(const n of doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')){const v=JSON.parse(n.raw);for(const p of [v].flat())if(p?.['@type']==='JobPosting')values.push(p)}
 need(values.length===1,'missing or ambiguous public JobPosting')
 const p=values[0]
 need(Object.keys(p).every(k=>['@context','@type','title','datePosted','description','hiringOrganization','jobLocation','industry','workHours','skills','validThrough','employmentType'].includes(k)),'unreviewed structured role field')
 need(norm(p.title)===norm(row.JobTitle)&&employerNames.includes(p.hiringOrganization?.name)&&companyURL(p.hiringOrganization?.sameAs),'public JobPosting role/employer binding changed')
 return p
}
function reconcileRole(row,dto,posting,context,document){
 const{orgId,origin,now}=context
 need(dto&&dto.JobId===row.JobId&&dto.JobIdObfuscated===row.JobIdObfuscated&&dto.JobCode===row.JobCode&&norm(dto.JobTitle)===norm(row.JobTitle),'native listing/detail identity changed')
 const org=organization(dto.OrgDetails,orgId)
 need(!Object.keys(dto).some(k=>k!=='Location'&&/country|^joblocation|^address$|^locations$/i.test(k)),'unreviewed typed work-country field')
 need(dto.IsPublic===true&&dto.IsDraft===false&&Array.isArray(dto.PublishedJobBoards)&&dto.PublishedJobBoards.includes('CAREERPAGE'),'public vacancy publication unavailable')
 need(uuid.test(dto.ApplicationEnquiryTemplateId)&&!/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(dto.ApplicationEnquiryTemplateId),'public application template unavailable')
 need(!dto.ShowClientName||!dto.ClientName||employerNames.includes(dto.ClientName),'conflicting public client employer')
 const countries=turboHireWorkplaces(dto.Location),listedCountries=turboHireWorkplaces(row.Location)
 need(canonical(countries)===canonical(listedCountries),'native listing/detail workplace conflict')
 const schemaAddresses=[posting.jobLocation].flat().map(p=>p?.address)
 need(schemaAddresses.length===countries.length&&schemaAddresses.every(a=>a&&countries.some(p=>a.addressLocality===p.address&&[p.country,p.countryCode].includes(a.addressCountry))),'native schema/detail country or locality conflict')
 const posted=turboHireDate(dto.PublishedDates?.CAREERPAGE,{now,publication:true}),expires=turboHireDate(dto.ExpiryDates?.CAREERPAGE,{now})
 need(posted&&dto.PublishedDates.CAREERPAGE===row.PublishedDate&&canonical(dto.ExpiryDates||{})===canonical(row.ExpiryDates||{})&&posting.datePosted===posted.slice(0,10),'native publication/expiry conflict')
 if(posting.validThrough!=null)need(expires&&turboHireDate(posting.validThrough,{now})===expires,'public schema expiry conflict')
 need(!expires||(expires.endsWith('Z')?Date.parse(expires)>Date.parse(now):Date.parse(expires+'T00:00:00Z')-14*3600000>Date.parse(now)),'expired or ambiguous public vacancy')
 need(profile.publicWorkflowStatuses.includes(dto.JobStatus)||profile.unavailableWorkflowStatuses.includes(dto.JobStatus),'unreviewed public workflow status')
 const semantic={native:rawRole(dto),listing:rawRole(row),posting,organization:org}
 if(profile.unavailableWorkflowStatuses.includes(dto.JobStatus))return{semantic,unavailable:true,id:row.JobId,status:dto.JobStatus}
 need(dto.JobDescriptionVideoUrl==null||dto.JobDescriptionVideoUrl==='','unread video description criteria')
 need(!dto.JobDescriptionBlobUrl||document?.jobId===dto.JobId&&document.url===dto.JobDescriptionBlobUrl,'unread description document')
 need(Array.isArray(dto.AdditionalFields)&&dto.AdditionalFields.length===0,'unreviewed full role custom criteria')
 const sections=['JobDescription','RolesAndResponsibilities','Eligibility'].map(name=>{
  const current=dto[name+'V2'],old=dto[name]
  need(current==null||typeof current==='string','invalid full description section')
  need(old==null||typeof old==='string','invalid legacy description section')
  if(current&&old)need(compact(current)===compact(old),'description versions disagree')
  return extractActiveDescription(current||old||'')
 })
 need(sections[0]?.length>=150,'missing full native role criteria')
 const fullText=sections.filter(Boolean).join('\n\n')
 need(compact(fullText)===compact(posting.description),'public schema/full native criteria conflict')
 need(Array.isArray(dto.Skills)&&dto.Skills.every(v=>typeof v==='string'&&v.trim())&&canonical(dto.Skills)===canonical(row.Skills)&&canonical(dto.Skills)===canonical(posting.skills),'native listing/detail/schema skills conflict')
 const exp=dto.Experience
 need(exp&&Number.isFinite(exp.MinExp)&&Number.isFinite(exp.MaxExp)&&exp.MinExp>=0&&exp.MaxExp>=exp.MinExp&&canonical(exp)===canonical(row.Experience),'native experience bounds conflict')
 if(document){need(compact(document.text)===compact(fullText),'description document/native full criteria conflict');semantic.descriptionDocument={url:document.url,bodySHA256:document.bodySHA256,text:document.text,html:document.html}}
 const india=countries.filter(p=>p.countryCode==='IN'),req=dto.RequisitionId
 if(req!=null)need(uuid.test(req),'unreviewed native requisition identity')
 const url=origin+'/job/publicjobs/'+row.JobIdObfuscated,experience=exp.MinExp===exp.MaxExp?exp.MinExp+' years':exp.MinExp+'-'+exp.MaxExp+' years'
 return{semantic,unavailable:false,countries,india:india.length>0,job:{source:'britannia',company:'Britannia Industries',legalEmployer:dto.OrgDetails.OrgName,id:row.JobId,jobId:row.JobId,sourceJobId:row.JobId,jobCode:row.JobCode,requisitionId:req&&!/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(req)?req:null,title:row.JobTitle,country:india.length?'India':countries.map(p=>p.country).join(' / '),location:(india.length?india:countries).map(p=>p.address).join(' / '),city:(india[0]||countries[0]).city,department:dto.Department||null,employmentType:dto.JobTypeV2||null,experienceRequired:experience,sourceExperienceRequired:experience,experienceRequiredProvenance:'source',nativeExperience:exp,requiredSkills:dto.Skills.map(norm),nativeSkills:dto.Skills,
  sourceUrl:url,applyUrl:url,link:url,applicationLinkSource:'current-corporate-native-handoff-and-public-role',nativeApplicationTemplateId:dto.ApplicationEnquiryTemplateId,nativePublicApplicationStatus:'available',publicRolePageFetched:true,applicationPublicContextValidated:true,applicationSubmitted:false,candidateActionsTaken:false,
  jobDescription:fullText+(document?'\n\n'+document.text:''),sourceDescription:fullText+(document?'\n\n'+document.text:''),nativeRawDescriptionSections:Object.fromEntries(['JobDescriptionV2','RolesAndResponsibilitiesV2','EligibilityV2','JobDescription','RolesAndResponsibilities','Eligibility'].filter(k=>Object.hasOwn(dto,k)).map(k=>[k,dto[k]])),...(document?{nativeDescriptionDocument:document}:{}),nativeJobPosting:posting,nativeSourceRecord:{nativeListing:rawRole(row),nativeDetail:rawRole(dto),nativeJobPosting:posting},nativeCountryEvidence:{workplaces:countries,schema:posting.jobLocation,selectedIndiaWorkplaces:india},
  postingDate:posted,postedAt:posted,sourcePostedDateRaw:posted,sourceDateProvenance:'native-TurboHire-PublishedDates.CAREERPAGE',firstEverPostedAt:null,nativePublicationGeneral:dto.PublishedDate??null,nativePublishedDates:dto.PublishedDates,closingDate:expires,nativeExpiryRaw:dto.ExpiryDates?.CAREERPAGE??null,sourceClosingDateIsExact:Boolean(expires?.endsWith('Z')),sourceDetailComplete:true,sourceDetailStatus:'complete',sourceAvailabilityVerified:true,sourceActive:true,scrapedAt:now}}
}

export async function runCurrentBritanniaInventory({payload,client,transport,headers,options,cap,now,context,verifyPublisher,publisherSnapshot,readReceipts}){
 const{fetchScript,fetchText,fetchJson,signal}=transport,{orgId,origin,boardURL,corporateURL,listURL}=context
 const organizationURL=client.apiBaseURL+'/api/publicorganizations/'+orgId
 const first=listing(payload,orgId),reasons=[],getDocument=createCurrentDescriptionReader(options,signal,url=>readReceipts.push({url,method:'GET',kind:'document'}))
 const record=async(url,operation)=>{signal.throwIfAborted();need(typeof url==='string','invalid public acquisition URL');return operation()}
 const programs=async()=>{for(const[url,digest]of Object.entries(client.rolePrograms)){const body=await record(url,()=>fetchScript(url));need(hash(body)===digest,'public role program bytes changed')}}
 const census=async()=>listing(await record(listURL,()=>fetchJson(listURL,{method:'POST',body:'{}',headers:{...headers,'Content-Type':'application/json'},signal})),orgId)
 await programs()
 const openingOrg=organization(await record(organizationURL,()=>fetchJson(organizationURL,{headers,signal})),orgId)
 const round=async()=>{
  const values=new Map()
  for(const row of first.records){
   const pageURL=origin+'/job/publicjobs/'+row.JobIdObfuscated,detailURL=client.apiBaseURL+'/api/publicjobs/'+row.JobId+'?fieldVisibility=CareerPage'
   const html=await record(pageURL,()=>fetchText(pageURL)),dto=await record(detailURL,()=>fetchJson(detailURL,{headers,signal}))
   try{
    const posting=rolePage(html,row,origin,client.programs)
    const document=profile.unavailableWorkflowStatuses.includes(dto.JobStatus)?null:await getDocument(dto)
    values.set(row.JobId,reconcileRole(row,dto,posting,{orgId,origin,now},document))
   }catch(error){signal.throwIfAborted();if(error.code!=='BRITANNIA_CURRENT_CONTRACT'&&!(error instanceof SyntaxError)&&!String(error.message).startsWith('TurboHire native facts:'))throw error;reasons.push('unresolved-role:'+row.JobId+':'+error.message)}
  }
  return values
 }
 const opening=await round(),closing=await round()
 const closedPublisher=await verifyPublisher();await programs()
 const finalPublisher=await verifyPublisher({measurePrograms:false})
 const finalOrg=organization(await record(organizationURL,()=>fetchJson(organizationURL,{headers,signal})),orgId),final=await census()
 if(canonical(first.semantic)!==canonical(final.semantic))reasons.push('final-configured-native-inventory-changed')
 if(canonical(openingOrg)!==canonical(finalOrg))reasons.push('public-organization-changed')
 if(canonical(publisherSnapshot)!==canonical(closedPublisher)||canonical(publisherSnapshot)!==canonical(finalPublisher))reasons.push('corporate-hiring-scope-changed')
 for(const p of [publisherSnapshot,closedPublisher,finalPublisher])if(p.scopeReasons.length)reasons.push(...p.scopeReasons)
 const healthy=[],unavailable=[],foreign=[]
 for(const row of first.records){const left=opening.get(row.JobId),right=closing.get(row.JobId);if(!left||!right)continue;if(canonical(left.semantic)!==canonical(right.semantic)){reasons.push('role-changed-during-closing:'+row.JobId);continue}if(left.unavailable){unavailable.push({id:row.JobId,status:left.status,reason:'current-native-public-application-disabled-status'});continue}if(!left.india){foreign.push(row.JobId);continue}healthy.push({...left.job,nativeRoleClosingReconciled:true,nativeSourceRecord:{...left.job.nativeSourceRecord,nativeClosingListing:rawRole(final.records.find(r=>r.JobId===row.JobId)||row),nativeClosingDetail:right.job.nativeSourceRecord.nativeDetail,nativeClosingJobPosting:right.job.nativeJobPosting,nativePublisher:{corporateURL,boardURL,orgId,organization:openingOrg,client}},...(right.job.nativeDescriptionDocument?{nativeClosingDescriptionDocument:right.job.nativeDescriptionDocument}:{})})}
 if(cap!=null&&cap<healthy.length)reasons.push('caller-cap-after-full-native-reconciliation')
 const complete=reasons.length===0,evidence={source:'britannia',surface:corporateURL,nativeSurface:boardURL,observedGlobalRecords:first.total,reportedTotal:first.total,confirmedIndiaRecords:healthy.length,confirmedForeignRecords:foreign.length,confirmedUnavailableRecords:unavailable.length,unresolvedRecords:first.total-healthy.length-foreign.length-unavailable.length,configuredPublicInventoryComplete:complete,sourceScopeComplete:false,companyWideScopeComplete:false,lifecycleCleanupAllowed:false,closingReconciled:true,finalCensusAfterClosingDetails:true,closingProgramsReconciled:true,reasons:[...new Set(reasons)],exclusions:unavailable,finalConfiguredCensus:{nativeTotal:final.total,nativeIds:final.records.map(r=>r.JobId).sort()},retainedAcquisitions:readReceipts,verifiedAt:now,publicRolePageFetched:true,applicationPublicContextValidated:true,applicationSubmitted:false,candidateActionsTaken:false,localModelsUsed:false,ocrUsed:false}
 const jobs=(cap==null?healthy:healthy.slice(0,cap)).map(j=>({...j,sourceListingComplete:complete,sourceScopeComplete:false,lifecycleCleanupAllowed:false,nativeCollectionEvidence:evidence}))
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence,enumerable:false})
 Object.defineProperty(jobs,Symbol.for('jobverify.verified-recruitment-observations'),{value:{...evidence,nativeRecords:first.total,unresolved:evidence.reasons}})
 signal.throwIfAborted()
 return attachInventoryEvidence(jobs,{status:complete?(first.total?'complete-inventory':'verified-empty'):'coverage-gap',surface:corporateURL,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:false,pagesFetched:readReceipts.length,reportedTotal:first.total,indiaFacetCount:complete?healthy.length:null,verifiedAt:now,reason:complete?'complete-configured-public-native-inventory;company-wide-and-cleanup-unqualified':evidence.reasons.join(';')})
}
