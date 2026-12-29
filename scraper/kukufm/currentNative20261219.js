import {isDeepStrictEqual as same} from 'node:util'
import {readNativeDocument,activeHead,activeIframeDeclarations} from '../../scraper-support/utils/activeNativeHtml.js'
import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {beginCurrentDeadline,createCurrentReader,sha,need,modelSHA} from './currentRead20261219.js'
import {readKukuProtocol} from './currentProtocol20261219.js'
import {readKukuBoard as readHistoricalBoard} from './currentProtocol20261121.js'
import {nativeKukuInstant} from './nativeData20261115.js'
import profile from './currentProfile20261219.json' with {type:'json'}
import reviewedRoleFingerprints from './reviewedNativeRoleFingerprints20261228.json' with {type:'json'}
const BOARD=profile.native.url,API='https://api.pyjamahr.com',APP='https://app.pyjamahr.com',UUID='8B92017E1E',clone=structuredClone
const json=text=>{const p=readLiteralModel(text);need(p.validJSON,'strict complete original native JSON required');return clone(p.value)}
const viewURL=id=>APP+'/careers?company=Kuku%20FM&job_id='+id+'&company_uuid='+UUID+'&utm_source=DIRECT&source=DIRECT&isHeaderVisible=true'
const detailURL=id=>API+'/api/career/jobs/'+id+'/?company_uuid='+UUID+'&is_careers_page=false'
const listingURL=API+'/api/career/jobs/?company_uuid='+UUID+'&page=1&is_careers_page=true'
const corporateDeployments=[profile.corporate,...profile.corporate.alternateDeployments]
const reviewedRoles=new Map([...profile.roles,...reviewedRoleFingerprints].map(role=>[role.id,role]))
const matchesReviewed=(actual,original,fingerprint)=>fingerprint===undefined?same(actual,original):modelSHA(actual)===fingerprint
const originalResponse=p=>Object.defineProperties(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),{url:{value:p.url},redirected:{value:false}})
function allowed(url,kind){
 try{const u=new URL(url);if(u.username||u.password||u.hash)return false
  if(kind==='script')return u.origin===APP&&/^\/_next\/static\/chunks\/(?:pages\/)?[a-zA-Z0-9_-]+\.js$/.test(u.pathname)||corporateDeployments.some(p=>p.iframeProgramme.url===url)
  if(kind==='html')return url===BOARD||url===profile.corporate.url||/^\d+$/.test(u.searchParams.get('job_id')??'')&&url===viewURL(Number(u.searchParams.get('job_id')))
  if(kind!=='json'||u.origin!==API)return false
  if(/^\d+$/.test(u.pathname.match(/^\/api\/career\/jobs\/(\d+)\/$/)?.[1]??''))return url===detailURL(Number(u.pathname.split('/')[4]))
  return pageURL(url,Number(u.searchParams.get('page')??1),true)
 }catch{return false}
}
function pageURL(url,page,back=false){
 if(typeof url!=='string')return false
 try{const u=new URL(url),keys=[...u.searchParams.keys()].sort();return u.href===url&&u.origin===API&&u.pathname==='/api/career/jobs/'&&u.searchParams.get('company_uuid')===UUID&&u.searchParams.get('is_careers_page')==='true'&&(u.searchParams.get('page')===String(page)&&keys.join(',')==='company_uuid,is_careers_page,page'||back&&page===1&&!u.searchParams.has('page')&&keys.join(',')==='company_uuid,is_careers_page')}catch{return false}
}
function boardModel(html){need(sha(html)===profile.native.sha256,'complete original current native board context changed')
 const doc=readNativeDocument(html),carriers=doc.nodes(n=>n.tag==='script'&&n.attrs.id==='__NEXT_DATA__');need(carriers.length===1&&same(carriers[0].attrs,{id:'__NEXT_DATA__',type:'application/json'}),'original current board data owner changed')
 const model=json(carriers[0].raw);need(same(model,profile.native.model)&&same(activeHead(html),profile.native.head),'current native employer/build/query context changed')
 need(same(doc.nodes(n=>n.tag==='script'&&n.attrs.src).map(n=>n.attrs),profile.native.scriptDeclarations),'complete native executable declaration cohort changed')
 return{company:clone(model.props.pageProps.companyDetails),model,programs:profile.native.programmes}
}
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function nativeRole(api,html,row,company){
 const expected=reviewedRoles.get(row.id),holds=[]
 if(!expected)holds.push('unreviewed-complete-native-role-model')
 const doc=readNativeDocument(html,{sourceRanges:true}),carriers=doc.nodes(n=>n.tag==='script'&&n.attrs.id==='__NEXT_DATA__')
 need(carriers.length===1&&same(carriers[0].attrs,{id:'__NEXT_DATA__',type:'application/json'}),'original public role data owner changed')
 const carrier=carriers[0],slot=html.indexOf(carrier.raw,carrier.sourceStart),ssr=json(carrier.raw),job=ssr.props?.pageProps?.job,nonJob=clone(ssr);delete nonJob.props?.pageProps?.job
 if(slot<0||html.lastIndexOf(carrier.raw)!==slot||!expected||sha(html.slice(0,slot)+'<NATIVE_JSON_DATA_SLOT>'+html.slice(slot+carrier.raw.length))!==expected.envelopeSHA256)holds.push('public-role-original-active-context-unqualified')
 if(!expected||!matchesReviewed(nonJob,expected.nonJobSSR,expected.nonJobSSRSHA256)||!same(ssr.props?.pageProps?.companyDetails,company))holds.push('public-role-native-employer-query-context-unqualified')
 if(!expected||!matchesReviewed(api,expected.nativeModel,expected.nativeModelSHA256))holds.push('unreviewed-whole-native-criteria-country-date-question-model')
 if(!same(job,api))holds.push('complete-native-API-public-SSR-model-conflict')
 for(const key of['id','title','country','location','other_locations','department_name','published_internally','min_experience','max_experience','workplace_type'])if(!same(row[key],api?.[key]))holds.push('native-listing-detail-conflict:'+key)
 if(api?.country!=='India'||!/(?:^|[,;\s])India$/u.test(api?.location??''))holds.push('explicit-native-India-worksite-unqualified')
 return{id:row.id,row:clone(row),nativeSourceRecord:api,nativeSSRModel:ssr,sourcePublicURL:viewURL(row.id),qualificationHolds:holds,nativeDataQualified:holds.length===0,sourceDetailComplete:holds.length===0,sourceRenderedCriteriaComplete:false,sourceApplicationQualificationComplete:false}
}

