import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual as equal} from 'node:util'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {check,wholeHeldModel} from './currentModels20261117.js'

const profile=JSON.parse(readFileSync(new URL('./collectionProfile20261206.json',import.meta.url),'utf8'))
export const detailProgramme=profile.detailProgramme
const sha=value=>createHash('sha256').update(value).digest('hex')
const ensure=(condition,reason)=>{if(!condition)throw Object.assign(Error(reason),{lgbQualificationHold:true})}
const one=(nodes,reason)=>{ensure(nodes.length===1,reason);return nodes[0]}
const tree=node=>typeof node==='string'?node:{tag:node.tag,attrs:node.attrs,...(node.raw===undefined?{}:{raw:node.raw}),children:node.children.map(tree)}
const escape=value=>String(value).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')
const html=node=>typeof node==='string'?node:`<${node.tag}${Object.entries(node.attrs).map(([key,value])=>` ${key}="${escape(value)}"`).join('')}>${node.raw??node.children.map(html).join('')}</${node.tag}>`

// Only the values of the named hidden anti-CSRF inputs are volatile. Form
// questions, consent, identity, attributes and original body models are retained.
function semanticTree(node,{replacements=new Map(),roleUUID=null,normalizeRole=false}={}){
 if(typeof node==='string')return node
 const attrs={...node.attrs}
 if(node.tag==='input'&&attrs.type==='hidden'&&(attrs.id==='csrfToken'||attrs.name==='csrfmiddlewaretoken')){
  ensure(/^[a-zA-Z0-9]{64}$/.test(attrs.value??''),'unreviewed-native-CSRF-input');attrs.value='<CSRF_TOKEN>'
 }
 if(normalizeRole&&Object.hasOwn(attrs,'data-mprf-pk')){
  ensure(attrs['data-mprf-pk']===roleUUID,'native-role-UUID-conflict');attrs['data-mprf-pk']='<NATIVE_ROLE_UUID>'
 }
 return{tag:node.tag,attrs,...(node.raw===undefined?{}:{raw:node.raw}),children:replacements.has(node)?[replacements.get(node)]:node.children.map(child=>semanticTree(child,{replacements,roleUUID,normalizeRole}))}
}

export function validateLGBListing(page){
 const publication=wholeHeldModel(page),doc=readNativeDocument(page.text)
 const filters=doc.nodes(n=>['tagsInput','boolean','fsName'].includes(n.attrs.id)).map(n=>({tag:n.tag,attrs:n.attrs}))
 check(equal(filters,profile.filterDefaults),'unfiltered native listing controls changed')
 check(equal(publication.activeHead,profile.listingActiveHead)&&equal(publication.wholeExecutableDeclarations,profile.listingScriptDeclarations),'native listing programme or head declarations changed')
 const lists=doc.nodes(n=>n.attrs.id==='jobLists'),bodies=doc.nodes(n=>n.tag==='body')
 check(lists.length===1&&bodies.length===1,'whole native listing container')
 const rawCards=node=>typeof node==='string'?[]:[...(doc.hasClass(node,'job-card')?[node]:[]),...node.children.flatMap(rawCards)]
 check(rawCards(lists[0]).every(node=>!node.inert),'hidden native vacancy prevents complete listing proof')
 const shape=semanticTree(bodies[0],{replacements:new Map([[lists[0],'<NATIVE_JOBS>']])})
 check(sha(JSON.stringify(shape))===profile.listingSkeletonSHA256,'native listing context outside vacancy container changed')
 return publication
}

