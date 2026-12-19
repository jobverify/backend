import {runCurrentKreetiEmpty} from './currentEmpty20261110.js'
import {beginCurrentDeadline,createCurrentReader,need,sha} from './currentRead20261219.js'
import {publicationContext} from './currentContext20261219.js'
import {currentProfile} from './currentProfile20261219.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const corporate=currentProfile[0].url,historical=new Set(['a649437a026e6a3aae164e9f14f2cf267c6c2c9804cd35e9cd8795f58343049d','aa72b7c45804e4180328c06ba63795061a6abe95132ae91e000c8944fa01296a'])
const admitted=new Map(currentProfile.map(p=>[p.url,p.kind]));admitted.set('https://app-dist.kawach.ai/cookie_consent/v1.0.0.js','script')
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export async function runCurrentKreetiPublication(options={}){
 const entry=beginCurrentDeadline(),reader=createCurrentReader(options,admitted,entry)
 let success=false
 try{
  reader.check();const at=reader.configuration.now?reader.configuration.now():new Date().toISOString();reader.check()
  need(typeof at==='string'&&Number.isFinite(Date.parse(at)),'current observation time unavailable')
  const first=await reader.read(corporate,{first:true})
  if(historical.has(first.sha256)){
   // The first physical original is handed once to the unchanged old engine.
   // It is not a second acquisition and is never evidence of a closing read.
   let cached=true,reads=1
   const jobs=await runCurrentKreetiEmpty({signal:reader.signal,now:()=>at,fetchImpl:async(url,init)=>{
    reader.check()
    if(cached){cached=false;need(url===corporate,'historical first-read binding changed');return Object.defineProperty(new Response(Buffer.from(first.bodyBase64,'base64'),{status:first.status,headers:first.headers}),'url',{value:first.finalURL})}
    need(++reads<=reader.configuration.maxRequests,'excessive historical read');return reader.legacyFetch(url,init)
   }})
   reader.check();success=true;return jobs
  }
  need(first.sha256===currentProfile[0].sha256,'current corporate publisher document requires review')
  need(!reader.configuration.legacy.some(Boolean),'current publication requires metadata-bearing fetchImpl; legacy callbacks are historical only')
  const opening=[first],closing=[],contexts=[]
  const qualify=original=>{
   const profile=currentProfile.find(p=>p.url===original.url)
   if(profile.context){const context=publicationContext(original.text);need(same(context,profile.context),'current native publication context requires review');return context}
   need(original.sha256===profile.sha256,'current declared publisher asset requires review');return {url:original.url,sha256:original.sha256}
  }
  contexts.push(qualify(first))
  for(const profile of currentProfile.slice(1)){const original=await reader.read(profile.url);opening.push(original);contexts.push(qualify(original));reader.check()}
  for(const [i,profile]of currentProfile.entries()){
   const original=await reader.read(profile.url);closing.push(original);need(same(qualify(original),contexts[i]),'closing native publication context changed');reader.check()
  }
  const observations=[
   {recordKind:'authored-publication-text',url:'https://careers.kreeti.com/candidates',text:'No Open Positions',vacancy:false,fullCriteria:false,renderedVisibilityQualified:false},
   {recordKind:'general-interest-intake',url:'https://careers.kreeti.com/candidates',vacancy:false,fullCriteria:false,formContentsQualified:false,formSubmitted:false},
   {recordKind:'student-intake-referral',url:'https://careers.kreeti.com/students',target:'https://careers.kreeti.com/candidates',vacancy:false,fullCriteria:false,formSubmitted:false},
  ]
  const jobs=attachInventoryEvidence([],{status:'coverage-gap',surface:'https://careers.kreeti.com/candidates',firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:reader.originals.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:at,
   reason:'Current employer-declared public publication/intake context and selected original assets rechecked. Authored No Open Positions is not a verified vacancy zero. Protected carriers, form contents, browser dependencies and consent remote configuration remain unqualified; company inventory and cleanup are unavailable.'})
  attachSourceObservationEvidence(jobs,{source:'kreetitechnologies',recordKind:'mixed',observedRecordCount:observations.length,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{source:'kreetitechnologies',recordKind:'mixed',observedRecordCount:observations.length,observedVacancyCount:0,observations,
   sourceScopeComplete:false,nativeProgrammeScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,currentContextRechecked:true,
   browserExecutionQualified:false,dependencyClosureQualified:false,protectedCarriersUninterpreted:true,protectedCarrierContextQualified:false,formContentsQualified:false,consentRemoteConfigQualified:false,publisherProgramsExecuted:false,
   openingContexts:contexts,rawOpeningClosingBodiesEqual:opening.map((p,i)=>({url:p.url,equal:sha(Buffer.from(p.bodyBase64,'base64'))===sha(Buffer.from(closing[i].bodyBase64,'base64'))})),originals:reader.originals}})
  reader.check();success=true;return jobs
 }catch(error){reader.caller?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'currentPublicationOriginals',{value:reader.originals});throw error}
 finally{reader.close(success)}
}
