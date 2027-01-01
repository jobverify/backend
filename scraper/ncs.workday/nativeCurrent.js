import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const CAREERS='https://www.ncs.co/careers/',INDIA_HOME='https://www.ncs.co/en-in/',INDIA_CAREERS='https://www.ncs.co/en-in/careers/'
const PORTAL='https://careers.in.ncs-i.com/ncsi/',CLIENT=PORTAL+'main.d7e595f6e4ef0265.js',API='https://public.zwayam.com/'
const CONFIG=API+'data-service/v2/company/15955/careersite-configurations',USER_AGENT='Mozilla/5.0 (compatible; Jobverify careers inventory check)',LOCATION='Pune, Maharashtra, India'
const MAX_NATIVE_ROWS=100,PAGE_SIZE=10,MAX_NATIVE_READS=2*(6+Math.ceil(MAX_NATIVE_ROWS/PAGE_SIZE)+2*MAX_NATIVE_ROWS),MAX_AGGREGATE_BYTES=64*1024*1024
export const NCS_COLLECTION_TIMEOUT_MS = 270_000
const DEFAULT_PUBLIC_API_INTERVAL_MS = 500
const ROLE_BATCH_SIZE = 4
const deniedStatuses = new Set([401, 403, 429, 451])
const hasReconciledRole = row => row.roleDetailsReconciled === true && row.qualificationIssues.length === 0

