import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument,readNativeAttributeTokens} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,beginCurrentDeadline,need,sha,isOwnedFailure} from './currentRead20261219.js'
import {runCurrentNativeData} from './currentNativeData20261121.js'
import historical from './test-data/current-data-profile-20261121.json' with {type:'json'}
import december from './test-data/current-data-profile-20261208.json' with {type:'json'}
import profile from './currentObservedProfile20261219.json' with {type:'json'}
export {beginCurrentDeadline} from './currentRead20261219.js'
const ordered=v=>Array.isArray(v)?v.map(ordered):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])])):v
const detailURL=id=>'https://mservices.zinghr.com/recruitmentnext/v1/CareerConfiguration/GetCareerRequisitionById?CareerKey='+profile.careerKey+'&RequisitionId='+id
const [sharedCorporateProgramme, previousCorporateProgramme, ...nativeProgrammes] = profile.programmes
const corporateProgrammeVersions = [previousCorporateProgramme, profile.replacementCorporateProgramme]
const approvedProgrammes = [...profile.programmes, profile.replacementCorporateProgramme]
function declaredCurrentHome(text){
 const doc=readNativeDocument(text),links=doc.nodes(n=>n.tag==='a'&&n.attrs.href==='/about-us/careers')
 return text.includes('<title>JK Fenner | Engineering Performance</title>')&&links.length===1&&text.includes('<script id="google-tag-manager">')
}
function declaredCareers(text){
 const doc=readNativeDocument(text),frames=[...text.matchAll(/<iframe\b([^<>]*)>/gi)].filter(m=>readNativeAttributeTokens(m[1]).some(([name,value])=>name==='src'&&value===profile.frameURL))
 need(frames.length===1&&text.includes('<title>Careers | JK Fenner | JK Fenner</title>'),'current literal native handoff changed')
 const declarationCount = programme => doc.nodes(node => node.tag === 'script' && node.attrs.src === new URL(programme.url).pathname).length
 const declarations = corporateProgrammeVersions.map(programme => ({ programme, count: declarationCount(programme) }))
 need(declarationCount(sharedCorporateProgramme) === 1 && declarations.reduce((total, { count }) => total + count, 0) === 1, 'current declared careers programme changed')
 // Discovery only: visibility, activation and complete corporate authority
 // remain unqualified. Original bytes are retained and no role is published.
 return declarations.find(({ count }) => count === 1).programme
}
async function callback(io,operation){
 let abort;const aborted=new Promise((_,reject)=>{abort=()=>reject(io.signal.reason);io.signal.addEventListener('abort',abort,{once:true})})
 try{io.check();const result=await Promise.race([Promise.resolve().then(()=>{io.check();return operation()}),aborted]);io.check();return result}catch(error){io.check();throw error}finally{io.signal.removeEventListener('abort',abort)}
}
function capturedOptions(original){
 const caller=original.signal;caller?.throwIfAborted();const cache=new Map([['signal',caller]])
 return new Proxy(original,{get(target,key){caller?.throwIfAborted();if(cache.has(key))return cache.get(key);try{const value=Reflect.get(target,key,target);caller?.throwIfAborted();cache.set(key,value);return value}catch(error){caller?.throwIfAborted();throw error}}})
}
export async function runCurrentObservedJkFenner(options={},entry=beginCurrentDeadline()){
 options=capturedOptions(options)
 const maxRequests=options.maxRequests??64,cap=options.maxJobs??null
 need(Number.isSafeInteger(maxRequests)&&maxRequests>0&&maxRequests<=128&&(cap===null||Number.isSafeInteger(cap)&&cap>=0),'invalid current observation bounds')
 need(options.collectionBudgetMs===undefined||Number.isSafeInteger(options.collectionBudgetMs)&&options.collectionBudgetMs>0&&options.collectionBudgetMs<=90000,'invalid current collection bounds')
 const io=createCurrentReader(options,[[profile.homeURL,'html'],[profile.careersURL,'html'],[profile.frameURL,'html'],...approvedProgrammes.map(p=>[p.url,'script']),[profile.configURL,'json'],[profile.listingURL,'json']],{maxReads:maxRequests,entry,roleURL:url=>/^https:\/\/mservices\.zinghr\.com\/recruitmentnext\/v1\/CareerConfiguration\/GetCareerRequisitionById\?CareerKey=d810dada-6d41-4a51-8243-c748e3835713&RequisitionId=[a-f0-9]{24}$/.test(url)})
 let completionReady=false
 const audit={source:profile.source,recordKind:'vacancy-rows',productionWrites:false,publisherProgramsExecuted:false,applicationInteractions:0,corporateProgrammeQualified:false,wholeBrowserProgrammeQualified:false,corporateNativeHandoffVisibilityQualified:false,fullCriteriaQualified:false,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null,qualifiedIndiaRecords:0,publicReadProvenance:profile.publicReadProvenance,holds:profile.holds,opening:null,closing:null,heldRecords:[]}
 try{
  const first=await io.read(profile.homeURL)
  if([historical.homeSHA256,december.homeSHA256].includes(first.sha256)){
   // Retain exact original metadata-bearing deployment compatibility, reusing
   // the actual first homepage response without another physical request.
   let used=false;const transport=options.fetchImpl??globalThis.fetch
   const jobs=await runCurrentNativeData({...options,fetchImpl:async(url,init)=>{if(!used&&url===profile.homeURL){used=true;return Object.defineProperty(new Response(Buffer.from(first.bodyBase64,'base64'),{status:first.status,headers:first.headers}),'url',{value:first.url})}return transport(url,init)}})
   io.check();completionReady=true;return jobs
  }
  need(declaredCurrentHome(first.text),'whole current corporate homepage authority changed')
  const acquire=async(home, expectedCorporateProgramme)=>{
   const originals=[{url:profile.homeURL,...home}],careers=await io.read(profile.careersURL),corporateProgramme=declaredCareers(careers.text);originals.push({url:profile.careersURL,...careers})
   need(!expectedCorporateProgramme || corporateProgramme === expectedCorporateProgramme, 'closing declared careers programme changed')
   const frame=await io.read(profile.frameURL);need(frame.sha256===profile.frameSHA256,'whole native document programme changed');originals.push({url:profile.frameURL,...frame})
   for(const p of [sharedCorporateProgramme, corporateProgramme, ...nativeProgrammes]){need((p.url.startsWith('https://jkfenner.com/')?careers.text:frame.text).includes(new URL(p.url).pathname),'literal programme declaration changed');const page=await io.read(p.url);need(page.sha256===p.sha256,'whole native or corporate programme changed');originals.push({url:p.url,...page})}
   const config=await io.read(profile.configURL),configuration=JSON.parse(config.text);need(configuration.code===1&&configuration.data?.careerKey===profile.careerKey&&sha(JSON.stringify(ordered(configuration)))===profile.configCanonicalSHA256,'whole native account configuration changed');originals.push({url:profile.configURL,...config})
   const listing=await io.read(profile.listingURL,{method:'POST',body:JSON.stringify(profile.listingBody)}),envelope=JSON.parse(listing.text),data=envelope.data
   need(envelope.code===1&&Number.isSafeInteger(data?.count)&&data.count>0&&data.count<=12&&Array.isArray(data.requisitionList)&&data.requisitionList.length===data.count,'native finite observed listing changed; zero is not qualified')
   originals.push({url:profile.listingURL,...listing});const ids=new Set(),details=[]
   for(const row of data.requisitionList){const id=row.requisitionId;need(/^[a-f0-9]{24}$/.test(id)&&!ids.has(id),'native listing identity changed');ids.add(id);const url=detailURL(id);io.allowNativeDetail(url);const page=await io.read(url),detail=JSON.parse(page.text);need(detail.code===1&&detail.data?.requisitionId===id&&detail.data?.jobProperties?.jobReferenceTitle===row.jobProperties?.jobReferenceTitle,'native complete detail identity changed');originals.push({url,...page});details.push({id,row,envelope:detail})}
   return{originals,corporateProgramme,configuration,listing:envelope,details}
  }
  audit.opening=await acquire(first);io.check()
  const closingHome=await io.read(profile.homeURL);need(declaredCurrentHome(closingHome.text),'closing current corporate homepage authority changed');audit.closing=await acquire(closingHome,audit.opening.corporateProgramme)
  need(isDeepStrictEqual(audit.opening.listing,audit.closing.listing)&&isDeepStrictEqual(audit.opening.configuration,audit.closing.configuration),'closing complete native listing/account changed')
  audit.heldRecords=audit.opening.details.map((r,i)=>{const closing=audit.closing.details[i];need(closing?.id===r.id,'closing native role identity changed');return{jobId:r.id,country:null,countryInferredFromCity:false,criteriaComplete:false,sourceDetailComplete:false,nativeListingRecord:r.row,nativeOpeningEnvelope:r.envelope,nativeClosingEnvelope:closing.envelope,reasons:[...profile.holds]}})
  Object.assign(audit,{observedRecordCount:audit.heldRecords.length,observedVacancyCount:audit.heldRecords.length,observedNativeListingClosingEqual:true,nativeDetailClosingEqualityQualified:false,originalDetailURLsComparedOrNormalized:false,closingComparisonScope:'complete literal listing and configuration only; original complete role envelopes retained without interpreting/normalizing document access parameters; criteria remain held',acquisition:io.stats()});io.check()
  for(const fn of[options.onNativeEvidence,options.onAudit])if(typeof fn==='function')await callback(io,()=>fn(structuredClone(audit)))
  if(typeof options.onRecords==='function')await callback(io,()=>options.onRecords([]))
  let jobs=attachInventoryEvidence([],{status:'coverage-gap',surface:profile.careersURL,firstParty:true,listingComplete:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,lifecycleCleanupAllowed:false,verifiedAt:new Date().toISOString(),reason:profile.holds.join('; ')})
  jobs=attachSourceObservationEvidence(jobs,{source:profile.source,recordKind:'vacancy-rows',observedRecordCount:audit.observedRecordCount,observedVacancyCount:audit.observedVacancyCount,sourceScopeComplete:false})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});io.check();completionReady=true;return jobs
 }catch(error){if(isOwnedFailure(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,acquisition:io.stats()},configurable:true});throw error}
 finally{io.close({checkCompletion:completionReady})}
}
