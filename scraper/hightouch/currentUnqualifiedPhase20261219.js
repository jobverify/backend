import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'

// This changes only the disposition/evidence of the known Flight address hold.
// The native parser still rejects it; no row, country or closing proof is added.
export function retainUnknownAddressHold(error,{phase,primary,ownRoles,ownHandoff,board,feedBody,observations,receipts}){
 if(primary.state.kind!=='flight'||error?.nativeContradiction!==true||error.message!=='Current published role: original primary address wrapper absent')return error
 const model=readLiteralModel(feedBody.text).value
 const missing=model.jobs.filter(record=>record.isListed===true&&(record.address?.postalAddress??record.address)==null)
 if(!missing.length)return error
 const originalModel=structuredClone(model)
 const evidence={
  source:'hightouch',phase,qualificationHold:'listed-native-primary-address-absent',
  nativeCurrentPhaseModel:originalModel,
  nativeOpeningInventory:phase==='opening'?structuredClone(model.jobs):structuredClone(observations[0]?.model.jobs??null),
  nativeClosingInventory:phase==='closing'?structuredClone(model.jobs):null,
  missingPrimaryAddressIds:missing.map(record=>record.id),
  currentPhaseContext:structuredClone({
   ownPrimary:{originalModel:primary.model,rows:primary.rows,authority:primary.authority},
   ownRoles:ownRoles.map(role=>({url:role.url,id:role.id,posting:role.posting,originalModel:role.model})),
   ownHandoff,board,
  }),
  qualifiedPriorSnapshots:structuredClone(observations),
  originalResponses:structuredClone(receipts),
  currentPhaseQualificationComplete:false,configuredBoardCurrentIndiaJobs:null,
  configuredBoardClosingQualified:false,companyIndiaTotal:null,companyGlobalTotal:null,
  sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,
  jobsPublished:false,nativeProgramsExecuted:false,applicationEndpointFetched:false,applicationsSubmitted:false,
 }
 return Object.assign(error,{failureKind:'source_inventory_unavailable',partial:true,nativeCollectionEvidence:evidence})
}