export function ncsIndiaInventoryEvidence({ advertisedPostings, verifiedPostings, closingReconciled, featuredPostings }) {
 const listingComplete = closingReconciled && verifiedPostings === advertisedPostings
  && (advertisedPostings > 0 || featuredPostings === 0)
 return {
  status: listingComplete ? (advertisedPostings ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
  listingComplete,
  reportedTotal: listingComplete ? advertisedPostings : null,
  indiaFacetCount: listingComplete ? verifiedPostings : null,
 }
}

const CLIENT_SHA='2f31ee88f15796659174734a3fc4c4715a34d9c0364fd21a389230b503722d2c'
const need=(ok,message)=>{if(!ok)throw Error('NCS native: '+message)}
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x)
const nonempty=x=>x!==null&&x!==undefined&&x!==''&&(!Array.isArray(x)||x.length>0)
const clean=x=>typeof x==='string'?x.replace(/\s+/g,' ').trim():''
const sha=x=>createHash('sha256').update(x).digest('hex')
const canonical=x=>Array.isArray(x)?x.map(canonical):object(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)])):x
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b))
const clone=x=>structuredClone(x)
const day=ms=>new Date(ms).toISOString().slice(0,10)
const roleURL=row=>PORTAL+'jobview/'+row.jobUrl+'?id='+row.id
// REVIEWED_FIELDS is the finite union of original current public models. New
// nonempty carriers are held with their raw models, never silently projected.
const REVIEWED_FIELDS={"listing":["DepartmentName","IJPtemplate","JobId","PITemplateId","SRBillability","SRCompetency","SRPrimarySkills","SrLocation","additionalDetails","allDeptHierarchy","appliesNotBlocked","applyTemplateId","applyWithRelevantpoints","approvalWorkflowHistory","atsAction","atsIdentifier","attachResume","budgetConsumed","candidateEmails","careerSiteUrl","careerUrl","category","categoryList","city","companyId","country","createDate","createdBy","createdDate","curatable","curatedBy","curatedDate","currencyConfigurationId","currencyType","currentLevel","currentRequisitionApprovers","currentSubLevel","defaultERCampaign","degree","degreeSpecialization","departmentId","departmentName","deptFullCode","deptHierarchy","deptNameToSet","derivedInfo","designation","desiredSkill","desiredSkillList","displayStatus","distributionList","diversityList","domain","eduqualification","emailAppliesOnStatus","employeeType","encodedRequisitionId","endtDate","erEnableDate","eventsFromJobList","expLeve","experienceUIField","experties","extRefId","featuredJob","fieldsRoleBased","filterExpression","fulfilled","funAreaSpecialization","geoLocation","grade","groupName","id","ijpEnableDate","ijpEnabled","interviewQuestionnaireFields","isCampusEnabledForJob","isCompanyLive","isCurated","isDispositionProcessed","isEmployeeReferralEnabled","isEmployeeReferralIjpEnabled","isEventFromJob","isEventFromJobId","isJobExpManuallyCreated","isJobRAEnabled","isJobSpecificQuestionsEnabled","isProcess","isRequisition","isVendorReferralEnabled","isWorkflowNameModifiedByUser","jdSkillsKnown","jdSkillsKnownList","jdSkillsNew","jobCalibrationId","jobCode","jobCollaboratedUserId","jobCollaborationRecord","jobCollabratorList","jobCreatedDate","jobEducation","jobEvalStatus","jobFunction","jobLocationRecord","jobPriority","jobRAEnabled","jobSource","jobSpecificQuestions","jobSpecificQuestionsTemplateId","jobTestSelecteds","jobTitle","jobType","jobTypeField","jobTypeFieldDisplayName","jobUrl","jobVisibility","jobVisibiltyLevel","joins","lastAction","lastAppliedOnDate","levelDeptWise","locAgg","location","locationDisplayForManageJobs","locationSeparatedbySlash","mandatorySkills","maxJobIndicateSalary","maxJobSalary","maxYearOfExperience","maxYrsOfExperience","mediumDescription","mediumDescriptionWithoutHtml","metaDescription","metaKeywords","metaTitle","minJobIndicateSalary","minJobSalary","minYearOfExperience","minYrsOfExperience","modifiedByUserId","modifiedDate","my_join_field","newJobCode","newStatus","noOfViews","notes","notificationEmails","numeric1","numeric2","numeric3","numeric4","numeric5","offersCounts","officeLocation","officeLocationId","officeLocationIds","otherStatusOne","otherStatusThree","otherStatusTwo","parsed_designation","parsed_keywords","parsed_skills","pincode","pitemplateId","positionsReq","positionsReqNum","positionsRequired","primaryRecruiterEmailId","primaryRecruiterName","privateJobShare","projectId","qualification","raDetails","raEnabledBy","reasonForEdit","recruiterLinkedInLink","refNum","refNumber","referenceNumber","referralEnabled","reqFieldsAndValues","reqFieldsRoleBased","reqFieldsValue","reqNotes","requestDate","requisitionApprovalDetails","requisitionApprovedByUser","requisitionApprovedDate","requisitionStatus","responsibility","responsibilityList","role","roleId","roles","rolesList","salary","scoreExpression","scoreForRecommendation","segment","shineJobId","shortDescription","shortDescriptionDb","shortDescriptionWithoutHtml","shortlistsCounts","showRole","showSal","showViewStatusIcon","signals","skillSet","skillsToEvaluate","skillsToEvaluateList","srBillability","srCompetency","srLocation","srPrimarySkills","srcompetency","startDate","state","status","subDepartment","submittedBy","tags","tempDbId","testAppliedList","text1","text10","text11","text12","text13","text14","text15","text2","text3","text4","text5","text6","text7","text8","text9","totalNoOfGoodProfile","userJobNotificationStatus","userName","userRoleId","webserviceAPIResponseCode","workFlowHistoryId","workMode","workflowName","yrsOfExperience"],"listing.jobCollaborationRecord[]":["companyId","departmentId","id","job","jobId","lastUpdatedTimeStamp","role","roleCode","roleType","user","webserviceAPIResponseCode"],"listing.allDeptHierarchy":[],"listing.signals[]":["signalCategory","signalValues"],"listing.reqFieldsValue[]":["fieldName","id","requisitionFieldLevel","requisitionFieldSubLevel","values"],"listing.jobLocationRecord[]":["city","companyId","country","formattedLocation","id","jobId","location","state"],"listing.my_join_field":["name"],"listing.interviewQuestionnaireFields[]":["answer","answerWithHtml","comments","companyId","dependency","displayType","errorMessage","expectedAnswer","flag","id","interviewQuestionAnswer","interviewerId","isActive","isAverageCalculate","isMandatory","isSumEvaluate","orderId","pattern","placeHolder","possibleValues","question","questionAnswerId","questionerId","radioCheck","rating","score","showErrorMessage","sumFields","tooltip","type","userId","value"],"listing.raDetails":["clarification_call_transcript","clarification_chat_transcript","clarification_summary","feedback_chat","feedback_chat_summary"],"listing.raDetails.clarification_call_transcript":[],"listing.raDetails.feedback_chat[]":["messages","user_id"],"listing.raDetails.feedback_chat[].messages[]":["content","conversation_id","message_type","sender_type","sent_at"],"listing.raDetails.clarification_summary":["additional_info","mandatory","preference"],"listing.raDetails.feedback_chat_summary[]":["created_at","feedback_assessed","id","processed_feedback"],"detail":["applyTemplateId","candidateEmails","careerSiteUrl","careersiteRedirectionUrl","companyId","companyName","createDate","createdDate","curatedDate","department","departmentId","departmentName","designation","desiredSkill","domainUrl","eduqualification","endtDate","featuredJob","id","isModifiedDateConfiguredForCareerSiteView","jobCode","jobConfigurationData","jobSpecificQuestions","jobSpecificQuestionsTemplateId","jobTitle","jobType","jobUrl","jobVisibiltyLevel","lastAppliedOnDate","lastUpdatedTime","location","locationDisplayForManageJobs","locationSeparatedbySlash","longDescription","maxJobSalary","maxYrsOfExperience","mediumDescriptionWithoutHtml","minJobSalary","minYrsOfExperience","modifiedDate","modifiedDateConfiguredForCareerSiteView","noOfApplications","officeLocation","officeLocationId","positionsReq","privateJobShare","referenceNumber","role","roleId","shortDescription","shortDescriptionDb","shortDescriptionWithoutHtml","skillSet","startDate","status","subDepartment","tags","userRoleId","workMode","yrsOfExperience"],"detail.department":["ApplyTemplatepId","IJPtemplate","PITemplateId","applyLimit","applyTemplateIdForPI","companyId","confidentialWorkflowName","coolingPeriodDuration","currencyConfigurationId","departmentCode","departmentFromEmail","departmentFullcode","departmentLevel","departmentName","departmentreplyToEmail","documentTemplateDefinitionsId","enableEmployeeReferralByDefalut","enableExcelUpload","id","isWorkflowNameModifiedByUser","jobDisplayConfigId","parentFullcode","parentId","requisitionNotifyEmail","sourceValidityConfigurationId","workflowName"]}

