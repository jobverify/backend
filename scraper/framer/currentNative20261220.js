import {isDeepStrictEqual as same} from 'node:util'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {nativeCountryName} from '../../scraper-support/shared/nativeJobPosting.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {readFramerRoleListing,readFramerRoleDetail} from './currentPublicRoles.js'
import {beginCurrentDeadline,captureEntryOptions,checkCurrentEntry,createCurrentReader,need} from './currentRead20261220.js'
import {waitCurrentValue} from './currentAwait20261220.js'

const SOURCE='framer',HOME='https://www.framer.com/careers/'
const roleURL=url=>{try{const u=new URL(url);return u.origin==='https://www.framer.com'&&/^\/careers\/[a-z0-9-]+$/.test(u.pathname)&&!u.search&&!u.hash}catch{return false}}
function fullCriteria(record){
 const doc=readNativeDocument(record.sourceDescription),root=doc.nodes(()=>true)[0]
 const visit=(node,parents=[])=>{if(typeof node==='string')return;need(!node.inert,'hidden native criteria remains unread');need(!/^(?:img|svg|math|iframe|object|embed|audio|video|canvas|script|style|link)$/i.test(node.tag),'unread native criteria media');need(!/url\s*\(|image-set\s*\(/i.test(node.attrs.style??''),'unread native criteria CSS media')
  if(node.tag==='a'&&node.attrs.href){const block=[...parents,node].reverse().find(n=>/^(?:p|li)$/.test(n.tag))??node,context=doc.text(block),label=doc.text(node);let pathname='';try{pathname=new URL(node.attrs.href,record.sourceUrl).pathname;for(let i=0;i<4&&/%[\da-f]{2}/i.test(pathname);i++){const value=decodeURIComponent(pathname);if(value===pathname)break;pathname=value}}catch{/* Unread labelled documents still fail the qualification below. */}
   const target=/\.(?:pdf|docx?|odt|rtf|png|jpe?g|webp|gif|svg)$/i.test(pathname)||/\b(?:document|attachment|attached|pdf|download)\b/i.test(label),local=node.attrs.href.startsWith('#')
   need(local||!target||!/\b(?:must|required|mandatory|essential)\b/i.test(context)||!/\b(?:requirements?|qualifications?|criteria|eligibility|skills?|experience|responsibilities|duties)\b/i.test(context),'unread mandatory criteria document')
  }
  for(const child of node.children)visit(child,[...parents,node])}
 visit(root);return record
}
export async function runCurrentPublication(options={},entry){
 if(!entry){entry=beginCurrentDeadline();options=captureEntryOptions(options,entry)}
 const caller=options.signal,check=()=>checkCurrentEntry(entry,options.sourceTimeoutMs??45000,caller)
 check();const audit={source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:0,observedVacancyCount:0,publicInventoryComplete:false,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,records:[],holds:[],opening:null,closing:null,details:[],transport:null}
 let io,ready=false,physicalFailure
 const decorate=error=>{if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:audit,configurable:true})}
 try{
  const maxRequests=options.maxRequests??32,maxPages=options.maxPages??32,maxDetails=options.maxDetails??32
  need([maxRequests,maxPages,maxDetails].every(n=>Number.isSafeInteger(n)&&n>0&&n<=64),'invalid native traversal bounds')
  io=createCurrentReader(options,[[HOME,'html']],{entry,maxReads:maxRequests,roleURL});io.check()
  const clock=options.now?await waitCurrentValue(()=>options.now(),{check:io.check,signal:io.signal}):{value:new Date().toISOString()},scrapedAt=new Date(clock.value).toISOString();io.check()
  audit.opening={url:HOME,...await read(HOME)};const listing=readFramerRoleListing(audit.opening.text);audit.opening.model=listing;audit.observedRecordCount=listing.length;audit.observedVacancyCount=listing.length
  need(listing.length<=maxDetails&&listing.length+2<=maxRequests&&listing.length+2<=maxPages,'declared role count exceeds runtime bounds')
  for(const role of listing){
   io.allowNativeDetail(role.sourceUrl);const packet={url:role.sourceUrl,jobId:role.jobId,...await read(role.sourceUrl)};audit.details.push(packet)
   try{const model=fullCriteria(readFramerRoleDetail(packet.text,role)),country=role.location.trim().length>3?nativeCountryName(role.location):null;io.check();const record={...model,country,sourceNativeCountry:country,sourceDetailComplete:true,postingDate:null,closingDate:null};packet.model=record;audit.records.push(record);if(!country)audit.holds.push({jobId:role.jobId,reason:'country-unknown',location:role.location})}
   catch(error){io.check();packet.qualificationError=String(error?.message??error);audit.holds.push({jobId:role.jobId,reason:'native-detail-unqualified',error:packet.qualificationError})}
  }
  audit.closing={url:HOME,...await read(HOME)};let closing=[]
  try{closing=readFramerRoleListing(audit.closing.text);audit.closing.model=closing}catch(error){io.check();audit.closing.qualificationError=String(error?.message??error)}
  const listingComplete=same(listing,closing);audit.publicInventoryComplete=listingComplete
  if(!listingComplete)audit.holds.push({reason:'closing-native-listing-changed'})
  const jobs=[]
  for(const record of audit.records){
   if(record.country!=='India')continue
   if(!closing.some(row=>same(row,listing.find(r=>r.jobId===record.jobId)))){audit.holds.push({jobId:record.jobId,reason:'native-role-changed-at-closing'});continue}
   jobs.push({title:record.title,company:'Framer',source:SOURCE,jobId:record.jobId,requisitionId:record.jobId,location:record.location,country:'India',city:null,state:null,department:record.team,sourceUrl:record.sourceUrl,link:record.sourceUrl,applyUrl:record.applyUrl,jobDescription:record.sourceDescription,postingDate:record.postingDate,closingDate:record.closingDate,scrapedAt,sourceDetailComplete:true,sourceListingComplete:listingComplete,sourceScopeComplete:false,lifecycleCleanupAllowed:false,nativeSourceRecord:record})
  }
  audit.transport=io.stats();attachInventoryEvidence(jobs,{status:'coverage-gap',surface:HOME,firstParty:true,listingComplete,lifecycleCleanupAllowed:false,pagesFetched:2,reportedTotal:listing.length,indiaFacetCount:null,verifiedAt:scrapedAt,reason:'Declared configured role table reconciled; full native descriptions retained independently from unknown native country. Company totals and lifecycle scope remain unqualified.'});attachSourceObservationEvidence(jobs,audit);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});io.check();ready=true;return jobs
  async function read(url){try{const value=await io.read(url);io.check();return value}catch(error){physicalFailure=error;throw error}}
 }catch(error){caller?.throwIfAborted();if(!physicalFailure){check();io?.check()}audit.transport=io?.stats()??null;decorate(error);throw error}
 finally{closeOwned(io,ready||!physicalFailure,caller,decorate)}
}
function closeOwned(io,checkCompletion,caller,decorate){try{io?.close({checkCompletion})}catch(error){caller?.throwIfAborted();decorate(error);throw error}finally{caller?.throwIfAborted()}}
