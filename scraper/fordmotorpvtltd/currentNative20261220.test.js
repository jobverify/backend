import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run as motorRun,CAREER_PAGE_URL} from './script.js'
import {run as indiaRun} from '../fordindia/script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const load=name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-20261220/'+name+'.json.gz',import.meta.url))))
const board=load('redirect-query'),redirect=load('configured-query'),roles=load('declared-roles').packets
const text=p=>Buffer.from(p.bodyBase64,'base64').toString('utf8'),byURL=new Map([[CAREER_PAGE_URL,redirect],[board.url,board],...roles.map(p=>[p.url,p])])
const first=roles[0],remote=roles[9],holdID=remote.url.split('/').at(-1)
const schemaChange=(html,mutate)=>{const script=readNativeDocument(html).nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')[0],value=JSON.parse(script.raw);mutate(value);const changed=html.replace(script.raw,JSON.stringify(value));assert.notEqual(changed,html);return changed}
function captured(change=(_url,html)=>html,options={}){
 const reads=[],counts=new Map()
 const fetchImpl=async(url,init)=>{
  reads.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
  const packet=byURL.get(url);assert(packet,'Only original declared public URLs');const count=(counts.get(url)??0)+1;counts.set(url,count)
  const body=packet.status===200?change(url,text(packet),count):null
  return Object.defineProperty(new Response(body,{status:packet.status,headers:packet.headers}), 'url',{value:url})
 }
 return {reads,options:{requestIntervalMs:0,fetchImpl,...options}}
}
for(const [source,run] of [['fordmotorpvtltd',motorRun],['fordindia',indiaRun]])test(source+' retains11 full native roles and holds only ambiguous Remote, with original12-row evidence',async()=>{
 const c=captured(),jobs=await run(c.options),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,11);assert(jobs.every(j=>j.source===source&&j.country==='India'&&j.sourceDetailComplete&&j.sourceListingComplete&&j.sourceScopeComplete===false&&j.lifecycleCleanupAllowed===false))
 assert(!jobs.some(j=>j.jobId===holdID));assert.equal(c.reads.length,28);assert.equal(audit.opening.details.length,12);assert.equal(audit.closing.details.length,12)
 assert.equal(audit.holds.length,1);assert.equal(audit.holds[0].jobId,holdID);assert.equal(audit.opening.details[9].originalHTML,text(remote))
 assert.equal(readSourceObservationEvidence(jobs,source).observedVacancyCount,12);assert.equal(readInventoryEvidence(jobs).listingComplete,true)
 assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null)
 assert.equal(jobs[0].postingDate,'2026-12-18');assert.equal(jobs[0].city,null);assert.equal(jobs[0].closingDate,null)
 assert(jobs[0].jobDescription.includes('Required: hands-on Python coding'));assert.equal(jobs.find(j=>j.title==='Data Scientist').city,'Chennai')
})
test('unrelated theme data and inert role markup do not veto complete native criteria',async()=>{
 const c=captured((url,html)=>url===first.url?html.replace('</body>','<script type="application/json" id="theme">{"release":"next"}</script><template><h1>Unrelated</h1></template></body>'):html)
 assert.equal((await motorRun(c.options)).length,11)
})
for(const [label,mutate] of [
 ['foreign country',v=>{v.jobLocation[0].address.addressCountry='United States'}],
 ['missing country-wide evidence',v=>{v.jobLocation[0].address.addressLocality='Unknown'}],
 ['changed employer',v=>{v.hiringOrganization.name='Different Company'}],
 ['expired authentic date',v=>{v.validThrough='2020-01-01'}],
 ['malformed posting date',v=>{v.datePosted='not-a-date'}],
 ['native description mismatch',v=>{v.description+='<p>Additional mandatory qualification.</p>'}],
 ['duplicate JobPosting',null],
])test(label+' is retained as an individual hold without discarding other complete roles',async()=>{
 const c=captured((url,html)=>url===first.url?mutate?schemaChange(html,mutate):html.replace('</head>','<script type="application/ld+json">{"@type":"JobPosting","title":"Additional posting"}</script></head>'):html)
 const jobs=await motorRun(c.options);assert.equal(jobs.length,10);assert.equal(jobs.nativeCollectionEvidence.holds.length,2);assert.equal(jobs.nativeCollectionEvidence.opening.details.length,12)
 assert(jobs.nativeCollectionEvidence.opening.details[0].originalHTML.includes(mutate?'JobPosting':'Additional posting'))
})
test('mandatory media outside schema but within the role is retained and held',async()=>{
 const c=captured((url,html)=>url===first.url?html.replace('<div class="ats-description">','<div class="ats-description"><img src="/required-criteria.png" alt="Mandatory role requirements">'):html)
 const jobs=await motorRun(c.options);assert.equal(jobs.length,10);assert.match(jobs.nativeCollectionEvidence.holds.find(h=>h.jobId===first.url.split('/').at(-1)).reason,/criteria|media/i)
})
test('closing native role drift withholds only that role and retains both complete originals',async()=>{
 const c=captured((url,html,count)=>url===first.url&&count===2?schemaChange(html,v=>{v.description+='<p>Changed closing criteria.</p>'}):html)
 const jobs=await motorRun(c.options);assert.equal(jobs.length,10);assert.equal(jobs.nativeCollectionEvidence.opening.details[0].originalHTML,text(first));assert.match(jobs.nativeCollectionEvidence.closing.details[0].originalHTML,/Changed closing criteria/)
})
test('query-dropping locale redirect stops before destination or entity read',async()=>{
 let bodyReads=0,reads=0
 await assert.rejects(motorRun({requestIntervalMs:0,fetchImpl:async url=>{reads++;return {status:301,url,headers:new Headers({location:'https://www.careers.ford.com/en/search-jobs'}),body:{cancel(){return Promise.resolve()}},text(){bodyReads++;throw Error('denied body')}}}}),/redirect|HTTP 301/i)
 assert.equal(reads,1);assert.equal(bodyReads,0)
})
test('timely403 survives a later metadata getter failure without reading its body',async()=>{
 let reads=0
 await assert.rejects(motorRun({requestIntervalMs:0,fetchImpl:async()=>{reads++;return {status:403,get url(){throw Error('later metadata fault')},body:{cancel(){return Promise.resolve()}}}}}),e=>e.status===403&&e.failureKind==='blocked_or_access_denied'&&e.cause.message==='later metadata fault')
 assert.equal(reads,1)
})
test('opaque caller cancellation remains exact',async()=>{
 const controller=new AbortController(),reason=Object.freeze({ford:'stop'});controller.abort(reason)
 await assert.rejects(indiaRun({signal:controller.signal}),e=>e===reason)
})
test('bounded maxJobs retains unread rows and never claims qualified-empty inventory',async()=>{
 const c=captured(undefined,{maxJobs:1}),jobs=await motorRun(c.options)
 assert.equal(jobs.length,1);assert.equal(jobs.nativeCollectionEvidence.opening.details.length,1);assert.equal(readSourceObservationEvidence(jobs,'fordmotorpvtltd').observedVacancyCount,12);assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})