function reviewedFields(value,path,issues){
 if(Array.isArray(value)){for(const v of value)reviewedFields(v,path+'[]',issues);return}
 if(!object(value))return
 const known=REVIEWED_FIELDS[path]??[]
 for(const[k,v]of Object.entries(value)){
  if(!known.includes(k)&&nonempty(v)){issues.push(path+'.'+k+':unreviewed-carrier');continue}
  if(path==='detail'&&k==='jobConfigurationData')continue
  reviewedFields(v,path+'.'+k,issues)
 }
}

function corporate(html,url){
 const doc=readNativeDocument(html);need(!doc.nodes(n=>n.tag==='base').length,'Corporate base authority changed')
 if(url===CAREERS)need(doc.nodes(n=>n.tag==='button'&&n.attrs['data-countryurl']==='/en-in/').length>0,'Missing active India region declaration')
 const links=doc.nodes(n=>n.tag==='a'&&typeof n.attrs.href==='string').map(n=>({url:new URL(n.attrs.href,url).href,text:doc.text(n)}))
 if(url===INDIA_HOME)need(links.some(x=>x.url===INDIA_CAREERS&&x.text==='Careers'),'Missing active India careers navigation')
 if(url===INDIA_CAREERS){need(links.some(x=>x.url===PORTAL+'jobslist'&&x.text==='View all jobs'),'Missing exact active India board handoff');const roles=links.filter(x=>x.url.startsWith(PORTAL+'jobview/'));need(roles.every(x=>/^https:\/\/careers\.in\.ncs-i\.com\/ncsi\/jobview\/[a-z0-9-]+(?:\?id=\d+)?$/.test(x.url)),'Corporate role authority changed');return roles}
 return []
}
function portal(html){const doc=readNativeDocument(html),bases=doc.nodes(n=>n.tag==='base'),scripts=doc.nodes(n=>n.tag==='script'&&typeof n.attrs.src==='string');need(bases.length===1&&bases[0].attrs.href==='/ncsi/','Portal base authority changed');need(scripts.some(n=>new URL(n.attrs.src,PORTAL).href===CLIENT),'Missing declared reviewed native client')}
function companyConfiguration(value){
 need(value?.responseStatus==='SUCCESS'&&value.responseCode===200&&object(value.reponseObject),'Native company configuration unavailable')
 const c=value.reponseObject.company,common=value.reponseObject.companyCommonConfiguration
 need(c?.id===15955&&c.folder==='ncsi'&&c.companyName==='NCSi'&&c.careerSiteUrl==='careers.in.ncs-i.com'&&c.domainName==='careers.in.ncs-i.com'&&c.website==='https://www.ncs.co/en-in','Native corporate/tenant binding changed')
 need(common?.enableJobPostedDate===true,'Native posted-date rendering configuration changed')
 // Pin the finite public company structure, including alternate authority and
 // configuration carriers. This is portal brand ownership, no legal alias.
 need(same(Object.keys(value).sort(),['reponseObject','responseCode','responseStatus'])&&same(Object.keys(value.reponseObject).sort(),['additionalDetails','company','companyCommonConfiguration','configurationExternalSystem','configurationSeo']),'Native company configuration structure changed')
 const allowed={company:['id','jobLimit','folder','companyName','careerSiteUrl','website','domainName'],companyCommonConfiguration:['campusFeature','enableJobPostedDate','enableJobShare','enableJobSpecificFilter','enableJobTemplate','enableLastAppliedOn','enableNoOfPeopleApplied','enableTalentCommunity','jobVisibilityEnabled'],configurationSeo:['metaTags','metDescription','pageTitle'],configurationExternalSystem:['companyLogoName','facebookCoverImageName','jobSpecificQuestionsEditable'],additionalDetails:[]}
 for(const[k,keys]of Object.entries(allowed)){need(object(value.reponseObject[k]),'Native company configuration object changed');for(const[field,v]of Object.entries(value.reponseObject[k]))need(keys.includes(field)||!nonempty(v),'Unreviewed native company configuration carrier')}
 need(value.reponseObject.configurationSeo.pageTitle==='NCSi - Careers'&&value.reponseObject.configurationExternalSystem.companyLogoName==='https://cluster3publicdocs.blob.core.windows.net/companydocs/15955/Other Static Files/1749623455808_NCSIndiaDigitalandTechnologyServices.png','Native portal branding changed')
 need(sha(JSON.stringify(canonical(value)))==='837c0f1990e7a9b4b708b3204bebd83de054e9bd6830f1f7e8f889ea9175cbe7','Reviewed finite company configuration changed')
 return value
}
function page(value){
 need(object(value)&&value.code===200&&value.exception===null&&object(value.data)&&Array.isArray(value.data.data),'Native list envelope changed')
 const p=value.data,c=p.facetedSearchConfig
 need(Number.isSafeInteger(p.totalCount)&&p.totalCount>=0&&p.totalCount<=MAX_NATIVE_ROWS&&typeof p.hasMoreData==='boolean'&&p.data.length<=PAGE_SIZE,'Native list count or bound changed')
 need(c?.companyId==='15955'&&c.domain==='careers.in.ncs-i.com'&&c.paginationHowMuch==='10'&&c.sortBasedOnConfigCriteria==='modifiedDate','Native list tenant/pagination changed')
 need(sha(JSON.stringify(canonical(c)))==='85530c85fac4936a6eeb7eefd6aa3a6610fec866ba313244f7d834deb1f2bbd3','Reviewed unfiltered native search configuration changed')
 need(same(Object.keys(value).sort(),['code','data','exception','message','type','webserviceAPIResponseCode'])&&value.message===null&&value.type===null&&value.webserviceAPIResponseCode===null,'Unreviewed native list envelope carrier')
 need(same(Object.keys(p).sort(),['bucketsData','campaignInfo','data','facetedSearchConfig','facets','hasMoreData','totalCount'])&&same(p.bucketsData,[])&&same(p.campaignInfo,{})&&same(p.facets,{Location:p.totalCount?[{doc_count:p.totalCount,key:LOCATION}]:[]}), 'Native location facet or unreviewed scope carrier changed')
 for(const row of p.data)need(object(row)&&/^[1-9]\d*$/.test(row._id||'')&&object(row._source),'Native list identity carrier changed')
 return p
}
function listingIssues(row){
 const s=row._source,issues=[];reviewedFields(s,'listing',issues)
 for(const[k,v]of Object.entries(row))if(!['_index','_type','_source','_id','sort','_score'].includes(k)&&nonempty(v))issues.push('listingRow.'+k+':unreviewed-carrier')
 if(!Number.isSafeInteger(s.id)||String(s.id)!==row._id||!Number.isSafeInteger(s.jobCode)||s.jobCode<=0||typeof s.jobTitle!=='string'||!clean(s.jobTitle)||typeof s.jobUrl!=='string'||!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(s.jobUrl))issues.push('listing:invalid-native-identity')
 if(s.companyId!==15955||(nonempty(s.careerSiteUrl)&&s.careerSiteUrl!=='careers.in.ncs-i.com'))issues.push('listing:tenant-or-authority-changed')
 // The public NCS India careers board renders open roles with visibility L, including requisition 1223423.
 if(s.status!==1||s.displayStatus!=='Open'||s.requisitionStatus!=='A'||s.privateJobShare!=='N'||!['E','L','N','R'].includes(s.jobVisibiltyLevel))issues.push('listing:public-status-changed')
 const locations=s.jobLocationRecord
 if(nonempty(locations)&&(!Array.isArray(locations)||locations.length!==1||locations.some(l=>!object(l)||l.jobId!==s.id||l.companyId!==15955||l.country!=='India'||l.city!=='Pune'||l.state!=='Maharashtra'||l.location!==LOCATION||l.formattedLocation!==LOCATION||!Number.isSafeInteger(l.id))))issues.push('listing:structured-worksite-unproven-or-multiple')
 countryAndAuthority(s,'listing',issues)
 return issues
}
function countryAndAuthority(value,path,issues){
 if(Array.isArray(value)){for(const[i,v]of value.entries())countryAndAuthority(v,path+'['+i+']',issues);return}
 if(!object(value))return
 for(const[k,v]of Object.entries(value)){
  const here=path+'.'+k
  if(k==='companyId'&&v!==15955)issues.push(here+':cross-tenant')
  if(/^(?:country|countryCode|addressCountry)$/i.test(k)&&nonempty(v)&&!(path.startsWith('listing.jobLocationRecord[')&&k==='country'&&v==='India'))issues.push(here+':unreviewed-or-contradictory-country')
  if(/^(?:address|addressRegion|addressLocality)$/i.test(k)&&nonempty(v))issues.push(here+':unreviewed-address')
  if(['officeLocation','officeLocationId','officeLocationIds','geoLocation','SrLocation','srLocation','srLocation','SRLocation','companyName','domain','domainUrl','careerUrl','careersiteRedirectionUrl'].includes(k)&&nonempty(v))issues.push(here+':unreviewed-worksite-or-authority')
  if(k==='careerSiteUrl'&&nonempty(v)&&!(path==='listing'&&v==='careers.in.ncs-i.com'))issues.push(here+':unreviewed-careers-authority')
  if(['location','formattedLocation','locationDisplayForManageJobs','locationSeparatedbySlash','locAgg'].includes(k)&&nonempty(v)&&v!==LOCATION)issues.push(here+':worksite-changed')
  if(k==='city'&&nonempty(v)&&!(path.startsWith('listing.jobLocationRecord[')&&v==='Pune'))issues.push(here+':unreviewed-city')
  if(k==='state'&&nonempty(v)&&!(path.startsWith('listing.jobLocationRecord[')&&v==='Maharashtra'))issues.push(here+':unreviewed-region')
  // Advertised criteria strings may mention other countries in a reporting
  // relationship; they are retained criteria, never workplace inference.
  countryAndAuthority(v,here,issues)
 }
}
function listingDepartmentMatches(listing, detail) {
 if (listing.departmentName === detail.departmentName) return true
 // A listing can display the all-departments label while retaining its assigned department fields.
 return listing.departmentName === 'All Departments' && Number.isSafeInteger(listing.departmentId) && listing.departmentId > 0
  && nonempty(clean(detail.departmentName)) && listing.DepartmentName === detail.departmentName
  && nonempty(clean(listing.deptFullCode)) && listing.deptFullCode === detail.department?.departmentFullcode
}
function qualify(row,detail,custom,now){
 const s=row._source,issues=listingIssues(row);reviewedFields(detail,'detail',issues);countryAndAuthority(detail,'detail',issues)
 if(!object(detail)||detail.id!==s.id||detail.jobCode!==s.jobCode||detail.jobUrl!==s.jobUrl||detail.jobTitle!==s.jobTitle||detail.companyId!==15955||detail.referenceNumber!==s.referenceNumber)issues.push('detail:identity-or-tenant-contradiction')
 if(detail.status!==1||detail.status!==s.status||detail.privateJobShare!=='N'||detail.jobVisibiltyLevel!==s.jobVisibiltyLevel)issues.push('detail:public-status-contradiction')
 if(detail.companyName!==null||detail.department?.companyId!==15955||detail.departmentId!==detail.department?.id||detail.departmentName!==detail.department?.departmentName||detail.departmentId!==s.departmentId||!listingDepartmentMatches(s,detail))issues.push('detail:employer-or-department-contradiction')
 if(detail.location!==LOCATION||s.location!==LOCATION||detail.location!==s.location||detail.locationDisplayForManageJobs!==LOCATION||detail.locationSeparatedbySlash!==LOCATION)issues.push('detail:exact-published-India-worksite-unproven')
 const structured=s.jobLocationRecord
 if(nonempty(structured)&&(!Array.isArray(structured)||structured.length!==1||structured.some(l=>!object(l)||l.jobId!==s.id||l.companyId!==15955||l.country!=='India'||l.city!=='Pune'||l.state!=='Maharashtra'||l.location!==LOCATION||l.formattedLocation!==LOCATION||!Number.isSafeInteger(l.id))))issues.push('listing:structured-worksite-unproven-or-multiple')
 const config=detail.jobConfigurationData
 if(!object(config)||typeof detail.longDescription!=='string'||!extractActiveDescription(detail.longDescription)||extractActiveDescription(detail.longDescription).length<30||config.Description!==detail.longDescription||typeof detail.role!=='string'||(nonempty(detail.role)&&config.Role!==detail.role)||typeof detail.skillSet!=='string'||!clean(detail.skillSet)||!/^\d+$/.test(detail.minYrsOfExperience)||!(detail.maxYrsOfExperience===''||/^\d+$/.test(detail.maxYrsOfExperience))||(detail.maxYrsOfExperience!==''&&Number(detail.minYrsOfExperience)>Number(detail.maxYrsOfExperience)))issues.push('detail:full-advertised-criteria-unproven')
 if(object(config)){
  for(const[k,v]of Object.entries(config))if(typeof v!=='string'||(/country|address|employer|company|(?:^|_)url/i.test(k)&&nonempty(v)))issues.push('detail.jobConfigurationData.'+k+':unreviewed-criteria-carrier')
  if(config.Location!==LOCATION||config.Department!==detail.departmentName||config['Skills Required']!==detail.skillSet||(nonempty(detail.designation)&&config.Designation!==detail.designation)||(nonempty(detail.positionsReq)&&config['Open Positions']!==detail.positionsReq)||(nonempty(config.Designation)&&config.Designation!==detail.designation)||(nonempty(config['Open Positions'])&&config['Open Positions']!==detail.positionsReq))issues.push('detail:advertised-criteria-contradiction')
  const experience=detail.maxYrsOfExperience===''?'Above '+detail.minYrsOfExperience+' years':detail.minYrsOfExperience==='0'?'Up to '+detail.maxYrsOfExperience+' years':detail.minYrsOfExperience+' to '+detail.maxYrsOfExperience+' years'
  if(config['Years Of Exp']!==experience||detail.minYrsOfExperience!==s.minYrsOfExperience||detail.maxYrsOfExperience!==s.maxYrsOfExperience||detail.skillSet!==s.skillSet||detail.designation!==s.designation)issues.push('detail:list-detail-criteria-contradiction')
 }
 const created=detail.createdDate
 if(!Number.isSafeInteger(created)||created<946684800000||created>Date.parse(now)||s.createdDate!==created||config?.['Posted On']!==String(created)||detail.createDate!==s.createDate||detail.isModifiedDateConfiguredForCareerSiteView!==false||detail.modifiedDateConfiguredForCareerSiteView!==false)issues.push('detail:publication-calendar-unproven')
 else{const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],d=new Date(created),label=String(d.getUTCDate()).padStart(2,'0')+'-'+months[d.getUTCMonth()]+'-'+d.getUTCFullYear();if(detail.createDate!==label)issues.push('detail:publication-calendar-contradiction')}
 if(detail.startDate!==null||detail.endtDate!==null)issues.push('detail:unreviewed-calendar-or-expiry')
 if(custom?.responseStatus!=='SUCCESS'||custom.responseCode!==200||!object(custom.reponseObject?.customDetails)||!same(Object.keys(custom).sort(),['reponseObject','responseCode','responseStatus'])||!same(Object.keys(custom.reponseObject??{}),['customDetails']))issues.push('detail:custom-criteria-renderability-unproven')
 else for(const[k,v]of Object.entries(custom.reponseObject.customDetails))if(typeof v!=='string'||(/country|address|employer|company|(?:^|_)url/i.test(k)&&nonempty(v)))issues.push('customDetails.'+k+':unreviewed-criteria-carrier')
 return [...new Set(issues)]
}