function reviewDetail(detail){
 const record=detail.nativeRecord
 try{
  const doc=readNativeDocument(detail.currentPublication.fullNativeHTML)
  const body=one(doc.nodes(n=>n.tag==='body'),'missing-native-body')
  const criteria=one(doc.nodes(n=>n.tag==='div'&&n.attrs.class==='col-12 px-md-5'),'missing-full-native-criteria')
  const title=one(doc.nodes(n=>n.tag==='h2'&&n.attrs.class==='py-1'),'missing-native-title')
  const location=one(doc.nodes(n=>n.tag==='h6'&&n.attrs.class==='py-1'),'missing-native-workplace')
  ensure(equal(detail.currentPublication.activeHead,profile.detailActiveHead)&&equal(detail.currentPublication.wholeExecutableDeclarations,profile.detailScriptDeclarations),'unreviewed-native-detail-programmes')
  const qualified=node=>typeof node==='string'||!node.inert&&profile.criteriaFormats.some(format=>format.tag===node.tag&&equal(format.attrs,node.attrs))&&node.children.every(qualified)
  ensure(qualified(criteria),'unqualified-native-criteria')
  const fields=criteria.children.filter(node=>typeof node==='object')
  const labels=['Requirments :','Description :','Responsibilities :','Technical Skills :','Soft Skills :']
  ensure(fields.length===labels.length*2&&labels.every((label,index)=>fields[index*2].tag==='h5'&&doc.text(fields[index*2])===label&&fields[index*2+1].tag==='div'&&doc.text(fields[index*2+1])),'incomplete-native-criteria-sections')
  const description=labels.map((label,index)=>label+'\n'+doc.text(fields[index*2+1])).join('\n\n')
  ensure(description.length>100,'empty-native-criteria')
  const replacements=new Map([[criteria,'<NATIVE_CRITERIA>'],[title,'<NATIVE_TITLE>'],[location,'<NATIVE_LOCATION>']])
  const shape=semanticTree(body,{replacements,roleUUID:new URL(record.applyURL).pathname.split('/').at(-1),normalizeRole:true})
  ensure(profile.bodySkeletonSHA256.includes(sha(JSON.stringify(shape))),'unreviewed-native-body-layout')
  const countryEvidence=profile.countryEvidence.find(row=>row.publishedLocation===record.publishedLocation)
  ensure(countryEvidence,'unresolved-job-workplace-country')
  const groups={}
  for(const column of doc.nodes(node=>node.tag==='ul'&&doc.hasClass(node,'custom-list0'),fields[1])){
   const children=column.children.filter(node=>typeof node==='object')
   ensure(children.length%2===0,'missing-native-requirement-values')
   for(let index=0;index<children.length;index+=2){
    const heading=one(doc.nodes(node=>node.tag==='h6',children[index]),'ambiguous-native-requirement-heading'),list=children[index+1]
    ensure(children[index].tag==='li'&&list.tag==='ul','missing-native-requirement-values')
    const label=doc.text(heading);ensure(!Object.hasOwn(groups,label),'duplicate-native-requirement-heading')
    // The publisher places nested qualification lists beside their heading li.
    // Retain the entire value-list text, including every nested restriction.
    groups[label]=[doc.text(list)]
   }
  }
  const technicalList=one(fields[7].children.filter(node=>typeof node==='object'&&node.tag==='ul'),'missing-native-technical-skills')
  return{qualified:true,countryEvidence,description,descriptionHTML:html(criteria),criteria:tree(criteria),requirements:groups,
   skills:technicalList.children.filter(node=>typeof node==='object'&&node.tag==='li').map(node=>doc.text(node)),
   semanticBodySHA256:sha(JSON.stringify(semanticTree(body)))}
 }catch(error){if(!error.lgbQualificationHold)throw error;return{qualified:false,reason:error.message}}
}

