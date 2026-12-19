import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import test from 'node:test'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-authority-20261219.json.gz',import.meta.url))))
const provider=getScraperCatalog().find(p=>p.source==='aaravunmannedsystems')
async function replay(t,mutate=()=>{},options={}){
 const calls=[],seen=new Map(),fetchImpl=async url=>{const index=seen.get(url)??0;seen.set(url,index+1);calls.push(url);const choices=fixture.packets.filter(p=>p.requestedUrl===url),packet=structuredClone(choices[index]??choices[0]);assert.ok(packet,'Only original source-declared URLs '+url);mutate(packet,url,index);const response=new Response(Buffer.from(packet.bodyBase64??'','base64'),{status:packet.status,headers:packet.headers});Object.defineProperty(response,'url',{value:packet.url});return response}
 t.mock.method(globalThis,'fetch',fetchImpl)
 const jobs=await createCatalogScraper(provider).run({...options,fetchImpl,now:()=>fixture.capturedAt})
 return{jobs,calls}
}
test('current canonical About handoff recovers only the independently confirmed explicit India role',async t=>{
 const {jobs,calls}=await replay(t)
 assert.equal(calls.length,8);assert.equal(jobs.length,1)
 assert.equal(jobs[0].jobId,'9085');assert.equal(jobs[0].title,'Motion Graphics Designer')
 assert.equal(jobs[0].country,'India');assert.equal(jobs[0].location,'Bengaluru, India')
 assert.equal(jobs[0].postingDate,'2026-11-17');assert.match(jobs[0].sourceDescription,/Requirements &amp; Skills|Requirements & Skills/)
 assert.equal(jobs[0].sourceDetailComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.nativeOpeningRecords.length,10)
 assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount,10)
 assert.equal(jobs.nativeCollectionEvidence.qualifiedIndiaCount,1)
 assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,9)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
})
const edit=(packet,fn)=>{const before=Buffer.from(packet.bodyBase64??'','base64').toString(),after=fn(before);assert.notEqual(after,before);packet.bodyBase64=Buffer.from(after).toString('base64')}
for(const status of[401,403,429])test('original About denial '+status+' remains structured and stops before another request',async t=>{
 await assert.rejects(replay(t,(packet,url)=>{if(url==='https://aereo.io/about/')packet.status=status}),error=>error.httpStatus===status&&error.abortRetries===true&&error.nativeCollectionEvidence.transport.requests===1)
})
for(const phase of['opening','closing'])test('unreviewed '+phase+' About redirect cannot bind an employer',async t=>{
 await assert.rejects(replay(t,(packet,url,index)=>{if(url==='https://aereo.io/about/'&&index===(phase==='opening'?0:1))packet.headers.location='https://other.example/about-us/'}),error=>error.nativeCollectionEvidence.lifecycleCleanupAllowed===false)
})
test('city-only native records never inherit India from the employer or another job',async t=>{
 const {jobs}=await replay(t,(packet,url)=>{if(url==='https://hire.aereonauts.aereo.io/')edit(packet,html=>html.replaceAll('Bengaluru, India','Bengaluru'))})
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,10);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('closing changed current role criteria cannot publish the opening role',async t=>{
 await assert.rejects(replay(t,(packet,url,index)=>{if(index===1&&url==='https://hire.aereonauts.aereo.io/')edit(packet,html=>html.replaceAll('Bengaluru, India','Bengaluru, Indonesia'))}),/closing/)
})
test('hidden publisher hiring handoff cannot supply employer authority',async t=>{
 await assert.rejects(replay(t,(packet,url)=>{if(url==='https://aereo.io/about-us/')edit(packet,html=>html.replace('</head>','<style>#about-fold-09 .co-actions{display:none!important}</style></head>'))}),/visible current hiring-board/)
})
test('hidden individual full criteria cannot qualify a native India role',async t=>{
 await assert.rejects(replay(t,(packet,url)=>{if(url.includes('/company_career/'))edit(packet,html=>html.replace('</head>','<style>.jd_page{display:none!important}</style></head>'))}),/complete native role body|criteria/)
})
test('an opaque frozen caller reason wins against a noncooperative current transport',async()=>{
 const controller=new AbortController(),reason=Object.freeze({caller:'aereo-native'});let calls=0
 const pending=createCatalogScraper(provider).run({signal:controller.signal,fetchImpl:()=>{calls++;return new Promise(()=>{})}})
 setTimeout(()=>controller.abort(reason),10);await assert.rejects(pending,error=>error===reason);assert.equal(calls,1)
})
test('multiple authored workplace declarations cannot inherit the reviewed India location',async t=>{
 const {jobs}=await replay(t,(packet,url)=>{
  if(url!=='https://hire.aereonauts.aereo.io/'&&!url.includes('/company_career/'))return
  edit(packet,html=>{
   const doc=readNativeDocument(html,{sourceRanges:true})
   const card=doc.nodes(n=>n.attrs.id==='job-9085')[0]
   const criteria=card?doc.nodes(n=>doc.hasClass(n,'Job-Description'),card)[0]:doc.nodes(n=>n.tag==='div'&&n.attrs.class==='col-md-9'&&doc.text(n).startsWith('Experience:'))[0]
   assert.ok(criteria);return html.slice(0,criteria.sourceOpenEnd)+'<p>Location: London, United Kingdom</p>'+html.slice(criteria.sourceOpenEnd)
  })
 })
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,10)
})
test('late native detail denial stops immediately without consuming its entity',async()=>{
 let calls=0,consumed=0,disposed=0
 await assert.rejects(createCatalogScraper(provider).run({fetchImpl:async url=>{
  calls++;const packet=fixture.packets.find(p=>p.requestedUrl===url);assert.ok(packet)
  if(url.includes('/company_career/'))return{status:403,url,headers:new Headers(packet.headers),body:{getReader(){consumed++;throw Error('Denied entity must stay unread')},cancel(){disposed++;return new Promise(()=>{})}}}
  return Object.defineProperty(new Response(Buffer.from(packet.bodyBase64??'','base64'),{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
 }}),error=>error.httpStatus===403&&error.nativeCollectionEvidence.transport.requests===4&&error.nativeCollectionEvidence.originalResponses.some(p=>p.requestedUrl==='https://hire.aereonauts.aereo.io/'&&p.body.includes('job-9085')))
 assert.equal(calls,4);assert.equal(consumed,0);assert.equal(disposed,1)
})
test('the current source deadline cannot be bypassed by transport or parsing',async t=>{
 await assert.rejects(replay(t,undefined,{sourceTimeoutMs:20}),error=>error.name==='TimeoutError')
})
test('a hidden native document base cannot rewrite source-authored relative role destinations',async t=>{
 await assert.rejects(replay(t,(packet,url)=>{if(url==='https://hire.aereonauts.aereo.io/')edit(packet,html=>html.replace('</head>','<base hidden href="https://other.example/"></head>'))}),/base|navigation/)
})
test('a zero caller cap returns no jobs and performs no acquisition or company-zero claim',async t=>{
 const {jobs,calls}=await replay(t,undefined,{maxJobs:0})
 assert.equal(jobs.length,0);assert.equal(calls.length,0)
 assert.equal(jobs.nativeCollectionEvidence.acquisitionSkipped,true)
 assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
})
for(const limit of[-1,1.5,NaN,Infinity,'1'])test('invalid caller cap rejects before acquisition: '+String(limit),async()=>{
 let calls=0;await assert.rejects(createCatalogScraper(provider).run({maxJobs:limit,fetchImpl:()=>{calls++;throw Error('Network must not be reached')}}),/output cap/);assert.equal(calls,0)
})
const appendCriteria=(html,id,payload)=>{
 const doc=readNativeDocument(html,{sourceRanges:true}),card=doc.nodes(n=>n.attrs.id==='job-'+id)[0]
 const criteria=card?doc.nodes(n=>doc.hasClass(n,'Job-Description'),card)[0]:doc.nodes(n=>n.tag==='div'&&n.attrs.class==='col-md-9'&&doc.text(n).startsWith('Experience:'))[0]
 assert.ok(criteria);return html.slice(0,criteria.sourceCloseStart)+payload+html.slice(criteria.sourceCloseStart)
}
for(const [name,media]of Object.entries({css:'<p style="background-image:url(https://other.example/mandatory-eligibility.png);height:600px">Additional mandatory eligibility requirements</p>',image:'<img src="https://other.example/mandatory-eligibility.png" alt="Additional mandatory eligibility requirements">',attribute:'<p data-requirements-src="https://other.example/mandatory-eligibility.png">Additional mandatory eligibility requirements</p>'}))test('unread '+name+' criteria media withholds only the affected native role',async t=>{
 const {jobs}=await replay(t,(packet,url)=>{if(url==='https://hire.aereonauts.aereo.io/'||url.includes('/company_career/'))edit(packet,html=>appendCriteria(html,'9085',media))})
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.nativeOpeningRecords.length,10)
 assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,10)
 const held=jobs.nativeCollectionEvidence.heldRecords.find(r=>r.record.id==='9085')
 assert.equal(held.reason,'unread-criteria-media-or-format');assert.match(held.record.criteriaHTML,/mandatory-eligibility\.png/)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('stylesheet criteria media cannot inherit full original text completeness',async t=>{
 const {jobs}=await replay(t,(packet,url)=>{if(url==='https://hire.aereonauts.aereo.io/'||url.includes('/company_career/'))edit(packet,html=>html.replace('</head>','<style>#job-9085 .Job-Description p,.jd_page .col-md-9 p{background-image:url(https://other.example/mandatory-eligibility.png);height:600px}</style></head>'))})
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.heldRecords.find(r=>r.record.id==='9085').reason,'unread-criteria-media-or-format')
 assert.ok(jobs.nativeCollectionEvidence.originalResponses.some(p=>p.body.includes('mandatory-eligibility.png')))
})
test('unread media in a held country-unknown role does not suppress a healthy India role',async t=>{
 const {jobs}=await replay(t,(packet,url)=>{if(url==='https://hire.aereonauts.aereo.io/')edit(packet,html=>appendCriteria(html,'9139','<img src="https://other.example/mandatory-eligibility.png" alt="Unparsed requirements">'))})
 assert.equal(jobs.length,1);assert.equal(jobs[0].jobId,'9085');assert.equal(jobs[0].sourceDetailComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.heldRecords.find(r=>r.record.id==='9139').reason,'unread-criteria-media-or-format')
})