for(const [label,insertion]of [
 ['application image','<img src="/mandatory-process-criteria.png" alt="Additional mandatory role requirements">'],
 ['application prose','<p>Applicants must also hold an additional professional certification.</p>'],
])test(label+' outside the native description prevents a false full-criteria claim',async()=>{
 const c=captured((url,html)=>url===first.url?html.replace('<div class="job-description__buttons-inner">','<div class="job-description__buttons-inner">'+insertion):html)
 const jobs=await motorRun(c.options);assert.equal(jobs.length,10);assert(jobs.nativeCollectionEvidence.holds.some(h=>h.jobId===first.url.split('/').at(-1)))
})
test('deadline starts before caller option getters and metadata abort values remain exact',async()=>{
 let reads=0
 await assert.rejects(motorRun({sourceTimeoutMs:1,get fetchImpl(){const until=performance.now()+15;while(performance.now()<until){/* Synchronous option access overrun. */}return()=>{reads++}}}),e=>e?.name==='TimeoutError');assert.equal(reads,0)
 for(const reason of [null,0,Object.freeze({ford:'metadata'})]){const controller=new AbortController();let caught=false;try{await indiaRun({requestIntervalMs:0,signal:controller.signal,fetchImpl:async()=>({status:403,get url(){controller.abort(reason);throw Error('secondary metadata')},body:null})})}catch(error){caught=true;assert.equal(error,reason)}assert(caught)}
})
for(const source of ['fordindia','fordmotorpvtltd'])test('registered '+source+' uses current bounded native route and clears obsolete verified counts',async()=>{
 const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js'),provider=getScraperCatalog().find(p=>p.source===source)
 assert.equal(provider.authoritativeCurrentPublication,true);assert.equal(provider.verifiedOn,null);assert.equal(provider.verifiedIndiaResultCount,null);assert.equal(provider.scraperRetryAttempts,1)
 const c=captured(),jobs=await createCatalogScraper(provider).run(c.options)
 assert.equal(jobs.length,11);assert.equal(readSourceObservationEvidence(jobs,source).observedVacancyCount,12);assert.equal(readInventoryEvidence(jobs).listingComplete,true);assert.equal(c.reads.length,28)
})
test('same configured query can serve complete native HTML without a locale redirect',async()=>{
 const c=captured(),jobs=await motorRun({...c.options,fetchImpl:async(url,init)=>url===CAREER_PAGE_URL?Object.defineProperty(new Response(text(board),{status:200,headers:board.headers}),'url',{value:url}):c.options.fetchImpl(url,init)})
 assert.equal(jobs.length,11);assert.equal(jobs.nativeCollectionEvidence.opening.board.url,CAREER_PAGE_URL);assert.equal(readInventoryEvidence(jobs).listingComplete,true)
})

test('additional mandatory metadata criteria holds only its role and retains the original requirement',async()=>{
 const clause='Applicants must hold a current Chartered Engineer certification.'
 const c=captured((url,html)=>{
  if(url!==first.url)return html
  const doc=readNativeDocument(html,{sourceRanges:true}),metadata=doc.nodes(n=>n.tag==='dl'&&(n.attrs.class??'').split(/\s+/).includes('job-description__desc-list'))[0]
  assert(metadata)
  const original=html.slice(metadata.sourceStart,metadata.sourceEnd),changed=original.replace(/<\/dl>\s*$/,'<dt>Required professional qualification</dt><dd>'+clause+'</dd></dl>')
  assert.notEqual(changed,original)
  return html.slice(0,metadata.sourceStart)+changed+html.slice(metadata.sourceEnd)
 })
 const jobs=await motorRun(c.options),audit=jobs.nativeCollectionEvidence,id=first.url.split('/').at(-1)
 assert.equal(jobs.length,10);assert(!jobs.some(job=>job.jobId===id));assert.equal(audit.holds.length,2)
 assert(audit.holds.some(hold=>hold.jobId===id));assert(audit.holds.some(hold=>hold.jobId===holdID))
 for(const stage of [audit.opening,audit.closing])assert(stage.details.find(packet=>packet.jobId===id).originalHTML.includes(clause))
 assert(jobs.every(job=>job.sourceDetailComplete));assert.equal(audit.lifecycleCleanupAllowed,false)
})