export function qualifyLGBCollection({opening,closing,finalModel,io,options}){
 const failures=[],jobs=[],closingDetails=new Map(closing.details.map(detail=>[detail.nativeRecord.nativeId,detail]))
 const finalRecords=new Map(finalModel.records.map(record=>[record.nativeId,record]))
 const rawRecordsMatch=equal(opening.records,closing.records)
 const finalNativeInventoryMatch=rawRecordsMatch&&equal(closing.records,finalModel.records)
 let semanticMatches=true
 for(const detail of opening.details){
  const record=detail.nativeRecord,last=closingDetails.get(record.nativeId),final=finalRecords.get(record.nativeId)
  const hold=reason=>failures.push({id:record.nativeId,reason,nativeRecord:record})
  if(!last||!final||!equal(record,last.nativeRecord)||!equal(record,final)){hold('changed-native-membership');semanticMatches=false;continue}
  const first=reviewDetail(detail),second=reviewDetail(last)
  if(!first.qualified||!second.qualified){hold(first.reason??second.reason);semanticMatches=false;continue}
  if(first.semanticBodySHA256!==second.semanticBodySHA256){hold('changed-own-native-publication');semanticMatches=false;continue}
  const evidence=first.countryEvidence
  jobs.push({source:'lgbalakrishnanandbrosltd',company:'L.G.Balakrishnan & Bros Ltd',title:record.title,jobId:record.nativeId,requisitionId:record.nativeId,
   nativeRoleUUID:new URL(record.applyURL).pathname.split('/').at(-1),sourceUrl:record.applyURL,applyUrl:record.applyURL,link:record.applyURL,
   location:record.publishedLocation+', India',country:'India',city:null,state:evidence.state,sourceNativeCountry:null,
   sourceCountryInferredFromLocation:true,sourceCountryEvidence:{...evidence},sourceNativePublishedLocation:record.publishedLocation,
   postingDate:null,sourcePostingDate:null,closingDate:null,employmentType:null,
   experienceRequired:first.requirements['Required Experience']?.join('; ')||null,minimumQualification:first.requirements.Qualifications?.join('; ')||null,
   requiredSkills:first.skills,jobDescription:first.description,sourceDescription:first.descriptionHTML,
   sourceNativeRequirements:first.requirements,sourceNativeCriteria:first.criteria,sourceNativeListingRecord:record,
   sourceDetailComplete:true,sourceDetailStatus:'complete',nativeRoleClosingReconciled:true,
   nativeSemanticDetailSHA256:first.semanticBodySHA256,applicationSubmitted:false,applicationValidationQualified:false,
   companyCareerPage:opening.listing.url,companyDomain:'lgb.co.in',atsPlatform:'official-lgb-public-careers',scrapedAt:new Date().toISOString()})
 }
 const reasons=[...new Set(failures.map(row=>row.reason))]
 if(!finalNativeInventoryMatch)reasons.push('native-inventory-changed')
 if([opening,closing,finalModel].some(model=>model.continuationCarriers.length))reasons.push('additional-native-pages-advertised')
 const collectionCompleteBeforeLimit=reasons.length===0
 const selected=Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0?jobs.slice(0,options.maxJobs):jobs
 if(selected.length!==jobs.length)reasons.push('caller-job-limit')
 const complete=reasons.length===0
 for(const job of selected)Object.assign(job,{sourceScopeComplete:complete,sourceListingComplete:complete,lifecycleCleanupAllowed:complete})
 attachInventoryEvidence(selected,{status:complete?(opening.records.length?'complete-inventory':'verified-empty'):'coverage-gap',surface:opening.listing.url,
  firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:io.receipts.length,reportedTotal:complete?opening.records.length:null,
  indiaFacetCount:complete?jobs.length:null,verifiedAt:new Date().toISOString(),reason:complete?'all-native-workplaces-and-full-criteria-reconciled;final-unfiltered-membership-matched':reasons.join(';')})
 attachSourceObservationEvidence(selected,{source:'lgbalakrishnanandbrosltd',recordKind:'vacancy-rows',observedRecordCount:opening.records.length,
  observedVacancyCount:opening.records.length,sourceScopeComplete:complete,companyGlobalTotal:null,companyIndiaTotal:null})
 Object.defineProperty(selected,'nativeCollectionEvidence',{configurable:true,value:{...selected.nativeCollectionEvidence,source:'lgbalakrishnanandbrosltd',
  observedListingCount:opening.records.length,
  nativeOpeningModel:opening,nativeClosingModel:closing,nativeFinalModel:finalModel,nativeOpeningDetails:opening.details,nativeClosingDetails:closing.details,
  closingFullNativeModelsMatch:equal(opening,closing),closingRawRecordsMatch:rawRecordsMatch,closingFullDetailModelsMatch:equal(opening.details,closing.details),
  closingSemanticDetailsMatch:semanticMatches,finalNativeInventoryMatch,closingInventoryAfterDetails:true,collectionCompleteBeforeLimit,
  extractedDetailJobs:jobs.length,returnedJobs:selected.length,excludedDetailJobs:failures.length,failures,coverageReasons:reasons,
  companyGlobalTotal:null,companyIndiaTotal:null,sourceScopeComplete:complete,browserEquivalenceComplete:false,lifecycleCleanupAllowed:complete,
  verifiedEmpty:complete&&opening.records.length===0,publicEligibility:null,applicationSubmitted:false,retainedResponses:io.receipts}})
 io.checkpoint();return selected
}
