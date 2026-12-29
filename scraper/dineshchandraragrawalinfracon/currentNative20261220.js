import profile from './reviewedPublication20261220.json' with {type:'json'}
import {beginCurrentDeadline,captureEntryOptions,createCurrentReader,need} from './currentRead20261220.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'

const deployment=profile.currentDeployment
const clientURL=new URL(deployment.clientSpecifier,profile.declaredURL).href

export async function runCurrentDeclaredPublication(options,entry=beginCurrentDeadline()){
 const captured=captureEntryOptions(options,entry),io=createCurrentReader(captured,[[profile.configuredURL,'html'],[profile.declaredURL,'html'],[clientURL,'javascript']],{entry,maxReads:6,redirects:{[profile.configuredURL]:{status:profile.redirectStatus,target:profile.literalLocation}}})
 const audit={source:profile.source,rawNativeDocuments:[],routeDeclarations:[],currentClientDocuments:[],rawVacancyRecords:null,qualifiedIndiaJobs:null,sourceScopeComplete:false,sourceListingComplete:false,companyInventoryQualified:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,browserActivationVerified:false,applicationOwnershipQualified:false,programmesExecuted:false,formsSubmitted:false,closingIdentityMatched:false,qualificationHold:'Exact configured careers redirect and contact-page originals only. The Careers tab, external browser programmes/styles, form activation, vacancy criteria/country and company inventory remain unqualified. No company zero, India zero or cleanup authority.'}
 let ready=false
 try{
  for(const phase of['opening','closing']){
   const route=await io.read(profile.configuredURL)
   audit.routeDeclarations.push({phase,configuredURL:profile.configuredURL,status:route.status,literalLocation:route.location,declaredURL:profile.declaredURL,bodyNotRead:true})
   need(route.status===profile.redirectStatus&&route.location===profile.literalLocation,'current configured careers declaration changed')
   const page=await io.read(profile.declaredURL),document={phase,url:profile.declaredURL,originalHTML:page.text,bodySHA256:page.sha256,qualified:false}
   audit.rawNativeDocuments.push(document)
   const knownDeployment=page.sha256===deployment.documentSHA256&&Buffer.byteLength(page.text)===deployment.documentBytes
   need(knownDeployment||page.sha256===profile.documentSHA256&&Buffer.byteLength(page.text)===profile.documentBytes,
    'current publication complete reviewed context changed')
   if(knownDeployment){
    const html=readNativeDocument(page.text)
    const scripts=html.nodes(node=>node.tag==='script'&&!Object.hasOwn(node.attrs,'nomodule')&&node.attrs.src===deployment.clientSpecifier)
    need(activeHead(page.text).titles.includes(profile.title)&&scripts.length===1,'current Careers client declaration changed')
    const client=await io.read(clientURL)
    need(client.sha256===deployment.clientSHA256&&Buffer.byteLength(client.text)===deployment.clientBytes,'current reviewed Careers client changed')
    audit.currentClientDocuments.push({phase,url:clientURL,bodySHA256:client.sha256,bytes:Buffer.byteLength(client.text)})
   }
   document.qualified=true
  }
  need(audit.rawNativeDocuments[0].bodySHA256===audit.rawNativeDocuments[1].bodySHA256,'closing reviewed Careers deployment changed')
  if(audit.currentClientDocuments.length===2)audit.qualificationHold='The verified current Careers client handles resume intake. Current employer and India vacancy counts remain unknown. Lifecycle cleanup is disabled.'
  audit.closingIdentityMatched=true;Object.assign(audit,io.stats())
  const jobs=[]
  attachSourceObservationEvidence(jobs,{source:profile.source,recordKind:'mixed',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:profile.configuredURL,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:audit.qualificationHold})
  io.check();ready=true;return jobs
 }catch(error){
  captured.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){
   Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})
   Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})
  }
  throw error
 }finally{io.close({checkCompletion:ready})}
}
