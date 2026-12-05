import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {CAREERS,hasAeroPublisher,inspectAeroRoles} from './currentNative20261129.js'

export const CAREERS_URL=CAREERS
export const hasOfficialCareersSignal=hasAeroPublisher
export const extractJobs=html=>inspectAeroRoles(html).roles
export const createAero360DronixTechnologiesScraper=()=>({
 async run(options={}){
  options.signal?.throwIfAborted()
  const metadataFree=typeof options.fetchText==='function',cap=options.maxJobs??Infinity
  if(cap!==Infinity&&(!Number.isSafeInteger(cap)||cap<0))throw Error('Aero360 current native: invalid caller cap')
  const io=metadataFree?null:createBoundedPublicCareerTransport({...options,source:'aero360dronixtechnologies',allowedURL:(url,method)=>method==='GET'&&url===CAREERS})
  try{
   const html=metadataFree?await options.fetchText(CAREERS):await io.fetchText(CAREERS)
   options.signal?.throwIfAborted()
   const {roles,unscopedApplicationDeclarations}=inspectAeroRoles(html,{current:!metadataFree})
   let stamp;try{stamp=typeof options.now==='function'?options.now():options.now??new Date().toISOString()}finally{options.signal?.throwIfAborted();io?.signal.throwIfAborted()}
   if(typeof stamp!=='string'||!Number.isFinite(Date.parse(stamp)))throw Error('Aero360 current native: invalid observation clock')
   const jobs=roles.slice(0,cap).map(row=>({...row,source:'aero360dronixtechnologies',scrapedAt:stamp})),audit={source:'aero360dronixtechnologies',recordKind:'vacancy-rows',observedRecordCount:roles.length,observedVacancyCount:roles.length,nativeRoleObservations:roles,sourceNativeUnscopedApplicationDeclarations:unscopedApplicationDeclarations,qualifiedIndiaJobs:0,companyIndiaTotal:null,companyGlobalTotal:null,sourceScopeComplete:false,lifecycleCleanupAllowed:false,currentNativePublicationVerified:!metadataFree,metadataFreeControl:metadataFree,applicationURLRead:false,applicationInteractions:0,websiteJavaScriptExecuted:false,externalProgrammesReviewed:false,callerCapped:cap<roles.length}
   attachSourceObservationEvidence(jobs,{source:'aero360dronixtechnologies',recordKind:'vacancy-rows',observedRecordCount:roles.length,observedVacancyCount:roles.length,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null})
   Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
   attachInventoryEvidence(jobs,{status:'coverage-gap',surface:CAREERS,firstParty:!metadataFree,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:1,reportedTotal:null,indiaFacetCount:null,verifiedAt:stamp,reason:'native-role-observations-without-proven-role-country-location-employer-identity-or-application-scope'})
   try{await options.onAudit?.(structuredClone(audit))}finally{options.signal?.throwIfAborted();io?.signal.throwIfAborted()}
   return jobs
  }finally{io?.close()}
 },
})
export const run=(options={})=>createAero360DronixTechnologiesScraper().run(options)