function partialAccessDenial(error, rows) {
 const requestUrl = error?.cause?.requestUrl
 if (error?.failureKind !== 'blocked_or_access_denied' || !deniedStatuses.has(error.httpStatus) ||
  typeof requestUrl !== 'string' || !requestUrl.startsWith(API) || !rows.some(hasReconciledRole)) return null
 return {kind: error.failureKind, status: error.httpStatus, requestUrl}
}

export function createNcsPublicApiPacer(intervalMs, { signal, checkAccess }) {
 let nextRead = 0
 let queue = Promise.resolve()
 return () => {
  const slot = queue.then(async () => {
   signal.throwIfAborted()
   checkAccess()
   const remaining = Math.ceil(nextRead - performance.now())
   if (remaining > 0) await delay(remaining, undefined, { signal })
   signal.throwIfAborted()
   checkAccess()
   nextRead = performance.now() + intervalMs
  })
  queue = slot.catch(() => {})
  return slot
 }
}

export async function reconcileNCSRoleBatches(rows, readDetails, {now, signal}) {
 for (let index = 0; index < rows.length; index += ROLE_BATCH_SIZE) {
  signal?.throwIfAborted()
  const results = await Promise.allSettled(rows.slice(index, index + ROLE_BATCH_SIZE).map(async observation => {
   if (observation.qualificationIssues.length) return
   const opening = await readDetails(observation.nativeOpeningRow)
   Object.assign(observation, {
    nativeOpeningRecord: opening.detail, nativeOpeningCustomCriteria: opening.custom,
    qualificationIssues: qualify(observation.nativeOpeningRow, opening.detail, opening.custom, now),
   })
   const closing = await readDetails(observation.nativeOpeningRow)
   Object.assign(observation, {nativeClosingRecord: closing.detail, nativeClosingCustomCriteria: closing.custom})
   need(same(opening, closing) && same(observation.qualificationIssues,
    qualify(observation.nativeOpeningRow, closing.detail, closing.custom, now)), 'Native full role/custom criteria changed during closing')
   observation.roleDetailsReconciled = true
  }))
  signal?.throwIfAborted()
  const failures = results.filter(result => result.status === 'rejected')
  const failure = failures.find(result => result.reason?.failureKind !== 'blocked_or_access_denied') ?? failures[0]
  if (failure) {
   const interruption = partialAccessDenial(failure.reason, rows)
   if (interruption) return interruption
   throw failure.reason
  }
 }
 return null
}

