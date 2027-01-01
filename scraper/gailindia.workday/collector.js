import crypto from 'node:crypto'
import {createHTMLTransport} from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {requireNative} from '../../scraper-support/shared/nativeJobPosting.js'
import {readBoard,readGateRecruitmentNotice,readMedicalNotice,readRanchiMedicalNotice,SOURCE,COMPANY,BOARD} from './parser.js'
import {readNativePDF} from './pdf.js'
import {readNativeDocx} from './docx.js'
const ensure=(value,message)=>requireNative(value,'GAIL: '+message)
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex')
const isDocx=url=>/\.docx$/i.test(url)
const endedNoticeKinds=new Set(['walk-in-day-ended','walk-in-days-ended','walk-in-reporting-ended','online-application-window-ended'])
const qualifiedHoldKinds=new Set([...endedNoticeKinds,'advance-recruitment-notice','online-application-window-scheduled','online-application-worksite-unqualified'])
const mime=url=>url===BOARD?'text/html':isDocx(url)
 ?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'application/pdf'

export async function collectNativeNotices(options={}){
 ensure(options.maxJobs==null,'Partial maxJobs is unsupported')
 const clock=new Date((options.now??(()=>new Date().toISOString()))()).toISOString(),stop=new AbortController()
 const signal=AbortSignal.any([...(options.signal?[options.signal]:[]),stop.signal,AbortSignal.timeout(180000)])
 const allowedNotices=new Set(),validateURL=value=>{
  const url=new URL(value)
  const pathname=decodeURIComponent(url.pathname)
  ensure(!url.username&&!url.password&&!url.search&&!url.hash&&url.origin==='https://www.gailonline.com','Unknown public origin/query/credentials')
  ensure(value===BOARD||allowedNotices.has(value)&&/^\/careers\/currentOpnning\/.+\.(?:pdf|docx)$/i.test(url.pathname)
   &&!/application[-_ ]?(?:form|format)|instruction|login|consent|register/i.test(pathname),'Unqualified public notice or application URL')
 }
 const fetchImpl=options.fetchImpl??globalThis.fetch
 const transport=options.transport??createHTMLTransport({validateURL},{signal,fetchImpl:(url,request)=>fetchImpl(url,{...request,headers:{...request.headers,Accept:mime(url)}})})
 const result={source:SOURCE,status:'unknown',qualifiedScope:'Reviewed recent notices, scheduled recruitment notices and supported archived medical notices on the public GAIL vacancy board',
  jobs:[],exclusions:[],elapsedBoardDeadlines:[],archivedMedicalClosures:[],archiveReviewFailures:[],failures:[],retainedResponses:[],observedListingCount:null,candidateDetails:0,nativeReportedTotal:null,pagesFetched:0,
  listingPaginationComplete:false,closingInventoryMatches:false,sourceScopeComplete:false,wholeCompanyScope:false,cleanupAllowed:false,verifiedZeroInventory:false,handoffVerified:false,nativeNoticeInventory:null}
 let reads=0,totalBytes=0
 const failure=(stage,error,row)=>result.failures.push({stage,code:error?.code??null,message:String(error?.message??error).slice(0,400),...(row?{candidate:{id:row.id,title:row.title,url:row.detailURL}}:{})})
 const read=async url=>{
  signal.throwIfAborted();validateURL(url);ensure(++reads<=12,'Public request budget exceeded')
  const packet=await transport(url,{method:'GET',signal,redirect:'manual',credentials:'omit'})
  ensure(packet?.url===url&&packet.bodyComplete===true&&packet.body instanceof Uint8Array&&Number.isInteger(packet.status),'Incomplete native transport response')
  const body=Buffer.from(packet.body),headers=Object.fromEntries(Object.entries(packet.headers??{}).map(([k,v])=>[k.toLowerCase(),v]))
  totalBytes+=body.length;ensure(body.length<=2097152&&totalBytes<=24*1024*1024,'Native response/aggregate byte bound')
  result.retainedResponses.push({url,status:packet.status,headers,bodyBytes:body.length,bodySHA256:hash(body),rawBodyBase64:body.toString('base64'),bodyRepresentation:'complete decoded HTTP response bytes;not compressed wire bytes',requestedAt:packet.requestedAt??null,completedAt:packet.completedAt??null})
  if([401,403,429].includes(packet.status))stop.abort(Error('Public access/rate limit;stop further reads'))
  ensure(packet.status===200,'HTTP '+packet.status+' on public native resource')
  ensure(typeof headers['content-type']==='string'&&headers['content-type'].split(';')[0].trim().toLowerCase()===mime(url),'Native MIME type changed')
  return body
 }
 let listing
 try{
  listing=readBoard(new TextDecoder('utf-8',{fatal:true}).decode(await read(BOARD)),clock)
  result.handoffVerified=true;result.pagesFetched=1;result.listingPaginationComplete=true
  result.nativeNoticeInventory=listing.nativeNoticeInventory;result.observedListingCount=listing.candidates.length;result.candidateDetails=listing.candidates.length
  result.elapsedBoardDeadlines=listing.elapsedBoardDeadlines
  if(listing.nativeNoticeInventory.unknownPostingDateNoticeCards||listing.nativeNoticeInventory.futurePostingDateNoticeCards)failure('native-listing-row',Error('Unknown/future native notice posting dates retained;not a zero inventory'))
  const archived=new Set(listing.archivedMedicalCandidates),archiveClosures=[]
  for(const row of [...listing.candidates,...archived]){
   try{
    ensure(row.id&&row.title&&row.detailURL,'Missing native notice identity or detailed advertisement link')
    allowedNotices.add(row.detailURL);validateURL(row.detailURL)
    const body=await read(row.detailURL)
    let fact
    if(isDocx(row.detailURL))fact=readRanchiMedicalNotice(await readNativeDocx(body,{signal}),row,clock)
    else{
     const pdf=await(options.parsePdf??readNativePDF)(body,{signal})
     fact=row.gateCycle?readGateRecruitmentNotice(pdf,row,clock):readMedicalNotice(pdf,row,clock)
    }
    if(archived.has(row)){
     ensure(fact.excluded&&endedNoticeKinds.has(fact.kind),'Archive notice does not establish an ended schedule')
     archiveClosures.push(fact)
    }else if(fact.excluded)result.exclusions.push(fact);else result.jobs.push(fact)
   }catch(error){
    if(archived.has(row))result.archiveReviewFailures.push({id:row.id,message:String(error?.message??error).slice(0,400)})
    else failure('native-detail',error,row)
    if(signal.aborted)break
   }
  }
  if(!signal.aborted)try{
   const closing=readBoard(new TextDecoder('utf-8',{fatal:true}).decode(await read(BOARD)),clock)
   ensure(closing.fingerprint===listing.fingerprint,'Notice inventory changed during detail check')
   result.closingInventoryMatches=true
   result.archivedMedicalClosures=archiveClosures
   result.nativeNoticeInventory.ageExcludedNoticeCards-=archiveClosures.length
  }catch(error){failure('closing-inventory',error)}
 }catch(error){failure(listing?'native-detail':'native-handoff',error)}
 result.extractedDetailJobs=result.jobs.length;result.excludedDetailJobs=result.exclusions.length
 result.httpReads=reads;result.decodedResponseBytes=totalBytes
 result.status=result.failures.length||result.archiveReviewFailures.length?'partial':'native-reviewed-notice-scope-read'
 options.signal?.throwIfAborted()
 if(!result.jobs.length){
  const allReviewedNoticesHeld=result.closingInventoryMatches&&result.failures.length===0&&(result.candidateDetails>0||result.archivedMedicalClosures.length>0)
   &&result.exclusions.length===result.candidateDetails&&result.exclusions.every(notice=>qualifiedHoldKinds.has(notice.kind))
  if(!allReviewedNoticesHeld)throw Object.assign(Error(COMPANY+' native notice scope has no fully verified current role;cleanup forbidden'),
   {name:'NativeGAILIncompleteError',code:'NATIVE_GAIL_INCOMPLETE',nativeEvidence:result})
  const jobs=[]
  const ended=result.exclusions.filter(notice=>endedNoticeKinds.has(notice.kind)).length
  const scheduled=result.exclusions.filter(notice=>notice.nativeFacts?.applicationWindow?.state==='scheduled').length
  const heldOpen=result.exclusions.length-ended-scheduled
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{...result,lifecycleCleanupAllowed:false},configurable:true})
  return attachInventoryEvidence(jobs,{
   status:'coverage-gap',surface:BOARD,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,
   pagesFetched:result.retainedResponses.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:clock,
   reason:`The reviewed notices reconciled with the board, with ${ended} ended, ${scheduled} scheduled, and ${heldOpen} open pending full role qualification. Older notices include ${result.elapsedBoardDeadlines.length} elapsed board deadlines and ${result.archivedMedicalClosures.length} ended medical schedules verified in the original documents. Employer coverage remains incomplete.`,
  })
 }
 const jobs=result.jobs.map(job=>({...job,nativeCollectionEvidence:result}))
 return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:BOARD,firstParty:result.handoffVerified,listingComplete:false,pagesFetched:result.pagesFetched,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,
  reason:`Reviewed recent and scheduled notices; ${result.nativeNoticeInventory.observedNoticeCards} advertisement cards; ${result.nativeNoticeInventory.ageExcludedNoticeCards} older notices; ${result.nativeNoticeInventory.nonVacancyNoticeCards} administrative notices; ${result.nativeNoticeInventory.unknownPostingDateNoticeCards} unknown posting days; ${result.jobs.length} verified current role details; employer scope incomplete; state=${result.status}`})
}
