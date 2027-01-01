import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {parse} from 'acorn'
import {createCurrentNativeReader} from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const profile=JSON.parse(readFileSync(new URL('./currentNativeProfile20261129.json',import.meta.url),'utf8'))
const SOURCE='zoopplusindia',COMPANY='ZoopPlus India'
export const ZOOP_SHARED_APPLICATION_URL = profile.advertisedApplicationURL
const sha=value=>createHash('sha256').update(value).digest('hex')
const fail=(ok,message)=>{if(!ok)throw Object.assign(Error('ZoopPlus current public data: '+message),{code:'ZOOPPLUS_CURRENT_CONTRACT',failureKind:'parser_or_contract_error',abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const keys=(value,expected)=>plain(value)&&isDeepStrictEqual(Object.keys(value).sort(),[...expected].sort())
const walk=(node,visit)=>{
 if(!node||typeof node!=='object')return
 visit(node)
 for(const value of Object.values(node)){
  if(Array.isArray(value))for(const child of value)walk(child,visit)
  else if(value&&typeof value==='object')walk(value,visit)
 }
}
const member=(node,property)=>node?.type==='MemberExpression'&&!node.computed&&node.property?.name===property
const identifier=(node,name)=>node?.type==='Identifier'&&node.name===name

// Bind the read to the exported careers component's actual queryFn. Merely
// finding an API URL in a string, a dead function or another module is not proof.
// No part of the publisher programme is evaluated.
export function qualifyZoopReadProducer(body){
 fail(typeof body==='string'&&Buffer.byteLength(body)<100000,'invalid careers programme')
 const tree=parse(body,{ecmaVersion:'latest'}),statement=tree.body[0],push=statement?.expression
 fail(tree.body.length===1&&statement.type==='ExpressionStatement'&&push?.type==='CallExpression'&&member(push.callee,'push')&&push.arguments.length===1,'careers programme registration changed')
 const tuple=push.arguments[0]
 fail(tuple.type==='ArrayExpression'&&tuple.elements.length===3&&tuple.elements[1]?.type==='ObjectExpression'&&tuple.elements[2]?.type==='FunctionExpression','careers module tuple changed')
 const modules=tuple.elements[1].properties
 fail(modules.every(node=>node.type==='Property'&&!node.computed&&node.value.type==='FunctionExpression')&&new Set(modules.map(node=>String(node.key.value??node.key.name))).size===modules.length,'ambiguous careers modules')
 const owner=modules.find(node=>String(node.key.value??node.key.name)===profile.nativeModuleId)?.value
 fail(owner&&owner.params.length===3&&owner.params.every((node,index)=>identifier(node,['e','t','s'][index])),'native careers module binding changed')
 const queries=[],fetches=[],maps=[],exports=[]
 walk(owner,node=>{
  if(node.type==='Property'&&(node.key.name??node.key.value)==='queryFn')queries.push(node.value)
  if(node.type==='CallExpression'&&identifier(node.callee,'fetch'))fetches.push(node)
  if(node.type==='CallExpression'&&member(node.callee,'map'))maps.push(node)
  if(node.type==='CallExpression'&&member(node.callee,'d')&&identifier(node.callee.object,'s'))exports.push(node)
 })
 fail(queries.length===1&&queries[0].type==='ArrowFunctionExpression'&&queries[0].async&&queries[0].params.length===0,'native query callback binding changed')
 const query=queries[0],queryFetches=[]
 walk(query,node=>{if(node.type==='CallExpression'&&identifier(node.callee,'fetch'))queryFetches.push(node)})
 fail(fetches.length===1&&queryFetches.length===1&&fetches[0]===queryFetches[0]&&fetches[0].arguments.length===1&&fetches[0].arguments[0].type==='Literal'&&fetches[0].arguments[0].value==='/api/job-positions','native query is not the declared passive same-origin GET')
 const returns=[]
 walk(query,node=>{if(node.type==='ReturnStatement'&&node.argument?.type==='CallExpression'&&member(node.argument.callee,'map'))returns.push(node.argument)})
 fail(returns.length===1&&member(returns[0].callee.object,'results')&&returns[0].arguments.length===1,'native query results projection changed')
 const projection=returns[0].arguments[0]
 fail(projection.type==='ArrowFunctionExpression'&&projection.params.length===1&&projection.params[0].type==='Identifier'&&member(projection.body,'data')&&identifier(projection.body.object,projection.params[0].name),'native card projection changed')
 fail(exports.length===1&&identifier(exports[0].arguments[0],'t')&&exports[0].arguments[1]?.type==='ObjectExpression'&&exports[0].arguments[1].properties.length===1,'native component export changed')
 const exported=exports[0].arguments[1].properties[0]
 fail((exported.key.name??exported.key.value)==='default'&&exported.value.type==='FunctionExpression'&&exported.value.body.body.length===1&&exported.value.body.body[0].type==='ReturnStatement'&&identifier(exported.value.body.body[0].argument,'m'),'native component export target changed')
 fail(maps.some(node=>identifier(node.callee.object,'m')&&node.arguments[0]?.type==='ArrowFunctionExpression'&&body.slice(node.start,node.end).includes('title:e.jobTitle,location:e.location,type:e.type,team:e.team,experience:e.experience')),'native unpaginated card renderer changed')
 fail(sha(body.slice(query.start,query.end))===profile.nativeQuerySHA256&&sha(body.slice(owner.start,owner.end))===profile.nativeModuleSHA256,'reviewed complete native read/component source changed')
 return {apiURL:profile.apiURL,method:'GET',requestOptionsAbsent:true,queryBoundToExportedCareersComponent:true,resultsProjection:'all results[].data before local category filters',paginationAdvertised:false,browserRenderingQualified:false,applicationQualified:false}
}

const exact=(packet,spec)=>packet&&packet.url===spec.url&&packet.sha256===spec.sha256&&typeof packet.body==='string'&&Buffer.byteLength(packet.body)===spec.bytes&&sha(packet.body)===spec.sha256
export function validateZoopCurrentSnapshot(snapshot){
 fail(exact(snapshot?.career,{url:profile.careerURL,bytes:profile.careerBytes,sha256:profile.careerSHA256}),'current official careers frame changed')
 const doc=readNativeDocument(snapshot.career.body)
 const title=doc.nodes(node=>node.tag==='title')
 fail(title.length===1&&title[0].raw==='Career | Join Our Team','official careers title changed')
 const declarations=doc.nodes(node=>node.tag==='script'&&node.attrs.src).map(node=>new URL(node.attrs.src,profile.careerURL).href)
 fail(isDeepStrictEqual(declarations,profile.scriptDeclarations.map(node=>node.url)),'active declared programme identities changed')
 fail(Array.isArray(snapshot.programs)&&snapshot.programs.length===profile.programs.length,'incomplete current declared programmes')
 const programs=new Map(snapshot.programs.map(packet=>[packet.url,packet]))
 fail(programs.size===profile.programs.length&&profile.programs.every(spec=>exact(programs.get(spec.url),spec)),'complete current programme bytes changed')
 return qualifyZoopReadProducer(programs.get(profile.careerProgramURL).body)
}

const recordKeys=['query','folders','createdDate','id','name','modelId','published','meta','data','variations','lastUpdated','firstPublished','testRatio','createdBy','lastUpdatedBy','rev']
const indiaWorksiteCities = new Map([['pune', 'Pune'], ['bengaluru', 'Bengaluru'], ['bangalore', 'Bengaluru']])

export function resolveZoopWorksite(label) {
 if (typeof label !== 'string') return null
 const city = indiaWorksiteCities.get(label.trim().replace(/,\s*india$/i, '').trim().toLowerCase())
 return city ? { city, country: 'India', location: city + ', India' } : null
}

export function projectZoopNativeCards(payload,{closing=payload,now=new Date().toISOString()}={}){
 fail(keys(payload,['results'])&&Array.isArray(payload.results)&&payload.results.length<=1000,'native results/continuation shape changed')
 fail(keys(closing,['results'])&&isDeepStrictEqual(payload,closing),'native card data changed during closing')
 const seen=new Set()
 return payload.results.map(record=>{
  fail(keys(record,recordKeys)&&/^[\da-f]{32}$/i.test(record.id)&&!seen.has(record.id.toLowerCase()),'missing or duplicate native card identity')
  seen.add(record.id.toLowerCase())
  fail(record.modelId===profile.modelId&&record.published==='published'&&Array.isArray(record.query)&&record.query.length===0&&Array.isArray(record.folders)&&record.folders.length===0&&keys(record.variations,[])&&record.testRatio===1,'native model, publication, audience or variation changed')
  fail(keys(record.meta,['kind','lastPreviewUrl'])&&record.meta.kind==='data'&&record.meta.lastPreviewUrl==='','native record metadata changed')
  fail(keys(record.data,profile.dataKeys)&&profile.dataKeys.every(key=>typeof record.data[key]==='string'&&record.data[key].trim()&&record.data[key].length<500)&&record.name===record.data.jobTitle,'native card fields or title binding changed')
  fail(['createdDate','lastUpdated','firstPublished'].every(key=>Number.isSafeInteger(record[key])&&record[key]>=0)&&['createdBy','lastUpdatedBy','rev'].every(key=>typeof record[key]==='string'&&record[key]),'native CMS metadata shape changed')
  const data=record.data,closingRecord=closing.results.find(value=>value.id===record.id),card=structuredClone(record)
  const worksite=resolveZoopWorksite(data.location)
  return {source:SOURCE,company:COMPANY,title:data.jobTitle,jobId:record.id,requisitionId:null,department:data.jobCategory,team:data.team,
   location:worksite?.location??data.location,city:worksite?.city??null,country:worksite?.country??null,sourceCountryScopeUnresolved:!worksite,
   sourceNativeLocationText:data.location,employmentType:data.type,experienceRequired:data.experience,
   minimumQualification:null,preferredQualification:null,requiredSkills:[],jobDescription:null,postingDate:null,closingDate:null,
   companyCareerPage:profile.careerURL,sourceUrl:null,applyUrl:null,link:null,applicationUrlIsGeneric:true,scrapedAt:now,
   sourceDetailComplete:false,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,nativeRoleClosingReconciled:true,
   sourceAvailabilityVerified:false,sourceRenderedCriteriaComplete:false,sourceApplicationQualificationComplete:false,
   nativeSourceRecord:{nativeRecord:card,nativeClosingRecord:structuredClone(closingRecord),nativeAdvertisedApplicationURL:ZOOP_SHARED_APPLICATION_URL,
    nativePublicRosterURL:profile.careerURL+'#open-positions',nativeReadSurface:profile.apiURL,nativeWorkCountry:null,nativePostingDate:null,companyGlobalTotal:null,companyIndiaTotal:null,
    countryInferenceUsed:Boolean(worksite),countryEvidence:worksite?'exact-published-worksite-city':null,
    CMSTimestampsUsedAsPostingDate:false,fullCriteriaPublished:false,applicationQualified:false,browserRenderingQualified:false}}
 })
}

function attachHeldEvidence(jobs,{opening=null,closing=null,stats={requests:0},verifiedAt,capApplied=false}={}){
 const count=opening===null?null:opening.payload.results.length
 const observedIndiaWorksites=opening===null?null:opening.payload.results.filter(record=>resolveZoopWorksite(record.data.location)).length
 const unresolvedWorksites=count===null?null:count-observedIndiaWorksites
 const observation={source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:count,observedVacancyCount:count,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null}
 const audit={...observation,observedGlobalRecords:count,observedIndiaWorksites,unresolvedWorksites,configuredBoardComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,
  nativeInventoryPaired:Boolean(opening&&closing),browserRenderingQualified:false,applicationQualified:false,sourceRenderedCriteriaComplete:false,
  sourceAvailabilityVerified:false,nativeProducerComplete:false,companyInventoryComplete:false,capApplied,opening,closing,transport:stats,
  reasons:count===null?['caller-cap-zero-no-public-reads','inventory-unobserved']:[...(unresolvedWorksites ? ['native-work-country-unresolved'] : []),'native-full-criteria-unpublished','native-application-context-unqualified','browser-rendering-unqualified','company-inventory-unqualified','CMS-timestamps-not-role-posting-dates'],verifiedAt}
 if(count!==null)attachSourceObservationEvidence(jobs,observation)
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 Object.defineProperty(jobs,'nativeInventoryEvidence',{value:audit,configurable:true})
 if(count!==null)Object.defineProperty(jobs,Symbol.for('jobverify.verified-recruitment-observations'),{value:{...observation,nativeRecords:count,lifecycleCleanupAllowed:false}})
 return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:profile.careerURL,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,
  pagesFetched:stats.requests,reportedTotal:null,indiaFacetCount:null,verifiedAt,reason:[...(opening&&capApplied?['caller-cap-after-paired-native-observation']:[]),...audit.reasons].join('; ')})
}

// A consumer callback cannot extend ownership of the reader's source deadline
// or delay caller cancellation. The reader remains the authority for both
// failures; the local timer only asks that owner to check its elapsed deadline.
function awaitAuditCallback(callback,audit,{reader,caller,sourceStarted}){
 return new Promise((resolve,reject)=>{
  let timer,settled=false
  const cleanup=()=>{clearTimeout(timer);caller?.removeEventListener('abort',abort)}
  const settle=(finish,value)=>{if(settled)return;settled=true;cleanup();finish(value)}
  const check=()=>{try{reader.check();return true}catch(error){settle(reject,error);return false}}
  const abort=()=>{if(check())settle(reject,caller.reason)}
  const deadline=()=>{if(check())timer=setTimeout(deadline,1)}
  caller?.addEventListener('abort',abort,{once:true})
  if(!check())return
  const remaining=reader.stats().sourceTimeoutMs-(performance.now()-sourceStarted)
  timer=setTimeout(deadline,Math.max(0,remaining))
  let pending
  try{pending=callback(structuredClone(audit))}catch(error){if(check())settle(reject,error);return}
  // Always attach both handlers, including when callback invocation aborts
  // synchronously. A later callback rejection cannot become unhandled.
  Promise.resolve(pending).then(value=>{if(!settled&&check())settle(resolve,value)},error=>{if(!settled&&check())settle(reject,error)})
 })
}

export async function runCurrentZoopNative(options={}){
 options.signal?.throwIfAborted()
 const now=typeof options.now==='function'?options.now():options.now??new Date().toISOString(),maxJobs=options.maxJobs??Infinity
 fail(Number.isFinite(+new Date(now)),'invalid observation time')
 fail(maxJobs===Infinity||Number.isSafeInteger(maxJobs)&&maxJobs>=0,'invalid caller cap')
 fail(options.onAudit===undefined||typeof options.onAudit==='function','invalid audit callback')
 if(maxJobs===0)return attachHeldEvidence([],{verifiedAt:now,capApplied:true})
 const sourceStarted=performance.now(),reader=createCurrentNativeReader(options,{source:SOURCE,admitted:[[profile.careerURL,'html'],[profile.apiURL,'json'],...profile.programs.map(spec=>[spec.url,'javascript'])]})
 try{
  const snapshot=async()=>{
   const career=await reader.read(profile.careerURL)
   fail(exact(career,{url:profile.careerURL,bytes:profile.careerBytes,sha256:profile.careerSHA256}),'current official careers frame changed')
   const programs=[]
   for(const spec of profile.programs){const packet=await reader.read(spec.url);fail(exact(packet,spec),'complete declared programme bytes changed');programs.push(packet)}
   const nativeReadProof=validateZoopCurrentSnapshot({career,programs}),data=await reader.read(profile.apiURL),payload=JSON.parse(data.body)
   projectZoopNativeCards(payload,{now})
   return {career,programs,data,payload,nativeReadProof}
  }
  const opening=await snapshot(),closing=await snapshot(),all=projectZoopNativeCards(opening.payload,{closing:closing.payload,now})
  reader.check()
  const jobs=attachHeldEvidence(all.slice(0,maxJobs),{opening,closing,stats:reader.stats(),verifiedAt:now,capApplied:maxJobs<all.length})
  if(options.onAudit)await awaitAuditCallback(options.onAudit,jobs.nativeCollectionEvidence,{reader,caller:options.signal,sourceStarted})
  reader.check()
  return jobs
 }finally{reader.close()}
}