export async function runNCSNative(options={}){
 need(options.maxJobs==null,'Native truncation is not permitted')
 const now=typeof options.now==='function'?options.now():options.now??new Date().toISOString(),timeoutMs=options.timeoutMs??NCS_COLLECTION_TIMEOUT_MS
 const publicApiIntervalMs=options.publicApiIntervalMs??DEFAULT_PUBLIC_API_INTERVAL_MS
 need(Number.isFinite(Date.parse(now))&&Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=NCS_COLLECTION_TIMEOUT_MS,
  'Invalid bounded clock/deadline')
 need(Number.isInteger(publicApiIntervalMs)&&publicApiIntervalMs>=0&&publicApiIntervalMs<=15000,'Invalid public API request interval')
 const aggregate=new AbortController(),timer=setTimeout(()=>aggregate.abort(Error('NCS aggregate request deadline exceeded')),timeoutMs),signal=options.signal?AbortSignal.any([options.signal,aggregate.signal]):aggregate.signal,fetchImpl=options.fetchImpl??globalThis.fetch,receipts=[],observations=[];let decodedBytes=0, accessDenial
 const pacePublicApiRead = createNcsPublicApiPacer(publicApiIntervalMs, { signal, checkAccess() { if (accessDenial) throw accessDenial } })
 async function read(url,type='html',parameters=null){
  signal.throwIfAborted()
  if (accessDenial) throw accessDenial
  if (url.startsWith(API)) await pacePublicApiRead()
  signal.throwIfAborted()
  if (accessDenial) throw accessDenial
  need(receipts.length<MAX_NATIVE_READS,'Native request bound exceeded')
  const controller=new AbortController(),readTimer=setTimeout(()=>controller.abort(Error('NCS native request deadline exceeded')),15000),requestSignal=AbortSignal.any([signal,controller.signal]);let response,reader,abortListener,httpFailure,disposed=false
  let body,headers={'User-Agent':USER_AGENT,Accept:type==='json'?'application/json':type==='script'?'application/javascript':'text/html'}
  if(parameters){if(url===API+'jobs/search'){body=new FormData;for(const[k,v]of Object.entries(parameters))body.append(k,object(v)?JSON.stringify(v):v)}else{body=JSON.stringify(parameters);headers['Content-Type']='application/json'}}
  const receipt={requestedURL:url,method:parameters?'POST':'GET',requestParameters:parameters?clone(parameters):null,startedAt:new Date().toISOString()};receipts.push(receipt)
  const bounded=async operation=>{requestSignal.throwIfAborted();let listener;try{return await Promise.race([Promise.resolve().then(()=>{requestSignal.throwIfAborted();return operation()}),new Promise((_,reject)=>{listener=()=>reject(requestSignal.reason);requestSignal.addEventListener('abort',listener,{once:true})})])}finally{requestSignal.removeEventListener('abort',listener);requestSignal.throwIfAborted()}}
  const dispose=reason=>{if(!response||disposed)return;disposed=true;try{void(reader?reader.cancel(reason):response.body?.cancel(reason))?.catch(()=>{})}catch{}}
  try{
   await bounded(async () => {
    if (accessDenial) throw accessDenial
    response = await fetchImpl(url, {
     method: receipt.method, ...(body ? {body} : {}), headers, credentials: 'omit', redirect: 'manual', signal: requestSignal,
    })
    if (requestSignal.aborted) {
     dispose(requestSignal.reason)
     requestSignal.throwIfAborted()
    }
    abortListener = () => dispose(requestSignal.reason)
    requestSignal.addEventListener('abort', abortListener, {once: true})
    Object.assign(receipt, {status: response.status, finalURL: response.url, contentType: response.headers.get('content-type')})
    if (response.status !== 200) {
     const denied = deniedStatuses.has(response.status)
     const isOriginalDenial = denied && response.url === url
     httpFailure = Object.assign(Error('NCS native HTTP ' + response.status), {
      status: response.status, httpStatus: response.status, cause: {status: response.status, requestUrl: url},
      ...(denied && {abortRetries: true, softFailure: isOriginalDenial, upstreamOutage: isOriginalDenial,
       failureKind: isOriginalDenial ? 'blocked_or_access_denied' : 'parser_or_contract_error'}),
     })
     if (denied) accessDenial ??= httpFailure
    }
   })
   need(response.body,'Missing native response body');reader=response.body.getReader();const chunks=[];let length=0
   for(;;){const part=await bounded(()=>reader.read());if(part.done)break;length+=part.value.byteLength;decodedBytes+=part.value.byteLength;need(length<=4000000&&decodedBytes<=MAX_AGGREGATE_BYTES,'Native body over bound');chunks.push(Buffer.from(part.value))}
   const bytes=Buffer.concat(chunks);Object.assign(receipt,{bodyBytes:bytes.length,bodySHA256:sha(bytes),bodyBase64:bytes.toString('base64'),completedAt:new Date().toISOString()});if(httpFailure)throw httpFailure
   need(response.url===url,'Native final URL/authority changed');need((type==='json'?/^application\/json(?:\s*;|$)/i:type==='script'?/^(?:application|text)\/javascript(?:\s*;|$)/i:/^text\/html(?:\s*;|$)/i).test(receipt.contentType||''),'Native response representation changed')
   const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);return type==='json'?JSON.parse(text):text
  }catch(error){signal.throwIfAborted();if(httpFailure&&error!==httpFailure){receipt.bodyReadComplete=false;httpFailure.responseBodyError=error;throw httpFailure}requestSignal.throwIfAborted();throw error}
  finally{clearTimeout(readTimer);requestSignal.removeEventListener('abort',abortListener);dispose(requestSignal.aborted?requestSignal.reason:undefined);try{reader?.releaseLock()}catch{};signal.throwIfAborted()}
 }
 async function authority(){corporate(await read(CAREERS),CAREERS);corporate(await read(INDIA_HOME),INDIA_HOME);const roles=corporate(await read(INDIA_CAREERS),INDIA_CAREERS);portal(await read(PORTAL+'jobslist'));need(sha(await read(CLIENT,'script'))===CLIENT_SHA,'Reviewed native client contract changed');return {roles,configuration:companyConfiguration(await read(CONFIG,'json'))}}
 async function listing(){const pages=[],rows=[];let total=null;for(let offset=0;offset===0||offset<total;offset+=PAGE_SIZE){const p=page(await read(API+'jobs/search','json',{filterCri:{paginationStartNo:offset,selectedCall:'sort',sortCriteria:{name:'modifiedDate',isAscending:false},anyOfTheseWords:''},domain:'careers.in.ncs-i.com',companyId:'MTU5NTU='}));if(total===null)total=p.totalCount;need(p.totalCount===total&&p.data.length===Math.min(PAGE_SIZE,total-offset)&&p.hasMoreData===(offset+p.data.length<total),'Native page count/continuation changed');pages.push(p);rows.push(...p.data)}need(new Set(rows.map(r=>r._id)).size===rows.length&&rows.length===total,'Duplicate/incomplete native enumeration');return {pages,rows,total}}
 async function detail(row){const parameters={jobUrl:row._source.jobUrl,externalSource:'CareerSite',campusUrl:'empty',companyId:'15955',jobId:row._source.id};return {detail:await read(API+'jobs-service/v1/jobs/careersite','json',parameters),custom:await read(API+'requisition_service/getReqFieldsForCareersSite/'+row._source.id+'/15955','json')}}
 try{
  const openingAuthority=await authority(),opening=await listing()
  for(const row of opening.rows)observations.push({id:row._id,nativeOpeningRow:clone(row),qualificationIssues:listingIssues(row),structuredCountryMissing:!nonempty(row._source.jobLocationRecord),sourceScopeComplete:false,lifecycleCleanupAllowed:false})
  let closing = null, closingAuthority = null
  let interruption = await reconcileNCSRoleBatches(observations, detail, {now, signal})
  if (!interruption) {
   try {
    closing = await listing()
    need(same(opening, closing), 'Whole native opening/closing board changed')
    const closingRows = new Map(closing.rows.map(row => [row._id, row]))
    for (const row of observations) row.nativeClosingRow = clone(closingRows.get(row.id))
    closingAuthority = await authority()
    need(same(openingAuthority, closingAuthority), 'Corporate/native binding changed during closing')
   } catch (error) {
    signal.throwIfAborted()
    interruption = partialAccessDenial(error, observations)
    if (!interruption) throw error
   }
  }
  if (interruption) {
   for (const row of observations) {
    if (!row.roleDetailsReconciled && !row.qualificationIssues.length) row.qualificationIssues.push('detail:verification-interrupted-by-access-denial')
   }
  }
  signal.throwIfAborted()
  const wholeBoardClosingReconciled = Boolean(closing && closingAuthority)
  const verifiedRoles = observations.filter(hasReconciledRole)
  const inventory = ncsIndiaInventoryEvidence({ advertisedPostings: opening.total, verifiedPostings: verifiedRoles.length,
    closingReconciled: wholeBoardClosingReconciled && !interruption, featuredPostings: openingAuthority.roles.length })
  const jobs = verifiedRoles.map(row => {
    const detail = row.nativeOpeningRecord
    const custom = row.nativeOpeningCustomCriteria.reponseObject.customDetails
    const url = roleURL(detail)
    const datePosted = day(detail.createdDate)
    const description = [
      ...Object.entries(detail.jobConfigurationData).map(([label, value]) =>
        '<section><h2>' + escapeHTML(label) + '</h2>' +
        (label === 'Description' || label === 'Role' ? value : '<p>' + escapeHTML(value) + '</p>') + '</section>'),
      ...Object.entries(custom).map(([label, value]) =>
        '<section><h2>' + escapeHTML(label) + '</h2><p>' + escapeHTML(value) + '</p></section>'),
    ].join('\n')
    return {
      jobId: row.id, title: detail.jobTitle, companyName: 'NCS', company: 'NCS', source: 'ncs',
      companyDomain: 'ncs.co', companyCareerPage: INDIA_CAREERS, atsPlatform: 'zwayam',
      country: 'India', location: LOCATION, jobUrl: url, url, sourceUrl: url, link: url, applyUrl: url,
      datePosted, postedDate: datePosted, sourceDescription: description, description, jobDescription: description,
      experienceRequired: detail.jobConfigurationData['Years Of Exp'],
      sourceExperienceRequired: detail.jobConfigurationData['Years Of Exp'],
      nativeSourceRecord: clone(detail), nativeClosingSourceRecord: clone(row.nativeClosingRecord),
      nativeListingRecord: clone(row.nativeOpeningRow), nativeCustomCriteria: clone(row.nativeOpeningCustomCriteria),
      nativeClosingCustomCriteria: clone(row.nativeClosingCustomCriteria), nativeLegalHiringOrganization: null,
      nativePortalCompanyName: 'NCSi', nativeDepartmentName: detail.departmentName,
      structuredCountryMissing: row.structuredCountryMissing, sourceDetailComplete: true, sourceScopeComplete: false,
      sourceListingComplete: inventory.listingComplete, lifecycleCleanupAllowed: false, applicationVisited: false, acceptingApplicationsVerified: false,
      nativeNCSEvidence: {
        exactPublishedIndiaLocation: LOCATION, fullCriteriaPreserved: true, wholeBoardClosingReconciled,
        fullRoleAndCustomCriteriaClosingReconciled: true, publicationFromNativeCreatedDate: true, nativeCreatedDate: detail.createdDate,
        ...(row.nativeOpeningRow._source.departmentName !== detail.departmentName && { listingDepartmentLabelReconciled: true }),
        legalEmployerUnknown: true, companyGlobalTotal: null, companyIndiaTotal: null,
      },
    }
  })
  attachInventoryEvidence(jobs,{...inventory,surface:INDIA_CAREERS,firstParty:true,pagesFetched:receipts.length,verifiedAt:now,
   lifecycleCleanupAllowed:false,reason:inventory.listingComplete
    ? 'Both reads of the configured NCS India board verified its advertised roster and role details.'
    : interruption ? 'The verified role pairs were retained after the public ATS denied a later read.'
      : 'Complete NCS India board inventory is unverified for this result.'})
  const summary={source:'ncs',recordKind:'vacancy-rows',observedRecordCount:observations.length,observedVacancyCount:observations.length,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null};attachSourceObservationEvidence(jobs,summary)
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{...summary,observations,heldNativeRows:observations.filter(o=>o.qualificationIssues.length),nativeOpeningListing:opening,nativeClosingListing:closing,nativeOpeningAuthority:openingAuthority,nativeClosingAuthority:closingAuthority,observedNativeBoardTotal:opening.total,wholeObservedNativeBoardClosingReconciled:wholeBoardClosingReconciled,configuredIndiaBoardComplete:inventory.listingComplete,interruption,originalResponses:receipts,companyScopeComplete:false,lifecycleCleanupAllowed:false,legalEmployerUnknown:true,applicationInteractions:0,acceptingApplicationsVerified:false,readLimits:{aggregateMs:timeoutMs,perReadMs:15000,publicApiIntervalMs,maximumReads:MAX_NATIVE_READS,maximumNativeRows:MAX_NATIVE_ROWS,maximumAggregateBytes:MAX_AGGREGATE_BYTES,decodedBytes,deterministicBatchWidth:ROLE_BATCH_SIZE},routeEvidence:{corporateIndia:INDIA_CAREERS,declaredPortal:PORTAL+'jobslist',tenant:15955,reviewedClientURL:CLIENT,reviewedClientSHA256:CLIENT_SHA,createdDateMeaning:'actual-own-renderer-posted-age',legalEmployer:null,departmentNamesAreNotEmployerAliases:true}},configurable:true});return jobs
 }catch(error){signal.throwIfAborted();if(error&&typeof error==='object')try{Object.defineProperty(error,'recruitmentObservations',{value:{source:'ncs',receipts,observations,sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null},configurable:true,enumerable:true})}catch{};throw error}finally{clearTimeout(timer)}
}
const escapeHTML=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
