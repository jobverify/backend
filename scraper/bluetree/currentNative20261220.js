import {readNativeDocument,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {beginCurrentDeadline,captureEntryOptions,createCurrentReader,need} from './currentRead20261220.js'
const HOME='https://www.getbluetree.com/',ABOUT=HOME+'about-us',titles=['BeeForce by BlueTree: Labour Management Software','About BlueTree: The Team Behind BeeForce']
const hold='Configured corporate homepage and literal About publications only. Framer activation, native declaration visibility, recruitment inventory, vacancy criteria and India eligibility remain unqualified. Corporate observations and missing recruitment declarations do not establish company zero or authorize cleanup.'
const attach=(audit,pages)=>{
 const jobs=[]
 attachSourceObservationEvidence(jobs,{source:'bluetree',recordKind:'mixed',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 attachInventoryEvidence(jobs,{status:'coverage-gap',surface:HOME,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:pages,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:hold})
 return jobs
}
export function holdLegacyPages(pages){return attach({source:'bluetree',legacyCallbackDiagnostic:true,originalCorporateDocuments:pages,sourceScopeComplete:false,lifecycleCleanupAllowed:false,qualificationHold:hold},pages.length)}
export async function runCurrentCorporatePublication(options={},entry=beginCurrentDeadline()){
 const captured=captureEntryOptions(options,entry),io=createCurrentReader(captured,[[HOME,'html'],[ABOUT,'html']],{entry,maxReads:4})
 const audit={source:'bluetree',originalCorporateDocuments:[],nativeDeclarations:[],declaredRecruitmentLinks:[],structuredPublications:[],rawVacancyRecords:null,qualifiedIndiaJobs:null,
  sourceScopeComplete:false,sourceListingComplete:false,companyInventoryQualified:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,
  browserActivationVerified:false,nativeDeclarationVisibilityQualified:false,programmesExecuted:false,applicationEndpointFetched:false,applicationsSubmitted:false,
  closingCorporateIdentityMatched:false,closingBodyHashesMatch:null,qualificationHold:hold}
 let ready=false
 try{
  for(const phase of['opening','closing'])for(const[index,url]of[HOME,ABOUT].entries()){
   const page=await io.read(url),original={url,phase,status:page.status,originalHTML:page.text,bodySHA256:page.sha256,publicationIdentityQualified:false}
   audit.originalCorporateDocuments.push(original)
   const document=readNativeDocument(page.text),pageTitles=document.nodes(n=>n.tag==='title').map(n=>decodeNativeEntities(n.raw??'')),canonicals=document.nodes(n=>n.tag==='link'&&(n.attrs.rel??'').toLowerCase()==='canonical').map(n=>n.attrs.href)
   original.titles=pageTitles;original.canonicalURLs=canonicals
   need(pageTitles.length===1&&pageTitles[0]===titles[index]&&canonicals.length===1&&canonicals[0]===url,'current corporate publication identity changed')
   original.publicationIdentityQualified=true
   const declarations=document.nodes(n=>n.tag==='a'&&typeof n.attrs.href==='string').flatMap(n=>{
    try{return[{from:url,phase,href:new URL(n.attrs.href,url).href,rawHref:n.attrs.href,label:document.text(n),attributes:n.attrs,qualifiedRecruitmentAuthority:false,browserVisibilityQualified:false}]}catch{return[]}
   })
   audit.nativeDeclarations.push(...declarations)
   audit.declaredRecruitmentLinks.push(...declarations.filter(row=>/career|recruit|vacanc|job(?:s|\b)|join.{0,12}team|open.{0,8}(?:role|position)/i.test(row.href+' '+row.label)))
   for(const node of document.nodes(n=>n.tag==='script'&&(n.attrs.type??'').toLowerCase()==='application/ld+json'))audit.structuredPublications.push({url,phase,originalJSON:node.raw??'',qualifiedVacancyAuthority:false})
   if(url===HOME)need(declarations.some(row=>row.href===ABOUT&&row.label==='About Us'),'configured homepage lacks its declared About link')
  }
  audit.closingCorporateIdentityMatched=true
  audit.closingBodyHashesMatch=[0,1].every(index=>audit.originalCorporateDocuments[index].bodySHA256===audit.originalCorporateDocuments[index+2].bodySHA256)
  Object.assign(audit,io.stats());const jobs=attach(audit,io.stats().requests)
  io.check();ready=true;return jobs
 }catch(error){
  captured.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})}
  throw error
 }finally{io.close({checkCompletion:ready})}
}
