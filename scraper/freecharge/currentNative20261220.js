import {isDeepStrictEqual as same} from 'node:util'
import {beginCurrentDeadline,checkCurrentEntry,createCurrentReader,need} from './currentRead20261220.js'
import {waitCurrentValue} from './currentAwait20261220.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {nativeLocationCountryName} from '../../scraper-support/shared/nativeJobPosting.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const CAREERS='https://careers.freecharge.in/',ORIGIN='https://freecharge.ripplehire.com',TOKEN='IoV5vvUSMKLwmaa1Suou',BOARD=ORIGIN+'/candidate/?token='+TOKEN+'&source=CAREERSITE',LIST=ORIGIN+'/candidate/candidatejobsearch'
const body=new URLSearchParams({careerSiteUrlParams:JSON.stringify({page:0,search:'*:*',token:TOKEN,source:'CAREERSITE',pagesize:10}),lang:'en'}).toString()
const detailURL=id=>ORIGIN+'/candidate/candidatejobdetail?'+new URLSearchParams({token:TOKEN,jobSeq:id,source:'CAREERSITE',lang:'en'})
const one=(nodes,label)=>{need(nodes.length===1,label+' unavailable/ambiguous');return nodes[0]},norm=s=>String(s??'').replace(/\s+/g,' ').trim()
function publisher(html){const d=readNativeDocument(html),titles=d.nodes(n=>n.tag==='title');need(one(titles,'careers title').raw.trim()==='Careers at Freecharge','current corporate employer differs');const anchors=d.nodes(n=>n.tag==='a'&&n.attrs.href===BOARD+'#list');need(anchors.length>0&&anchors.every(n=>d.text(n)==='Explore Opportunities'),'current exact public employer handoff differs');need(d.nodes(n=>n.tag==='h1'&&d.text(n)==='Grow Your Career While We Revolutionize Payments').length===1,'current corporate careers identity differs');return{title:titles[0].raw,handoffs:anchors.map(n=>({href:n.attrs.href,label:d.text(n)}))}}
function board(html){const d=readNativeDocument(html);need(one(d.nodes(n=>n.tag==='title'),'native title').raw==='Freecharge Careers | Latest jobs at Freecharge - Ripplehire.com','native employer differs');for(const[id,value]of[['token',TOKEN],['source','CAREERSITE'],['lang','en']])need(one(d.nodes(n=>n.tag==='input'&&n.attrs.id===id),'native '+id).attrs.value===value,'native public tenant binding differs');return{title:d.nodes(n=>n.tag==='title')[0].raw,token:TOKEN,source:'CAREERSITE',lang:'en'}}
function listing(text){const data=JSON.parse(text);need(data&&Array.isArray(data.jobVoList)&&data.jobVoList.length<=10&&Number.isSafeInteger(data.totalJobCount)&&data.totalJobCount>=data.jobVoList.length&&data.startJobIndex===0&&data.maxJobSize===10,'native first listing/count differs');const seen=new Set();for(const row of data.jobVoList){need(typeof row.jobSeq==='string'&&/^\d{1,12}$/.test(row.jobSeq)&&!seen.has(row.jobSeq)&&typeof row.jobTitle==='string'&&norm(row.jobTitle)&&typeof row.locations==='string','native record identity differs');seen.add(row.jobSeq)}return data}
function criteria(html){
 need(typeof html==='string'&&norm(html),'missing-native-criteria')
 const d=readNativeDocument(html),root=one(d.nodes(n=>n.tag==='root'),'native criteria tree'),nodes=[]
 function walk(n,path=[]){if(typeof n==='string')return;nodes.push({node:n,path});for(const child of n.children??[])walk(child,[...path,n])}walk(root)
 for(const{node:n,path}of nodes){
  if(n.tag==='root')continue
  need(['p','div','span','strong','b','em','i','br','ul','ol','li','a','h1','h2','h3','h4','table','tbody','tr','th','td'].includes(n.tag),'unread-native-criteria-content')
  for(const key of Object.keys(n.attrs??{}))need(['style','class','colspan','rowspan'].includes(key)||n.tag==='a'&&['href','title','rel','target'].includes(key),'unreviewed-native-criteria-attribute')
  if(n.attrs.style){
   const declarations=n.attrs.style.split(';').map(s=>s.trim()).filter(Boolean)
   for(const declaration of declarations)need(/^(?:font-size|font-family|font-weight|font-style|line-height|text-align|color|margin(?:-(?:top|bottom|left|right))?|padding(?:-(?:top|bottom|left|right))?)\s*:/i.test(declaration)&&!/(?:url\s*\(|expression\s*\(|var\s*\(|@|display|visibility|opacity)/i.test(declaration),'unread-native-criteria-style')
  }
  if(n.tag==='a')need(!requiredDocument(d,n,path),'unread-mandatory-native-criteria-document')
 }
 const text=d.text(root);need(text&&!/^(?:test job|test|dummy job|sample job)$/i.test(text),'placeholder-criteria');return text
}
// Attachment classification only; never request a linked document. Adapted
// from the independently reviewed Exa source-owned mandatory-criteria contract.
function requiredDocument(doc,anchor,path){
 if(!anchor.attrs.href)return false
 let target;try{target=new URL(anchor.attrs.href,BOARD)}catch{return false}
 if(target.origin===ORIGIN&&target.pathname==='/candidate/'&&target.hash)return false
 const block=[...path].reverse().find(n=>['p','li','div','section','article','td'].includes(n.tag))??anchor,context=doc.text(block)
 let pathname=target.pathname
 for(let count=0;count<4&&/%[a-f\d]{2}/i.test(pathname);count++){try{const decoded=decodeURIComponent(pathname);if(decoded===pathname)break;pathname=decoded}catch{break}}
 return /\b(?:mandatory|required|compulsory|essential|must)\b/i.test(context)
  && /\b(?:requirements?|qualifications?|eligibility|criteria|responsibilities|skills?|job description)\b/i.test(context)
  && (/\.(?:pdf|docx?|rtf|odt|xlsx?|pptx?)$/i.test(pathname)||/\b(?:pdf|attached|attachment|document|requirements?|qualifications?|eligibility|criteria)\b/i.test(doc.text(anchor)+' '+pathname.replace(/[-_/]/g,' ')))
}
function qualifiedDetail(data,row){const company=data.companyVO,job=data.jobVO;need(company?.companyName==='Freecharge'&&company.companyCd==='FREECHARGE'&&company.domainName==='freecharge.ripplehire.com'&&company.companyMstrSeq==='300','native detail employer differs');need(data.jobSeq===row.jobSeq&&(data.token===null||data.token===TOKEN)&&job?.jobSeq===row.jobSeq&&job.jobTitle===row.jobTitle&&job.locations===row.locations&&job.companySeq==='300','native detail/list identity differs');need(job.jobStatus==='ACTIVE'&&job.allowCareerSite==='Y'&&data.linkDeactivated===false&&data.nonErLinkDeactivated===false,'native role is not public active');return job}
function countryFor(row,job){const facts=[row.jobLocation,row.locations,job.jobLocation,job.locations].map(nativeLocationCountryName).filter(Boolean),unique=[...new Set(facts)];if(job.countryMstNewSeq!==null&&job.countryMstNewSeq!==undefined||job.jobLocationList!==null&&job.jobLocationList!==undefined)return null;return unique.length===1?unique[0]:null}
function posting(job){const date=job.publishDetails?.CAREER_SITE;need(typeof date==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(date)&&new Date(date).toISOString()===date.replace('Z','.000Z'),'native publication date unavailable/invalid');return date}
export async function dispatchCurrentFreeCharge(options={},defaults={},legacy){
 const entry=beginCurrentDeadline();let caller,sourceMs=180000,io,ready=false,physicalFailure
 const captured={},audit={source:'freecharge',recordKind:'vacancy-rows',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,publicInventoryComplete:false,observations:[],holds:[],opening:{originals:[],details:[]},closing:{originals:[],details:[]},publicReadProvenance:'Retained whole require_main/app/candidates_app/list-controller/entities-job public read bindings; no publisher programme execution or application interaction'}
 const check=()=>checkCurrentEntry(entry,sourceMs,caller),decorate=error=>{audit.transport=io?.stats()??null;if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:audit,configurable:true})}
 try{
  caller=options.signal;check();if(caller===undefined){caller=defaults.signal;check()}captured.signal=caller
  const readOption=key=>{check();let value=options[key];check();if(value===undefined){value=defaults[key];check()}captured[key]=value;return value}
  sourceMs=readOption('sourceTimeoutMs')??180000;need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=180000,'invalid source budget');check()
  for(const key of['requestTimeoutMs','requestIntervalMs','fetchImpl','fetchPage','fetchPayload','now','maxPages'])readOption(key)
  need(captured.fetchImpl===undefined||typeof captured.fetchImpl==='function','invalid metadata Response transport')
  for(const key of['fetchPage','fetchPayload','now'])need(captured[key]===undefined||typeof captured[key]==='function','invalid '+key+' callback')
  const explicitLegacy=captured.fetchPage!==undefined||captured.fetchPayload!==undefined;need(!explicitLegacy||captured.fetchImpl===undefined,'mixed metadata-free legacy and Response transports')
  need(captured.maxPages===undefined||Number.isSafeInteger(captured.maxPages)&&captured.maxPages>0,'invalid page bound')
  const ids=new Set();io=createCurrentReader({...captured,sourceTimeoutMs:sourceMs,fetchPage:undefined},[[CAREERS,'html'],[BOARD,'html'],[LIST,'json']],{entry,maxReads:26,learnedURL:(url,kind)=>kind==='json'&&[...ids].some(id=>detailURL(id)===url),requestFor:url=>url===LIST?{method:'POST',body}:{method:'GET'}})
  if(explicitLegacy){const value=await waitCurrentValue(()=>legacy(captured),{check:io.check,signal:io.signal});io.check();ready=true;return value.value}
  const clock=await waitCurrentValue(()=>captured.now?captured.now():new Date().toISOString(),{check:io.check,signal:io.signal}),scrapedAt=clock.value;io.check();need(typeof scrapedAt==='string'&&Number.isFinite(Date.parse(scrapedAt)),'invalid observation time')
  const opening=await cohort(audit.opening),closing=await cohort(audit.closing),stable=same(opening.data,closing.data)&&same(opening.publisher,closing.publisher)&&same(opening.board,closing.board),complete=stable&&opening.data.totalJobCount===opening.data.jobVoList.length
  audit.publicInventoryComplete=complete;audit.observedRecordCount=opening.data.jobVoList.length;audit.observedVacancyCount=opening.data.jobVoList.length
  const jobs=[]
  for(const row of opening.data.jobVoList){const first=opening.details.get(row.jobSeq),last=closing.details.get(row.jobSeq),current=closing.data.jobVoList.find(r=>r.jobSeq===row.jobSeq),holds=[];let country=null,text=null,date=null
   if(!first||!last||!same(row,current)||!same(first.data,last.data))holds.push('native-detail-or-closing-unqualified')
   if(first?.job){country=countryFor(row,first.job);if(!country)holds.push('country-unknown');try{text=criteria(first.job.jobDesc)}catch(error){holds.push(error.message.includes('placeholder-criteria')?'placeholder-criteria':'criteria-unqualified')}try{date=posting(first.job)}catch{holds.push('publication-date-unqualified')}}
   const observation={jobId:row.jobSeq,title:row.jobTitle,location:row.locations,country,criteriaDataComplete:!!text,criteriaText:text,postingDate:date,sourcePostingDate:first?.job?.jobPostingDate??null,holds,nativeSourceRecord:{listing:structuredClone(row),openingDetail:first?.data??null,closingDetail:last?.data??null}};audit.observations.push(observation)
   if(holds.length){audit.holds.push({jobId:row.jobSeq,reasons:holds});continue}if(country!=='India')continue
   jobs.push({jobId:row.jobSeq,requisitionId:first.job.jobId,title:row.jobTitle,company:'FreeCharge',source:'freecharge',country:'India',city:null,location:row.locations,jobDescription:first.job.jobDesc,postingDate:date,closingDate:first.job.hiringDeadline,employmentType:first.job.jobType==='R'?'Full-time':null,experienceRequired:first.job.jobReqExp,department:first.job.bussinessUnit,sourceUrl:BOARD+'#detail/job/'+row.jobSeq,applyUrl:BOARD+'#apply/job/'+row.jobSeq,link:BOARD+'#apply/job/'+row.jobSeq,scrapedAt,sourceDetailComplete:true,sourceListingComplete:complete,sourceScopeComplete:false,lifecycleCleanupAllowed:false,nativeSourceRecord:observation.nativeSourceRecord})
  }
  if(!complete)audit.holds.push({reason:'listing-changed-or-bounded-first-page',reportedTotal:opening.data.totalJobCount,observed:opening.data.jobVoList.length})
  audit.transport=io.stats();attachInventoryEvidence(jobs,{status:'coverage-gap',surface:BOARD,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:false,pagesFetched:2,reportedTotal:opening.data.totalJobCount,verifiedAt:scrapedAt,reason:'Public native rows and closing models retained. Country/placeholder/changed-role holds are not a company zero or cleanup authority.'});attachSourceObservationEvidence(jobs,audit);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});io.check();ready=true;return jobs
  async function read(url,target){try{const response=await io.read(url);target.originals.push({requestedURL:url,...response});io.check();return response.text}catch(error){if(io.isObservedHTTPError(error))physicalFailure=error;throw error}}
  async function cohort(target){const corporate=publisher(await read(CAREERS,target)),native=board(await read(BOARD,target)),data=listing(await read(LIST,target));target.listing=structuredClone(data);const details=new Map();for(const row of data.jobVoList){ids.add(row.jobSeq);const url=detailURL(row.jobSeq);io.allowDeclared(url,'json');const text=await read(url,target),packet={jobId:row.jobSeq,data:JSON.parse(text)};target.details.push(packet);try{packet.job=qualifiedDetail(packet.data,row);details.set(row.jobSeq,packet)}catch(error){io.check();packet.qualificationError=error.message}}io.check();return{publisher:corporate,board:native,data,details}}
 }catch(original){caller?.throwIfAborted();let error=physicalFailure??original;if(!physicalFailure)try{check();io?.check()}catch(reason){error=reason}decorate(error);caller?.throwIfAborted();if(!physicalFailure){check();io?.check()}throw error}
 finally{closeOwned(io,ready||!physicalFailure,caller,decorate)}
}
function closeOwned(io,checkCompletion,caller,decorate){
 try{io?.close({checkCompletion})}catch(error){caller?.throwIfAborted();decorate(error);throw error}
 finally{caller?.throwIfAborted()}
}
