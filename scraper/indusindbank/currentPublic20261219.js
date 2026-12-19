import {isDeepStrictEqual} from 'node:util'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need} from './currentRead20261219.js'
import {HOME,CAREERS,BOARD,CLIENT,API,QUERY,authority,listingClient,listing,detail} from './currentFacts20261219.js'
export async function runCurrentPublic(options={},started=performance.now()){
 options.signal?.throwIfAborted();for(const field of['maxJobs','maxPages','maxDetails'])if(options[field]!=null)need(Number.isSafeInteger(options[field])&&options[field]>=0&&options[field]<=500,'invalid caller '+field+' bound')
 const reader=createCurrentReader(options,started);let opening=null,closing=null,at=null
 const finish=async()=>{const jobs=[],nativeRecords=opening?.records??[],audit={source:'indusindbank',observedAt:at,recordKind:'vacancy-rows',observedRecordCount:nativeRecords.length,observedVacancyCount:nativeRecords.length,nativeRecords,openingFacets:opening?.originalFacets??null,closingRecords:closing?.records.map(x=>x.originalRecord)??null,openingClosingNativeMembershipMatch:Boolean(opening&&closing&&isDeepStrictEqual(opening.records.map(x=>x.originalRecord),closing.records.map(x=>x.originalRecord))),sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,countryScopeComplete:false,publicInventoryComplete:false,fullOriginalCriteriaQualified:false,sourceScopeHolds:['browser-and-external-programme-execution-unqualified','linked-original-criteria-and-explicit-work-country-unqualified'],applicationsSubmitted:false,publisherProgramsExecuted:false,originalResponses:reader.receipts}
  attachSourceObservationEvidence(jobs,{source:'indusindbank',recordKind:'vacancy-rows',observedRecordCount:nativeRecords.length,observedVacancyCount:nativeRecords.length,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null});Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});if(options.onAudit)await reader.callback(options.onAudit,structuredClone(audit));reader.check();return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:BOARD,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:reader.receipts.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:at,reason:nativeRecords.length?'native-vacancy-observations-retained-with-unresolved-public-routes-country-and-full-criteria':'caller-bound-no-native-empty-proof'})}
 try{at=await reader.callback(()=>typeof options.now==='function'?options.now():options.now??new Date().toISOString());need(typeof at==='string'&&Number.isFinite(Date.parse(at)),'invalid observation clock');if(options.maxJobs===0||options.maxPages===0)return await finish();for(const url of[HOME,CAREERS,BOARD,CLIENT])reader.allow(url);reader.allow(API,QUERY)
  async function phase(name){authority((await reader.read(HOME,{phase:name})).text,'home');authority((await reader.read(CAREERS,{phase:name})).text,'careers');authority((await reader.read(BOARD,{phase:name})).text,'board');listingClient((await reader.read(CLIENT,{phase:name,kind:'javascript'})).text);return listing((await reader.read(API,{phase:name,kind:'json',request:QUERY})).text)}
  opening=await phase('opening');let count=0
  for(const row of opening.records){
   reader.check();if(!row.detailURL)continue
   if(count++>=(options.maxDetails??500)){row.heldReasons.push('caller-detail-cap');continue}
   reader.allow(row.detailURL);const packet=await reader.read(row.detailURL,{phase:'opening-detail'})
   try{row.detail=detail(packet.text,row)}catch(error){
    reader.check();if(error?.failureKind!=='parser_or_contract_error')throw error
    row.heldReasons.push('own-role-detail-unreconciled')
    row.unqualifiedDetail={url:row.detailURL,originalHTMLSHA256:packet.sha256,qualificationError:error.message,fullOriginalCriteriaQualified:false,country:null}
    continue
   }
   if(row.detail.nativeVisibleServerErrors.length)row.heldReasons.push('native-role-server-error')
   row.heldReasons.push('linked-criteria-document-unread')
  }
  closing=await phase('closing');reader.check();return await finish()
 }catch(error){options.signal?.throwIfAborted();if(!reader.isObservedHTTPError(error))reader.check();if(error&&typeof error==='object')Object.defineProperty(error,'nativeCollectionEvidence',{value:{source:'indusindbank',nativeRecords:opening?.records??[],closingRecords:closing?.records??null,originalResponses:reader.receipts,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false},configurable:true});throw error}finally{reader.close()}
}
