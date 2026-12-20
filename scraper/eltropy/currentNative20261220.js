import {isDeepStrictEqual as same} from 'node:util'
import {readNativeDocument,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {beginCurrentDeadline,checkCurrentEntry,createCurrentReader,need} from './currentRead20261219.js'
import {waitCurrentValue} from './currentAwait20261220.js'
export const CURRENT_BOARD='https://job-boards.greenhouse.io/eltropyinc'
const BRAND='Eltropy Inc.',SOURCE='eltropy',route='routes/$url_token_.jobs_.$job_post_id',norm=v=>String(v??'').replace(/\s+/g,' ').trim()
const one=(items,name)=>{need(items.length===1,'missing/ambiguous '+name);return items[0]}
const roleURL=url=>/^https:\/\/job-boards\.greenhouse\.io\/eltropyinc\/jobs\/[1-9]\d*$/.test(url)
const tree=(node,path=[])=>[{node,path:[...path,node]},...(node.children??[]).filter(n=>typeof n!=='string').flatMap(n=>tree(n,[...path,node]))]
function document(html){
 const doc=readNativeDocument(html,{sourceRanges:true}),nodes=tree(one(doc.nodes(n=>n.tag==='root'),'original document root')),carriers=nodes.filter(({node:n,path})=>n.tag==='script'&&Object.keys(n.attrs).length===0&&path.map(p=>p.tag).join('/')==='root/html/body/script'&&/^\s*window\.__remixContext\s*=/.test(n.raw??''))
 const script=one(carriers,'original public native JSON carrier').node.raw,match=script.match(/^\s*window\.__remixContext\s*=\s*(\{[^]*\});\s*$/);need(match,'native JSON assignment differs')
 const model=JSON.parse(match[1]),data=model.state?.loaderData;need(data?.root?.urlToken==='eltropyinc'&&data.root.internal===false&&data.root.preview===false,'foreign/private native board')
 const visible=readVisibleNativeDocument(html,{strict:true}),head=one(doc.nodes(n=>n.tag==='head'),'HEAD'),title=decodeNativeEntities(one(head.children.filter(n=>typeof n!=='string'&&n.tag==='title'),'HEAD title').raw)
 return{doc,visible,data,title}
}
function board(html){
 const d=document(html),r=d.data['routes/$url_token'],p=r?.jobPosts
 need(d.title==='Jobs at '+BRAND&&r?.urlToken==='eltropyinc'&&r.board?.name===BRAND&&r.board.public_url===CURRENT_BOARD&&!r.board.redirect_to,'native board employer differs')
 need(p&&Number.isSafeInteger(p.total)&&p.total>=0&&p.total<=50&&p.page===1&&p.total_pages===(p.total?1:0)&&p.count===p.total&&Array.isArray(p.data)&&p.data.length===p.total,'native pagination not a complete single configured board')
 need(Array.isArray(r.featuredPosts?.data)&&r.featuredPosts.data.length===0&&!r.departmentIds?.length&&!r.officeIds?.length&&Object.keys(r.customFieldFilters??{}).length===0,'unreconciled featured/filtered native channel')
 const ids=new Set();for(const row of p.data){need(Number.isSafeInteger(row.id)&&row.id>0&&!ids.has(row.id)&&row.absolute_url===CURRENT_BOARD+'/jobs/'+row.id&&norm(row.title)&&typeof row.location==='string','invalid/duplicate native role identity');ids.add(row.id)}
 const rendered=d.visible.nodes(n=>n.tag==='a'&&roleURL(n.attrs.href??''));need(rendered.length===p.total&&rendered.every(n=>p.data.some(row=>row.absolute_url===n.attrs.href&&norm(d.visible.text(n)).includes(norm(row.title))&&norm(d.visible.text(n)).includes(norm(row.location)))),'visible native listing differs from whole original model')
 need(d.visible.nodes(n=>n.tag==='h1'&&d.visible.text(n)==='Current Openings').length===1&&d.visible.nodes(n=>n.tag==='h2'&&d.visible.text(n)===p.total+' jobs').length===1,'visible native count differs')
 return{data:d.data,rows:p.data}
}
function detail(html,row){
 const d=document(html),r=d.data[route],p=r?.jobPost
 need(r?.urlToken==='eltropyinc'&&String(r.jobPostId)===String(row.id)&&p?.company_name===BRAND&&p.public_url===row.absolute_url&&!p.redirect_to&&norm(p.title)===norm(row.title)&&p.job_post_location===row.location,'native role employer/title/location differs')
 need(p.post_type==='job_post'&&typeof p.content==='string'&&[null,''].includes(p.introduction)&&[null,''].includes(p.conclusion)&&Array.isArray(p.pay_ranges)&&p.pay_ranges.length===0&&Array.isArray(p.questions),'native role content shape differs')
 need(typeof p.published_at==='string'&&p.published_at===row.published_at&&!Number.isNaN(Date.parse(p.published_at))&&p.application_deadline===null,'native publication/deadline differs')
 const criteria=readNativeDocument(p.content),allowed=new Set(['root','p','div','span','h1','h2','h3','h4','h5','h6','strong','b','em','i','u','ul','ol','li','br','a'])
 for(const {node:n,path}of tree(one(criteria.nodes(n=>n.tag==='root'),'criteria root'))){need(allowed.has(n.tag),'unread native criteria media/element');for(const[k,v]of Object.entries(n.attrs)){need(!/^on/i.test(k)&&!['src','srcset','background'].includes(k)&&!/(?:url\s*\(|@import|display\s*:|visibility\s*:|content\s*:)/i.test(k==='style'?v:''),'unread native criteria attribute/media')}if(n.tag==='a')need(!unreadRequiredDocument(criteria,n,path,p.public_url),'unread mandatory native criteria document')}
 const body=one(d.visible.nodes(n=>n.tag==='div'&&d.visible.hasClass(n,'job__description')),'visible native full description'),text=criteria.text(one(criteria.nodes(n=>n.tag==='root'),'criteria text root'))
 need(text.length>=200&&d.visible.text(body)===text&&d.visible.nodes(n=>n.tag==='h1'&&norm(d.visible.text(n))===norm(p.title)).length===1,'visible original full criteria/title differs')
 return{data:d.data,post:p,description:p.content,descriptionText:text,country:row.location==='India'?'India':null}
}
export function captureCurrentOptions(options={},defaults={},entry=beginCurrentDeadline()){
 let caller,sourceMs=120000;const check=()=>checkCurrentEntry(entry,sourceMs,caller)
 try{
  caller=options.signal;check();if(caller===undefined){caller=defaults.signal;check()}
  const read=key=>{check();const value=options[key];check();if(value!==undefined)return value;const fallback=defaults[key];check();return fallback},result={signal:caller}
  result.sourceTimeoutMs=read('sourceTimeoutMs')??120000;sourceMs=result.sourceTimeoutMs;need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=120000,'invalid source budget');check()
  for(const key of ['requestTimeoutMs','requestIntervalMs','fetchImpl','fetchPage','fetchText','fetchJson','now','maxJobs'])result[key]=read(key)
  need(result.maxJobs==null||Number.isSafeInteger(result.maxJobs)&&result.maxJobs>=0,'invalid job cap');check();return result
 }catch(error){caller?.throwIfAborted();throw error}
}
export async function runCurrentPublication(options={},entry=beginCurrentDeadline()){
 const captured=captureCurrentOptions(options,{},entry),caller=captured.signal,check=()=>checkCurrentEntry(entry,captured.sourceTimeoutMs,caller),audit={source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:0,observedVacancyCount:0,publicInventoryComplete:false,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,holds:[],opening:{board:null,details:[]},closing:{board:null,details:[]}}
 let io,ready=false,physicalFailure
 const decorate=error=>{if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:audit,configurable:true})}
 try{
  io=createCurrentReader(captured,[[CURRENT_BOARD,'html']],{entry,maxReads:102,roleURL});check()
  const now=captured.now?await waitCurrentValue(()=>captured.now(),{check:io.check,signal:io.signal}):{value:new Date().toISOString()};io.check();const scrapedAt=now.value;need(typeof scrapedAt==='string'&&!Number.isNaN(Date.parse(scrapedAt)),'invalid observation clock')
  const opening=await cohort(audit.opening),closing=await cohort(audit.closing),boardStable=same(opening.board.data,closing.board.data);audit.publicInventoryComplete=boardStable;audit.observedRecordCount=opening.board.rows.length;audit.observedVacancyCount=opening.board.rows.length
  const jobs=[]
  for(const row of opening.board.rows){const a=opening.models.get(row.id),b=closing.models.get(row.id),closingRow=closing.board.rows.find(r=>r.id===row.id)
   if(!a||!b||!same(row,closingRow)||!same(a.data,b.data)){audit.publicInventoryComplete=false;audit.holds.push({jobId:row.id,reason:'native role missing, unqualified or changed across closing'});continue}
   if(!a.country){audit.holds.push({jobId:row.id,reason:'native role country is not explicit India; original city-only/foreign label retained',location:row.location});continue}
   jobs.push({title:norm(row.title),company:'Eltropy',location:row.location,city:null,country:'India',link:row.absolute_url,applyUrl:row.absolute_url,sourceUrl:row.absolute_url,source:SOURCE,jobId:row.id,requisitionId:row.requisition_id??null,department:row.department?.name??null,jobDescription:a.description,minimumQualification:null,preferredQualification:null,requiredSkills:[],postingDate:a.post.published_at.slice(0,10),postingDateRaw:a.post.published_at,scrapedAt,remoteStatus:/100% Remote/.test(a.descriptionText)?'Remote':null,sourceDetailComplete:true,sourceListingComplete:boardStable,sourceScopeComplete:false,lifecycleCleanupAllowed:false,nativeSourceRecord:structuredClone(a.post)})
  }
  const limited=captured.maxJobs!=null&&jobs.length>captured.maxJobs;if(limited){jobs.splice(captured.maxJobs);audit.publicInventoryComplete=false;audit.holds.push({reason:'configured job cap'})}
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:CURRENT_BOARD,firstParty:true,listingComplete:audit.publicInventoryComplete,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:opening.board.rows.length,indiaFacetCount:null,verifiedAt:scrapedAt,reason:'Configured native board and full criteria reconciled; non-India city-only country scope remains unqualified; no company totals or lifecycle cleanup'})
  attachSourceObservationEvidence(jobs,audit);audit.transport=io.stats();Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});io.check();ready=true;return jobs
  async function read(url){try{const response=await io.read(url);io.check();return response}catch(error){if(io.isObservedHTTPError(error))physicalFailure=error;throw error}}
  async function cohort(target){const original=await read(CURRENT_BOARD);target.board={url:CURRENT_BOARD,...original};io.check();const current=board(original.text);target.board.model=structuredClone(current.data);const models=new Map()
   for(const row of current.rows){io.allowNativeDetail(row.absolute_url);const response=await read(row.absolute_url),record={url:row.absolute_url,jobId:row.id,...response};target.details.push(record);try{const parsed=detail(response.text,row);io.check();record.model=structuredClone(parsed.data);models.set(row.id,parsed)}catch(error){io.check();record.qualificationError=String(error?.message??error);audit.holds.push({jobId:row.id,reason:record.qualificationError})}}
   return{board:current,models}
  }
 }catch(original){caller?.throwIfAborted();let error=physicalFailure??original;if(!physicalFailure){check();io?.check()}audit.transport=io?.stats()??null;decorate(error);caller?.throwIfAborted();throw error}
 finally{closeOwned(io,ready||!physicalFailure,caller,decorate)}
}
function closeOwned(io,checkCompletion,caller,decorate){try{io?.close({checkCompletion})}catch(error){caller?.throwIfAborted();decorate(error);throw error}finally{caller?.throwIfAborted()}}
function unreadRequiredDocument(doc,anchor,path,base){
 if(!anchor.attrs.href)return false
 let target;try{target=new URL(anchor.attrs.href,base)}catch{return false}
 const current=new URL(base);if(target.origin===current.origin&&target.pathname===current.pathname&&target.search===current.search&&target.hash)return false
 const block=[...path].reverse().find(node=>['p','li','div','section','article','td'].includes(node.tag))??anchor,context=doc.text(block)
 const required=/\b(?:mandatory|required|compulsory|essential|must)\b/i.test(context),criteria=/\b(?:requirements?|qualifications?|eligibility|criteria|responsibilities|skills?|job description)\b/i.test(context)
 const document=/\.(?:pdf|docx?|rtf|odt|xlsx?|pptx?)$/i.test(target.pathname)||/\b(?:pdf|attached|attachment|document|requirements?|qualifications?|eligibility|criteria)\b/i.test(doc.text(anchor)+' '+target.pathname.replace(/[-_/]/g,' '))
 return required&&criteria&&document
}
