import {readNativeDocument,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need} from './currentRead20261220.js'
const HOME='https://www.cdn77.jobs/',LIST=HOME+'nabidky',titles=['Práce v CDN77.com | CDN77.jobs','Pracovní nabídky | CDN77.jobs']
const within=(node,predicate)=>node.inert?[]:[...(predicate(node)?[node]:[]),...node.children.filter(child=>typeof child!=='string').flatMap(child=>within(child,predicate))]
const identity=(html,index)=>{
 const document=readNativeDocument(html),found=document.nodes(node=>node.tag==='title').map(node=>decodeNativeEntities(node.raw??''))
 need(found.length===1&&found[0]===titles[index],'current publication title identity changed')
 need(document.nodes(node=>node.tag==='meta'&&node.attrs.name==='author'&&/^\(c\) \d{4} DataCamp Limited$/.test(node.attrs.content??'')).length===1,'current publication publisher identity changed')
 return document
}
export function readCurrentListing(html){
 identity(html,1)
 const document=readVisibleNativeDocument(html,{strict:true}),counts=document.nodes(node=>node.tag==='a'&&node.attrs.href==='/nabidky'&&node.attrs['aria-current']==='page').map(node=>/^Všechny nabídky (\d+)$/.exec(document.text(node)))
 need(counts.length===1&&counts[0],'current listing count is missing or ambiguous')
 const reportedCount=Number(counts[0][1]);need(Number.isSafeInteger(reportedCount)&&reportedCount>=0&&reportedCount<=200,'current listing count exceeds bound')
 const seen=new Set(),cards=[]
 for(const node of document.nodes(node=>node.tag==='a'&&/^\/nabidka\//.test(node.attrs.href??''))){
  const href=node.attrs.href,match=/^\/nabidka\/(\d+)-[a-z0-9-]+$/.exec(href)
  need(match&&!seen.has(href),'current card identity is malformed or duplicated');seen.add(href)
  const heading=within(node,child=>child.tag==='h3'),departments=within(node,child=>child.tag==='p'),labels=within(node,child=>child.tag==='span'&&document.text(child))
  need(heading.length===1&&departments.length===1&&labels.length===2,'current card title or metadata structure changed')
  const title=document.text(heading[0]),department=document.text(departments[0]),[location,employmentType]=labels.map(label=>document.text(label))
  need(title&&department&&location&&employmentType,'current card has empty fields')
  cards.push({jobId:match[1],href,sourceUrl:new URL(href,HOME).href,title,department,location,employmentType,
   country:/(?:^|,\s*)Česko$/.test(location)?'Czechia':/(?:^|,\s*)India$/i.test(location)?'India':null,
   originalCardText:document.text(node),qualificationStatus:'native-listing-observation',fullCriteriaQualified:false})
 }
 need(cards.length===reportedCount,'current listing count differs from its bounded cards')
 return{reportedCount,cards}
}
const hold='Native listing observations only. The declared listing count and repeated card membership are retained, but client activation, full role criteria and complete company/India inventory are not qualified. No cleanup or company-zero claim.'
const attach=(jobs,audit,pages)=>{
 attachSourceObservationEvidence(jobs,{source:'cdn77',recordKind:'vacancy-rows',observedRecordCount:audit.rawRecords.length,observedVacancyCount:audit.rawRecords.length,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 attachInventoryEvidence(jobs,{status:'coverage-gap',surface:LIST,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:pages,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:hold})
 return jobs
}
export function holdLegacyCards(jobs,cards,originalHTML){
 return attach(jobs,{source:'cdn77',legacyCallbackDiagnostic:true,rawRecords:cards,originalDocuments:[{url:HOME,originalHTML}],companyIndiaTotal:null,companyGlobalTotal:null,sourceScopeComplete:false,lifecycleCleanupAllowed:false,browserActivationVerified:false,qualificationHold:hold},1)
}
export async function runCurrentPublication(options,entry){
 const io=createCurrentReader(options,[[HOME,'html']],{entry,maxReads:4,roleURL:url=>url===LIST})
 const audit={source:'cdn77',originalDocuments:[],snapshots:[],rawRecords:[],snapshotMembershipStable:false,
  sourceScopeComplete:false,sourceListingComplete:false,companyInventoryQualified:false,companyIndiaTotal:null,companyGlobalTotal:null,
  lifecycleCleanupAllowed:false,browserActivationVerified:false,fullCriteriaQualified:false,programmesExecuted:false,applicationEndpointFetched:false,applicationsSubmitted:false,qualificationHold:hold}
 let ready=false
 try{
  for(let cohort=0;cohort<2;cohort++){
   const home=await io.read(HOME);audit.originalDocuments.push({cohort,url:HOME,originalHTML:home.text,bodySHA256:home.sha256});identity(home.text,0)
   const document=readVisibleNativeDocument(home.text,{strict:true}),declarations=document.nodes(node=>node.tag==='a'&&node.attrs.href==='/nabidky'&&['Pracovní nabídky','Aktuální nabídky práce'].includes(document.text(node)))
   need(declarations.length>0,'current homepage lacks the literal declared listing link');io.allowNativeDetail(LIST)
   const listing=await io.read(LIST);audit.originalDocuments.push({cohort,url:LIST,originalHTML:listing.text,bodySHA256:listing.sha256})
   const snapshot=readCurrentListing(listing.text);audit.snapshots.push(snapshot);if(cohort===0)audit.rawRecords=snapshot.cards
  }
  need(JSON.stringify(audit.snapshots[0])===JSON.stringify(audit.snapshots[1]),'closing listing membership or card fields changed')
  audit.snapshotMembershipStable=true;Object.assign(audit,io.stats());const jobs=attach([],audit,io.stats().requests)
  io.check();ready=true;return jobs
 }catch(error){
  options.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})}
  throw error
 }finally{io.close({checkCompletion:ready})}
}
