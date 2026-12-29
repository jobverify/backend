import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {createCurrentReader,need} from './currentRead20261117.js'
const SOURCE='synapserobotics',HOME='https://synapserobotics.ai/'
const profiles = ['./reviewedCurrent20261117.json', './reviewedCurrent20261229.json'].map(file => JSON.parse(readFileSync(new URL(file, import.meta.url))))
const holds=['current-robotics-coding-education-publisher-is-not-employer-vacancy-inventory','student-enrolment-member-labs-camps-newsletter-and-tutor-controls-not-employment-records','role-country-fullcriteria-application-legal-employer-and-company-scope-unqualified','external-rendering-media-and-education-programme-dependencies-not-employer-inventory-proof']
export async function runCurrentSynapse(options={}){
 const io=createCurrentReader(options,[[HOME,'html']],{maxReads:2})
 try{
  const acquire = async expectedProfile => {
   const page = await io.read(HOME), doc = readNativeDocument(page.text), titles = activeHead(page.text).titles
   const matches = profile => profile.documents.some(document => document.url === HOME && document.sha256 === page.sha256
    && isDeepStrictEqual(titles, document.titles))
   const reviewed = expectedProfile ?? profiles.find(matches)
   need(reviewed && matches(reviewed) && !doc.nodes(n=>n.tag==='base').length, 'complete reviewed education publisher/inline-programme profile changed')
   return {url:HOME,body:page.text,reviewed}
  }
  const opening=await acquire(),closing=await acquire(opening.reviewed);need(isDeepStrictEqual(opening,closing),'whole raw education publisher/programme closing changed');io.check();const jobs=attachInventoryEvidence([],{status:'discovery-only',surface:HOME,firstParty:true,listingComplete:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,lifecycleCleanupAllowed:false,verifiedAt:new Date().toISOString(),reason:holds.join('; ')});Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{source:SOURCE,sourceScopeComplete:false,lifecycleCleanupAllowed:false,observedEmployerVacancyCount:null,companyGlobalTotal:null,companyIndiaTotal:null,fullNativeClosingEqual:true,reviewedPublisherOn:opening.reviewed.reviewedOn??'2026-11-17',originalModels:{opening,closing},holds,acquisition:io.stats()},configurable:true});io.check();return jobs
 }catch(error){options.signal?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:{source:SOURCE,sourceScopeComplete:false,lifecycleCleanupAllowed:false,failedAcquisition:true,acquisition:io.stats()},configurable:true});options.signal?.throwIfAborted();if(!Number.isInteger(error?.status)&&!Number.isInteger(error?.httpStatus))io.check();throw error}finally{io.close();options.signal?.throwIfAborted()}
}
