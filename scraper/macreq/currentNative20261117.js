import {createCurrentNativeReader} from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import {firstPartyFailure} from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
export const SOURCE='macreq',COMPANY='Macreq Manufacturing Services Private Ltd',HOMEPAGE_URL='https://macreq.com/',CAREERS_URL=HOMEPAGE_URL+'careers/'
const profile=JSON.parse(readFileSync(new URL('./reviewedCurrent20261208.json',import.meta.url)))
const need=(ok,message)=>{if(!ok)throw firstPartyFailure(SOURCE,message)}
const holds=['current-reviewed-corporate-marketing-without-qualified-vacancy-inventory','no-company-or-India-zero-proof','legal-employer-role-country-full-criteria-and-application-unqualified']
export async function runCurrentMacreq(options={}){
 options.signal?.throwIfAborted()
 const reader=createCurrentNativeReader(options,{source:SOURCE,admitted:profile.documents.map(row=>[row.url,row.kind])});let nativeOpening
 try{
  nativeOpening=await reader.read(HOMEPAGE_URL);reader.check()
  const acquire=async(home)=>{
   home??=await reader.read(HOMEPAGE_URL)
   need(home.sha256===profile.documents[0].sha256,'Current native root200 is unreviewed; employer, public hiring model and inventory require native qualification')
   const doc=readNativeDocument(home.body),scripts=doc.nodes(node=>node.tag==='script'&&node.attrs.src)
   need(isDeepStrictEqual(activeHead(home.body).titles,[profile.publisherTitle])&&!doc.nodes(node=>node.tag==='base').length,'Current publisher identity/base changed')
   need(scripts.length===1&&new URL(scripts[0].attrs.src,HOMEPAGE_URL).href===profile.documents[1].url,'Current sole declared programme changed')
   const programme=await reader.read(profile.documents[1].url)
   need(programme.sha256===profile.documents[1].sha256,'Current complete programme profile changed')
   return {originals:[home,programme].map(row=>({url:row.url,status:row.status,sha256:row.sha256,body:row.body})),
    nativeNavigation:doc.nodes(node=>node.tag==='a').map(node=>({attributes:node.attrs,text:doc.text(node)})),
    nativePublisherTitle:activeHead(home.body).titles[0],nativeFormCount:doc.nodes(node=>node.tag==='form').length}
  }
  const opening=await acquire(nativeOpening),closing=await acquire()
  need(isDeepStrictEqual(opening,closing),'Whole native publisher/programme closing changed');reader.check()
  const jobs=attachInventoryEvidence([],{status:'discovery-only',surface:HOMEPAGE_URL,firstParty:true,listingComplete:false,
   pagesFetched:reader.stats().requests,reportedTotal:null,indiaFacetCount:null,lifecycleCleanupAllowed:false,
   verifiedAt:new Date().toISOString(),reason:holds.join('; ')})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{source:SOURCE,publisherRecordKind:'corporate-marketing',observedMarketingRecordCount:1,
   nativeVacancyCount:null,nativeInventoryQualified:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
   companyIndiaTotal:null,companyGlobalTotal:null,fullNativeClosingEqual:true,originalModels:{opening,closing},holds,acquisition:reader.stats()},configurable:true})
  return jobs
 }catch(error){options.signal?.throwIfAborted();try{if(error&&typeof error==='object')Object.defineProperty(error,'recruitmentObservations',{value:{source:SOURCE,nativeOpening,originalResponses:reader.stats().receipts,sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyIndiaTotal:null,companyGlobalTotal:null,observedRecordCount:null,observedVacancyCount:null,nativeInventoryQualified:false,legacyGuessedRouteRequests:0,holds:['actual-native-root-unavailable-or-employer-and-hiring-model-unqualified','no-company-or-India-zero-proof']},configurable:true})}catch{}options.signal?.throwIfAborted();throw error}
 finally{reader.close()}
}
