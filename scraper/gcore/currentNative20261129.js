import {createHash} from 'node:crypto'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {verifyCurrentPublisher} from './currentPublisher.js'

const API='https://api.smartrecruiters.com/v1/companies/Gcore/postings',CAREERS='https://gcore.com/careers'
const norm=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const modelSHA=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')

// This current public client declares the API, not the historical external
// board. Observe only its exact read graph; no canonical vacancy can be
// qualified while its UI/board/criteria/application/company scope is unknown.
export async function collectCurrentNativeObservations({publisherProof,textReader,pageReader,jsonReader,guarded,lifecycle,onAudit,
 verifyNavigation,nativeCountry,mountedNativeCountryEvidence,assertUrls,publicReference,failure}){
 const check=(ok,message)=>{if(!ok)throw Object.assign(failure('current anonymous native '+message),{sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
 check(publisherProof.opening.nativeObservationOnly===true&&publisherProof.opening.nativeBoardDeclared===false
  &&publisherProof.opening.declaredAPI===API&&publisherProof.opening.declaredLimit===100,'public read binding changed')
 const read=url=>guarded(()=>jsonReader(url,{signal:lifecycle,nativeLanguage:'en'}))
 const validateListing=payload=>{
  check(payload&&typeof payload==='object'&&!Array.isArray(payload)&&!payload.error&&payload.success!==false
   &&(!Array.isArray(payload.errors)||payload.errors.length===0),'listing response failed')
  check(payload.offset===0&&payload.limit===100&&Number.isSafeInteger(payload.totalFound)&&payload.totalFound>=0&&payload.totalFound<=100
   &&Array.isArray(payload.content)&&payload.content.length===payload.totalFound,'listing is not the complete bounded native cohort')
  const ids=new Set()
  for(const row of payload.content){
   check(row&&typeof row==='object'&&/^\d+$/.test(row.id||'')&&!ids.has(row.id)&&row.company?.identifier==='Gcore'&&row.company?.name==='Gcore'
    &&norm(row.name)&&norm(row.refNumber)&&row.ref===API+'/'+row.id,'listing company/role/ref identity changed')
   assertUrls(row);ids.add(row.id)
  }
  return payload
 }
 const opening=validateListing(await read(API+'?limit=100')),details=[]
 for(const row of opening.content){
  const detail=await read(row.ref)
  check(detail&&typeof detail==='object'&&!Array.isArray(detail)&&!detail.error&&detail.success!==false
   &&(!Array.isArray(detail.errors)||detail.errors.length===0),'detail response failed')
  check(detail.id===row.id&&detail.company?.identifier==='Gcore'&&detail.company?.name==='Gcore'
   &&norm(detail.name)===norm(row.name)&&detail.refNumber===row.refNumber,'detail company/title/role identity mismatch')
  assertUrls(detail)
  check(publicReference(detail.postingUrl,row.id)&&publicReference(detail.applyUrl,row.id),'detail native URL identity unavailable')
  for(const field of['country','city','region','fullLocation','address','remote','hybrid'])if(row.location?.[field]!=null&&detail.location?.[field]!=null)
   check(norm(String(row.location[field]))===norm(String(detail.location[field])),'detail country/location identity mismatch')
  details.push(structuredClone(detail))
 }
 const closing=validateListing(await read(API+'?limit=100'))
 check(modelSHA(opening)===modelSHA(closing),'closing complete native cohort changed')
 const closingOfficial=await guarded(()=>textReader(CAREERS,{signal:lifecycle}))
 publisherProof.closing=await guarded(()=>verifyCurrentPublisher({official:closingOfficial,readPage:url=>guarded(()=>pageReader(url,{signal:lifecycle})),verifyNavigation}))
 check(publisherProof.closing.nativeObservationOnly===true&&publisherProof.closing.nativeBoardDeclared===false
  &&publisherProof.closing.deploymentMain===publisherProof.opening.deploymentMain
  &&publisherProof.closing.currentUIInventoryQualified===publisherProof.opening.currentUIInventoryQualified,'closing current deployment tuple changed')
 const currentUIInventoryQualified=publisherProof.opening.currentUIInventoryQualified===true
 const records=opening.content.map((row,index)=>{
  const detail=details[index]
  const countryReader=currentUIInventoryQualified?mountedNativeCountryEvidence:nativeCountry
  const listingCountry=countryReader(row),detailCountry=countryReader(detail)
  const match=listingCountry&&modelSHA(listingCountry)===modelSHA(detailCountry)?listingCountry:null
  const countryCode=currentUIInventoryQualified?match?.primary??null:match
  return{nativeId:row.id,title:row.name,nativeCountryCode:countryCode,sourceCountryScopeUnresolved:countryCode===null,
   ...(currentUIInventoryQualified&&match?{nativeCountryCodes:match.countries,nativeRenderedCountryCodes:match.rendered}:{}),
   nativeChannelIdentityBound:true,sourceUIIdentityQualified:false,sourceEmployerQualified:false,sourceDetailComplete:false,
   sourceRenderedCriteriaComplete:false,sourceAvailabilityVerified:false,sourceApplicationQualificationComplete:false,
   sourceScopeComplete:false,lifecycleCleanupAllowed:false,sourceNativeListingRecord:structuredClone(row),sourceNativeDetailRecord:structuredClone(detail)}
 })
 const publicRecords=opening.content.filter((row,index)=>row.visibility==='PUBLIC'&&(details[index].visibility==null||details[index].visibility==='PUBLIC')).length
 const hasIndia=record=>record.nativeCountryCode==='IN'||record.nativeCountryCodes?.includes('IN')
 const configuredIndiaEmpty=currentUIInventoryQualified&&publicRecords===records.length
  &&records.every(record=>record.nativeCountryCodes?.length&&!hasIndia(record))
 const evidence=Object.freeze({source:'gcore',observedNativeRecords:opening.content.length,observedPublicRecords:publicRecords,
  explicitIndiaRecords:records.filter(hasIndia).length,unknownCountryRecords:records.filter(r=>r.nativeCountryCode===null).length,
  nativeEnumerationComplete:true,nativeEnumerationScope:'only-the-current-bounded-anonymous-api-channel',nativeBoardRead:false,boardIdsMatchApi:null,
  currentUIInventoryQualified,criteriaQualificationComplete:false,applicationQualificationComplete:false,employerQualificationComplete:false,
  sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null,
  verifiedEmpty:configuredIndiaEmpty&&publicRecords===0,configuredIndiaEmpty,
  publisherJavaScriptExecuted:false,applicationActions:0,records,currentPublisherProof:publisherProof,
  rawOpeningNativePayload:structuredClone(opening),rawClosingNativePayload:structuredClone(closing),
  rawNativeListingRecords:structuredClone(opening.content),rawNativeDetailRecords:details,rawClosingNativeListingRecords:structuredClone(closing.content),
  reasons:configuredIndiaEmpty?['The current Open positions widget reconciles its complete public roles with explicit non-India countries. Wider vacancy totals remain unknown.']:
   ['current-native-client-declares-api-not-legacy-board','native-api-cohort-is-not-company-or-india-inventory',
    'current-board-ui-rendered-criteria-employer-availability-application-company-scopes-unqualified','all-canonical-job-output-withheld-even-for-native-india-observations']})
 const jobs=[]
 attachSourceObservationEvidence(jobs,{source:'gcore',recordKind:publicRecords===opening.content.length?'vacancy-rows':'mixed',observedRecordCount:opening.content.length,observedVacancyCount:publicRecords,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence})
 if(onAudit)await guarded(()=>onAudit(structuredClone(evidence)))
 attachInventoryEvidence(jobs,{status:configuredIndiaEmpty?(publicRecords?'complete-inventory':'verified-empty'):'discovery-only',
  surface:configuredIndiaEmpty?publisherProof.opening.surface:API,firstParty:true,listingComplete:configuredIndiaEmpty,lifecycleCleanupAllowed:false,
  pagesFetched:configuredIndiaEmpty?opening.content.length+6+publisherProof.opening.resources.length+publisherProof.closing.resources.length:2,
  reportedTotal:configuredIndiaEmpty?publicRecords:null,indiaFacetCount:configuredIndiaEmpty?0:null,
  verifiedAt:configuredIndiaEmpty?new Date().toISOString():null,reason:evidence.reasons.join(';')})
 return{jobs,evidence}
}
