import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {createCorporateFeedReader} from '../../scraper-support/utils/currentCorporateFeed20261118.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import catalog from './catalog.js'
import {projectCurrentCypheroxPublisher} from './currentPublisher20261219.js'

const profile=JSON.parse(fs.readFileSync(new URL('./currentFeed20261219.profile.json',import.meta.url)))
const offices=new Map([['Rajkot','Gujarat'],['Ahmedabad','Gujarat']])
const sha=body=>createHash('sha256').update(body).digest('hex')
const need=(condition,message)=>{if(!condition)throw Object.assign(Error('Cypherox current portal: '+message),{abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
const record=value=>value&&typeof value==='object'&&!Array.isArray(value)
const keys=(value,expected)=>record(value)&&Object.keys(value).sort().join('|')===expected.slice().sort().join('|')
const nonempty=value=>typeof value==='string'&&value.trim()

function authoredQualificationFailure(row){
 const blocks=[row.title,row.office,...row.sections.flatMap(section=>[section.heading,...section.items])].map(value=>value.normalize('NFKC'))
 if(blocks.some(block=>/\b(?:this (?:position|role|job) is (?:closed|filled)|no longer accepting applications|applications (?:are )?closed)\b/i.test(block)))return 'authored-role-closed'
 // Explicit authored geography outranks a historical office-city inference.
 // Unknown or mixed country declarations are held with the original record.
 for(const block of blocks)for(const match of block.matchAll(/\b(?:work(?:place)?\s+country|job\s+country|country)\s*:\s*([^.;\r\n]*)/gi))
  if(!/^(?:India|IN)$/i.test(match[1].trim()))return 'authored-country-contradiction'
 return null
}

async function notifyAudit(callback,audit,signal){
 signal.throwIfAborted()
 if(!callback)return
 await new Promise((resolve,reject)=>{
  let ended=false
  const finish=(settle,value)=>{if(ended)return;ended=true;signal.removeEventListener('abort',aborted);settle(value)}
  const aborted=()=>finish(reject,signal.reason)
  signal.addEventListener('abort',aborted,{once:true})
  Promise.resolve().then(()=>{signal.throwIfAborted();return callback(structuredClone(audit))})
   .then(value=>finish(resolve,value),error=>finish(reject,error))
 })
 signal.throwIfAborted()
}

export function hasCurrentCypheroxFeedDeclaration(html){
 return readNativeDocument(html).nodes(n=>n.tag==='script'&&n.attrs.src&&new URL(n.attrs.src,profile.pageURL).href===profile.nativeProgramURL).length===1
}

function rows(payload){
 need(keys(payload,['openings','offices','updated'])&&Array.isArray(payload.openings)&&payload.openings.length<=100
  &&Array.isArray(payload.offices)&&payload.offices.length<=100&&payload.offices.every(nonempty)&&new Set(payload.offices).size===payload.offices.length
  &&typeof payload.updated==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(payload.updated)&&Number.isFinite(Date.parse(payload.updated)),'native envelope changed')
 if(!payload.openings.length)throw Object.assign(Error('Cypherox current portal: empty feed leaves the published built-in fallback unqualified'),{abortRetries:true,softFailure:true,failureKind:'coverage_gap',sourceScopeComplete:false,lifecycleCleanupAllowed:false})
 const ids=new Set()
 for(const row of payload.openings){
  need(keys(row,['id','title','office','experience','openings','employment_type','icon','sections'])
   &&Number.isSafeInteger(row.id)&&row.id>0&&!ids.has(row.id),'native role schema or identity changed')
  ids.add(row.id)
  need(['title','office','experience','employment_type'].every(k=>nonempty(row[k]))&&Number.isSafeInteger(row.openings)&&row.openings>0,'native role metadata incomplete')
  need(row.icon===null||typeof row.icon==='string'&&/^\/assets\/img\/[A-Za-z0-9._-]+\.svg$/.test(row.icon),'native role icon declaration changed')
  need(Array.isArray(row.sections)&&row.sections.length>0&&row.sections.length<=20,'native criteria sections unavailable')
  for(const section of row.sections)need(keys(section,['heading','items'])&&nonempty(section.heading)&&Array.isArray(section.items)&&section.items.length>0&&section.items.length<=100&&section.items.every(nonempty),'native criteria fields unavailable')
 }
 return payload.openings
}

export async function runCurrentCypheroxFeed(options={}){
 options.signal?.throwIfAborted()
 need(!options.fetchText&&!options.fetchPage&&!options.fetchJson,'complete native HTTP metadata required')
 const maxRequests=options.maxRequests??40,maxJobs=options.maxJobs??0
 need(Number.isSafeInteger(maxRequests)&&maxRequests>0&&maxRequests<=128,'invalid request budget')
 need(Number.isSafeInteger(maxJobs)&&maxJobs>=0,'invalid job limit')
 const fetchImpl=options.fetchImpl||globalThis.fetch
 const kinds=new Map([[profile.pageURL,'html'],[profile.feedURL,'json'],...profile.assets.map(a=>[a.url,a.kind])])
 const denied=new Set()
 const reader=createCorporateFeedReader('cypherox',{signal:options.signal,sourceTimeoutMs:120000,maxRequests:Math.min(maxRequests,40),
  fetchImpl:async(url,init)=>{
   need(kinds.has(url)&&init.method==='GET'&&!denied.has(new URL(url).origin),'request outside declared public cohort')
   const response=await fetchImpl(url,{...init,redirect:'manual'})
   if(init.signal.aborted){await disposeResponseBody(response,{bestEffort:true});init.signal.throwIfAborted()}
   if([401,403,429].includes(response.status)){
    denied.add(new URL(url).origin);await disposeResponseBody(response,{bestEffort:true})
    throw Object.assign(Error('Cypherox public origin denied'),{status:response.status,httpStatus:response.status,abortRetries:true,softFailure:true,failureKind:'blocked_or_access_denied',sourceScopeComplete:false,lifecycleCleanupAllowed:false})
   }
   const mime={html:/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i,json:/^application\/json(?:;|$)/i,js:/^(?:text|application)\/(?:java|ecma)script(?:;|$)/i,css:/^text\/css(?:;|$)/i}[kinds.get(url)]
   if(response.status!==200||response.url!==url||!mime.test(response.headers.get('content-type')||'')){
    await disposeResponseBody(response,{bestEffort:true});need(false,'response status, origin/path or MIME changed')
   }
   return response
  }})
 async function round(){
  const page=await reader.readPage(profile.pageURL)
  const projection=projectCurrentCypheroxPublisher(page.html)
  need(page.url===profile.pageURL&&projection.carrierCount===profile.emailCarrierCount&&sha(projection.projected)===profile.pageProjectedSHA256,'whole current publisher changed')
  const doc=readNativeDocument(page.html),canon=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical')
  need(activeHead(page.html).titles.length===1&&canon.length===1&&canon[0].attrs.href===profile.pageURL&&hasCurrentCypheroxFeedDeclaration(page.html),'active publisher/feed declaration changed')
  for(const asset of profile.assets){const value=await reader.readPage(asset.url);need(Buffer.byteLength(value.html)===asset.bytes&&sha(value.html)===asset.sha256,'whole authored program/style changed: '+asset.url)}
  const payload=await reader.readJson(profile.feedURL)
  return {rows:rows(payload),nativeResponse:payload}
 }
 const openingData=await round(),closingData=await round(),opening=openingData.rows,closing=closingData.rows
 // The response clock is not a vacancy publication/update date and the client
 // does not use it. Preserve both clocks; compare every role/criteria and office.
 need(isDeepStrictEqual(opening,closing)&&isDeepStrictEqual(openingData.nativeResponse.offices,closingData.nativeResponse.offices),'closing native membership or full criteria changed')
 const failures=[],jobs=[],stamp=(options.now||(()=>new Date().toISOString()))()
 for(const row of opening){
  const authoredFailure=authoredQualificationFailure(row)
  if(authoredFailure){failures.push({id:row.id,reason:authoredFailure,nativeRecord:row});continue}
  if(!offices.has(row.office)){failures.push({id:row.id,reason:'unqualified-office-country',nativeRecord:row});continue}
  const description=row.sections.map(section=>section.heading+'\n'+section.items.join('\n')).join('\n\n')
  if(description.length<200||row.sections.reduce((total,s)=>total+s.items.length,0)<3){failures.push({id:row.id,reason:'incomplete-native-criteria',nativeRecord:row});continue}
  jobs.push({source:'cypherox',company:catalog.companyName,companyDomain:'cypherox.com',companyCareerPage:profile.pageURL,atsPlatform:'official-native-portal',
   jobId:String(row.id),requisitionId:null,sourceJobIdType:'native-opening-id',title:row.title,location:row.office+', Gujarat, India',city:row.office,state:offices.get(row.office),country:'India',
   sourceUrl:profile.pageURL,applyUrl:profile.pageURL+'#career-form',link:profile.pageURL+'#career-form',
   jobDescription:description,sourceDescription:description,experienceRequired:row.experience,employmentType:row.employment_type,postingDate:null,scrapedAt:stamp,
   sourceNativeListing:structuredClone(row),sourceNativeApplicationTitle:row.title,sourceNativeApplicationLocation:row.office,sourceCountryEvidence:{method:'previously-reviewed-employer-office-city',countryInferredFromCity:true,nativeOffice:row.office},
   sourceDetailComplete:true,nativeRoleClosingReconciled:true,applicationValidationQualified:false,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false})
 }
 const jobLimitOmittedCount=maxJobs>0?Math.max(0,jobs.length-maxJobs):0
 if(jobLimitOmittedCount)jobs.length=maxJobs
 const audit={source:'cypherox',observedListingCount:opening.length,sourceNativeRaw:opening,sourceNativeClosingRaw:closing,nativeOpeningEnvelope:openingData.nativeResponse,nativeClosingEnvelope:closingData.nativeResponse,failures,closingMatches:true,retainedResponses:reader.receipts,
  jobLimit:maxJobs||null,jobLimitOmittedCount,
  sourceScopeComplete:false,lifecycleCleanupAllowed:false,websiteJavaScriptExecuted:false,applicationSubmitted:false,companyGlobalTotal:null,companyIndiaTotal:null}
 attachSourceObservationEvidence(jobs,{source:'cypherox',recordKind:'vacancy-rows',observedRecordCount:opening.length,observedVacancyCount:opening.length,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 await notifyAudit(options.onAudit,audit,reader.signal);options.signal?.throwIfAborted()
 return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:profile.feedURL,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:reader.receipts.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:stamp,
  reason:'current-employer-declared-native-feed;full-criteria-and-closing-reconciled;reviewed-city-inference;company-scope-unverified'})
}