// First response is physically acquired once under the entry's absolute clocks.
// Publisher declarations select the historical or current parser, never `now`.
export async function dispatchCurrentKuku(options,legacy){
 const entry=beginCurrentDeadline();let caller,io,ready=false,physicalFailure
 const captured=new Map(),raw=[]
 let audit={source:'kukufm',recordKind:'vacancy-rows',sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null,observedRecordCount:null,observedVacancyCount:null,rawPublisherResponses:raw,observations:[]}
 try{
  caller=options.signal;captured.set('signal',caller);caller?.throwIfAborted()
  for(const key of['fetchImpl','fetchPage','fetchText','fetchJson','fetchDocument','probeUrl','fetchBrowserText','fetchBrowserJson','fetchProtocolTolerantText']){captured.set(key,options[key]);caller?.throwIfAborted()}
  need(![...captured].some(([key,value])=>!['signal','fetchImpl'].includes(key)&&value!=null),'original HTTP Response transport required; body-only callback rejected')
  if(captured.get('fetchImpl')!=null&&typeof captured.get('fetchImpl')!=='function')throw TypeError('Kuku original HTTP Response fetchImpl must be a function')
  const snapshot=new Proxy(options,{get(target,key){return captured.has(key)?captured.get(key):Reflect.get(target,key,target)}})
  const maxJobs=snapshot.maxJobs;caller?.throwIfAborted();need(maxJobs===undefined||maxJobs===Infinity,'capped output cannot reconcile current native cohort')
  io=createCurrentReader(snapshot,[[BOARD,'html']],{maxReads:72,learnedURL:allowed,entry})
  const read=async(url,kind)=>{if(url!==BOARD)io.allowDeclared(url,kind);try{const page=await io.read(url);raw.push({requestedURL:url,kind,...page});io.check();return page}catch(error){if(io.isObservedHTTPError(error))physicalFailure=error;throw error}}
  const first=await read(BOARD,'html'),firstDoc=readNativeDocument(first.text)
  const oldCard=firstDoc.nodes(n=>n.tag==='script'&&/^\/_next\/static\/chunks\/2113-[a-zA-Z0-9]+\.js$/.test(n.attrs.src??''))
  io.check()
  if(oldCard.length===1){
   readHistoricalBoard(first.text);io.check()
   let reused=false;const remaining=io.remainingMs()
   const forward=new Proxy(snapshot,{get(target,key){if(key==='sourceTimeoutMs')return remaining;if(key==='fetchImpl')return async url=>{io.check();if(!reused){need(url===BOARD,'first original response ownership changed');reused=true;return originalResponse(first)}const kind=url.startsWith(API)?'json':url.includes('/_next/')?'script':'html';return originalResponse(await read(url,kind))};return Reflect.get(target,key,target)}})
   // The actual remaining absolute budget is checked by io on every physical read
   // and after legacy completion; its first physical entity is already complete.
   const jobs=await legacy(forward);io.check();ready=true;return jobs
  }
  const observedOption=snapshot.now;caller?.throwIfAborted();const observedAt=typeof observedOption==='function'?observedOption():observedOption??new Date().toISOString();io.check();const observedInstant=nativeKukuInstant(observedAt,true),observedStart=performance.now()
  audit={...audit,startedAt:new Date().toISOString(),nativeOpening:null,nativeClosing:null,wholeNativeRoleModelsClosingReconciled:false,publicInventoryComplete:false,sourceCorporateBindingQualified:false,sourceFormalLegalEntityQualified:false,sourceRenderedCriteriaComplete:false,sourceApplicationQualificationComplete:false,activeApplyVerified:false,applicationInteractions:0,applicationSubmissions:0,downloadedJavaScriptExecuted:false,sourceEvidenceScope:'native-role-criteria-as-data-only',holds:profile.holds}
  let corporateFingerprint
  const acquire=async(phase,initial)=>{
   const cohort={board:null,pages:[],rows:[],models:[]};audit[phase]=cohort
   const board=boardModel((initial??await read(BOARD,'html')).text);cohort.board=board
   const company=await read(profile.corporate.url,'html'),deployment=corporateDeployments.find(p=>p.sha256===company.sha256)
   need(deployment&&same(activeHead(company.text),profile.corporate.head)&&same(activeIframeDeclarations(company.text),profile.corporate.frames),'current whole corporate iframe context changed')
   need(corporateFingerprint===undefined||corporateFingerprint===company.sha256,'current whole corporate iframe context changed during closing')
   corporateFingerprint=company.sha256
   const programme=deployment.iframeProgramme
   const scripts=readNativeDocument(company.text).nodes(n=>n.tag==='script'&&n.attrs.src&&!Object.hasOwn(n.attrs,'nomodule')
    &&new URL(n.attrs.src,profile.corporate.url).href===programme.url)
   need(scripts.length===1,'active corporate iframe consumer declaration changed')
   const frame=await read(programme.url,'script');need(frame.sha256===programme.sha256,'complete authored iframe consumer changed')
   const programmes=[];for(const p of board.programs){const r=await read(p.url,'script');need(r.sha256===p.sha256,'complete reviewed current public programme changed');programmes.push({url:p.url,body:r.text})}
   const protocol=readKukuProtocol(board,programmes,io.check);io.check();need(protocol.listingURL===listingURL,'connected current listing authority changed');cohort.protocol=protocol
   let next=protocol.listingURL,count=null;const seen=new Set()
   for(let page=1;next;page++){
    need(page<=8&&pageURL(next,page),'bounded exact native pagination required');const value=json((await read(next,'json')).text);cohort.pages.push(value)
    need(Object.keys(value).sort().join(',')==='count,next,previous,results'&&Number.isSafeInteger(value.count)&&value.count>=0&&value.count<=80&&Array.isArray(value.results),'whole native listing schema changed')
    if(count===null)count=value.count;need(value.count===count&&(page===1?value.previous===null:pageURL(value.previous,page-1,true)),'native count/backlink continuity changed')
    for(const row of value.results){need(Number.isSafeInteger(row?.id)&&row.id>0&&typeof row.title==='string'&&row.title.trim()&&!seen.has(row.id),'unique native listing identity required');seen.add(row.id);cohort.rows.push(row)}
    need(cohort.rows.length<=count&&(value.next===null||typeof value.next==='string'&&value.results.length>0),'native next page contract changed');next=value.next
   }
   need(cohort.rows.length===count,'native pagination incomplete')
   const selected=cohort.rows.filter(r=>r.country==='India'&&r.published_internally===false).slice(0,profile.selectionLimit)
   for(const row of selected){const api=json((await read(detailURL(row.id),'json')).text),page=await read(viewURL(row.id),'html');cohort.models.push(nativeRole(api,page.text,row,board.company));io.check()}
   return cohort
  }
  const opening=await acquire('nativeOpening',first),closing=await acquire('nativeClosing');io.check()
  audit.publicInventoryComplete=same(opening.pages,closing.pages)&&same(opening.rows,closing.rows);audit.wholeNativeRoleModelsClosingReconciled=same(opening.models,closing.models)
  audit.observedRecordCount=opening.rows.length;audit.observedVacancyCount=opening.rows.length
  const jobs=[]
  audit.observations=opening.rows.map(row=>{
   const model=opening.models.find(m=>m.id===row.id),current=closing.models.find(m=>m.id===row.id),closingRow=closing.rows.find(r=>r.id===row.id),holds=model?[...model.qualificationHolds]:['native-detail-unhydrated-output-budget']
   if(!same(row,closingRow)||model&&!same(model,current))holds.push('same-role-closing-model-changed')
   if(model?.nativeDataQualified){const created=nativeKukuInstant(model.nativeSourceRecord.created_at),expires=nativeKukuInstant(model.nativeSourceRecord.valid_through);if(created>observedInstant||expires<created)holds.push('native-chronology-unqualified')}
   const qualified=!!model&&model.nativeDataQualified&&current?.nativeDataQualified&&holds.length===0
   if(qualified){const j=model.nativeSourceRecord,expires=Date.parse(j.valid_through);if(!Number.isFinite(expires)||expires<=Date.parse(observedAt))holds.push('native-expiry-unqualified');else jobs.push({source:'kukufm',company:'Kuku FM',companyName:'Kuku FM',jobId:String(j.id),requisitionId:null,title:j.title,country:j.country,countryCode:'IN',location:j.location,city:null,state:null,sourceUrl:model.sourcePublicURL,applyUrl:null,link:model.sourcePublicURL,jobDescription:j.description+'\n<h3>Complete original native role data and screening questions</h3><pre>'+escape(JSON.stringify(j,null,2))+'</pre>',sourceDescription:j.description,sourceNativeRecord:clone(j),sourceNativeSSR:clone(model.nativeSSRModel),sourceNativeQuestions:clone(j.job_screening_questions),sourceNativeCompany:clone(opening.board.company),postingDate:null,postedAt:null,sourcePostingDatePublished:false,sourceNativeCreatedAt:j.created_at,closingDate:j.valid_through,sourceNativeValidThrough:j.valid_through,scrapedAt:observedAt,sourceEvidenceScope:'native-role-criteria-as-data-only',sourceDetailComplete:true,sourceNativeTextComplete:true,sourceRenderedCriteriaComplete:false,sourceCorporateBindingQualified:false,sourceFormalLegalEntityQualified:false,sourceApplicationQualificationComplete:false,activeApplyVerified:false,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false})}
   return{id:row.id,sourceNativeListingRecord:clone(row),closingNativeListingRecord:clone(closingRow),opening:model??null,closing:current??null,qualified:qualified&&holds.length===0,qualificationHolds:holds}
  })
  audit.returnedIndiaJobs=jobs.length;audit.unhydratedNativeRecordCount=opening.rows.length-opening.models.length;audit.nativeReads=[io.stats()];audit.completedAt=new Date().toISOString()
  for(const[key,value]of[['onRecords',audit.observations],['onAudit',audit]]){const observer=snapshot[key];caller?.throwIfAborted();if(observer!==undefined){need(typeof observer==='function','invalid native observer');await boundedObserver(observer,clone(value),caller,io);io.check()}}
  const finalInstant=observedInstant+BigInt(Math.ceil(performance.now()-observedStart))*1000n
  for(let i=jobs.length-1;i>=0;i--)if(nativeKukuInstant(jobs[i].sourceNativeValidThrough)<=finalInstant){const observation=audit.observations.find(o=>String(o.id)===jobs[i].jobId);observation.qualified=false;observation.qualificationHolds.push('native-expiry-crossed-final-observer');jobs.splice(i,1)}
  audit.returnedIndiaJobs=jobs.length
  attachSourceObservationEvidence(jobs,audit);Object.defineProperties(jobs,{nativeCollectionEvidence:{value:audit},sourceAudit:{value:audit}})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:BOARD,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:opening.pages.length+closing.pages.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:observedAt,reason:profile.holds.join('; ')});io.check();ready=true;return jobs
 }catch(originalFailure){
  caller?.throwIfAborted();let error=physicalFailure??originalFailure;if(!physicalFailure)try{io?.check()}catch(deadlineFailure){error=deadlineFailure}
  if(error&&typeof error==='object'&&Object.isExtensible(error)){audit.nativeReads=io?[io.stats()]:[];for(const key of['nativeCollectionEvidence','recruitmentObservations'])if(!Object.hasOwn(error,key))Object.defineProperty(error,key,{value:audit,configurable:true})}
  caller?.throwIfAborted();throw error
 }finally{io?.close({checkCompletion:ready});caller?.throwIfAborted()}
}
async function boundedObserver(fn,value,caller,io){
 caller?.throwIfAborted();io.check();let abort
 try{await Promise.race([Promise.resolve().then(()=>{io.check();return fn(value)}),new Promise((_,reject)=>{abort=()=>reject(io.signal.reason);io.signal.addEventListener('abort',abort,{once:true});if(io.signal.aborted)abort()})]);caller?.throwIfAborted();io.check()}
 finally{if(abort)io.signal.removeEventListener('abort',abort)}
}
