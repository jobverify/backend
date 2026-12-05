import assert from'node:assert/strict'
import test from'node:test'
import{createHash}from'node:crypto'
import{readFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
import{run,createEmtensorScraper,CAREERS_URL}from'./script.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-20261129.json.gz',import.meta.url)))),packets=fixture.packets
const sha=b=>createHash('sha256').update(b).digest('hex'),html=p=>Buffer.from(p.bodyBase64,'base64').toString(),qms=packets.at(-1).url
const failure=async p=>{try{await p}catch(error){return error}assert.fail('Expected a changed native contract to reject')}
const roleLocation=(s,value)=>{const needle='<strong>Location:</strong> Vienna, Austria';assert.ok(s.includes(needle),'Mutate the actual role-owned field');return s.replace(needle,'<strong>Location:</strong> '+value)}
const control=(mutate=(s)=>s)=>{
 const calls=[],audits=[]
 return{calls,audits,requestIntervalMs:0,fetchText:async(url,options)=>{calls.push(url);options?.signal?.throwIfAborted();const p=packets.find(p=>p.url===url);assert.ok(p,'Only employer-declared original URLs');return mutate(html(p),url)},onNativeAudit:a=>audits.push(a)}
}
test('the complete genuine native fixture retains eight original pages and explicit qualification limits',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.publisherJavaScriptExecuted,false);assert.equal(packets.length,8);assert.equal(packets.reduce((n,p)=>n+p.bodyBytes,0),323822)
 for(const p of packets){const b=Buffer.from(p.bodyBase64,'base64');assert.equal(b.length,p.bodyBytes);assert.equal(sha(b),p.bodySHA256);assert.equal(p.status,200);assert.equal(p.bodyOriginalRetained,true)}
 assert.equal(fixture.companyInventoryQualified,false);assert.equal(fixture.verifiedEmpty,false)
})
test('current native role countries come only from role-owned Location fields, never office paragraphs',async()=>{
 const c=control(),jobs=await run(c),records=c.audits[0]?.records??jobs
 assert.deepEqual(records.map(r=>r.country),[null,null,null,null,null,null,'Austria'])
 assert.equal(records.filter(r=>r.country==='India').length,0)
 assert.ok(records.slice(0,6).every(r=>r.sourceCountryScopeUnresolved===true))
})
test('the native listing retains QMS title and post identity independently of its old URL slug',async()=>{
 const c=control();await run(c);const row=c.audits[0]?.records.at(-1)
 assert.equal(row?.title,'QMS & Regulatory Specialist - Medical Devices')
 assert.equal(row?.sourceNativeListingRecord.title,'QMS & Regulatory Specialist - Medical Devices')
 assert.equal(row?.sourceNativeListingRecord.nativeId,'1367');assert.equal(row?.jobId,'qa-ra-engineer-medical-devices')
 assert.equal(row?.sourceNativeRecord.nativeId,'1367')
})
test('all complete source bodies, native DOM models and full role criteria remain retained while inventory is held',async()=>{
 const c=control(),jobs=await run(c),audit=c.audits[0]
 assert.ok(audit,'Current transport requires native audit');assert.equal(jobs.length,0);assert.equal(audit.records.length,7)
 assert.equal(audit.observedVacancyCount,7);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(audit.verifiedEmpty,false);assert.equal(audit.nativeCurrentClientQualified,false);assert.equal(audit.publisherJavaScriptExecuted,false)
 assert.equal(audit.nativeEntryModels.careers.originalHTML,html(packets[0]));assert.equal(audit.nativeEntryModels.careers.model.tag,'root')
 for(const r of audit.records){const p=packets.find(p=>p.url===r.sourceNativeRecord.url);assert.equal(r.sourceNativeRecord.originalHTML,html(p));assert.equal(r.sourceNativeRecord.model.tag,'root');assert.ok(r.sourceNativeRecord.descriptionHTML.length>1000);assert.equal(r.sourceScopeComplete,false);assert.equal(r.sourceDetailComplete,false);assert.equal(r.sourceAvailabilityVerified,false);assert.equal(r.sourceEmployerQualified,false)}
 assert.deepEqual(c.calls,packets.map(p=>p.url));assert.ok(audit.retainedResponses.every(p=>p.status===null))
})
test('the normal factory with genuine current injected transport follows the current qualified observer',async()=>{
 const c=control(),jobs=await createEmtensorScraper().run(c)
 assert.equal(jobs.length,0);assert.equal(c.audits[0]?.records.length,7);assert.equal(c.audits[0]?.records.filter(r=>r.country==='India').length,0)
})
test('the default current transport retains known metadata and never executes the legacy parser',async()=>{
 const c=control(),previous=globalThis.fetch,calls=[]
 globalThis.fetch=async(url,init)=>{calls.push(url);assert.equal(init.method??'GET','GET');assert.ok(init.signal);const p=packets.find(p=>p.url===url);assert.ok(p);return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:200,headers:{'content-type':'text/html'}}),'url',{value:p.finalUrl})}
 try{const jobs=await run({requestIntervalMs:0,fetchImpl:globalThis.fetch,onNativeAudit:a=>c.audits.push(a)});assert.equal(jobs.length,0);assert.equal(c.audits[0]?.metadataFreeControl,false);assert.ok(c.audits[0]?.retainedResponses.every(p=>p.status===200))}finally{globalThis.fetch=previous}
 assert.deepEqual(calls,packets.map(p=>p.url))
})
test('a changed publisher canonical is held before role reads',async()=>{
 const c=control((s,url)=>url===CAREERS_URL?s.replace('rel="canonical" href="'+CAREERS_URL+'"','rel="canonical" href="https://foreign.example/"'):s)
 const e=await failure(run(c));assert.equal(e.code,'EMTENSOR_CURRENT_NATIVE_CONTRACT');assert.match(e.message,/canonical/);assert.deepEqual(c.calls,[CAREERS_URL])
})
test('a changed detail title cannot borrow the listing title or old slug',async()=>{
 const c=control((s,url)=>url===qms?s.replace(/<h1[^>]*>[\s\S]*?<\/h1>/,'<h1>Different native role</h1>'):s)
 const e=await failure(run(c));assert.equal(e.code,'EMTENSOR_CURRENT_NATIVE_CONTRACT');assert.match(e.message,/title/);assert.equal(c.audits.length,0)
})
test('native post identity must match the listing heading ID',async()=>{
 const c=control((s,url)=>url===qms?s.replace('id="post-1367"','id="post-9999"'):s)
 const e=await failure(run(c));assert.equal(e.code,'EMTENSOR_CURRENT_NATIVE_CONTRACT');assert.match(e.message,/post identity/)
})
test('a foreign native detail anchor is refused before any downstream read',async()=>{
 const c=control((s,url)=>url===CAREERS_URL?s.replace('href="'+qms+'"','href="https://foreign.example/about-us/recruitment/qa-ra-engineer-medical-devices/"'):s)
 const e=await failure(run(c));assert.equal(e.code,'EMTENSOR_CURRENT_NATIVE_CONTRACT');assert.match(e.message,/detail link/);assert.deepEqual(c.calls,[CAREERS_URL])
})
test('a hidden native heading cannot own the following active role link',async()=>{
 const c=control((s,url)=>url===CAREERS_URL?s.replace('<h3 id="job-1367"','<h3 hidden id="job-1367"'):s)
 const e=await failure(run(c));assert.equal(e.code,'EMTENSOR_CURRENT_NATIVE_CONTRACT');assert.equal(c.audits.length,0)
})
test('an explicit literal India Location stays native India but remains unqualified',async()=>{
 const c=control((s,url)=>url===qms?roleLocation(s,'Bengaluru, India'):s)
 const jobs=await run(c),row=c.audits[0]?.records.at(-1)
 assert.equal(row?.country,'India');assert.equal(row?.sourceCountryScopeUnresolved,false);assert.equal(row?.sourceEmployerQualified,false);assert.equal(jobs.length,0)
})
test('a multi-country Location cannot be promoted to India',async()=>{
 const c=control((s,url)=>url===qms?roleLocation(s,'Vienna, Austria / Bengaluru, India'):s)
 await run(c);assert.equal(c.audits[0]?.records.at(-1).country,null);assert.equal(c.audits[0]?.records.at(-1).sourceCountryScopeUnresolved,true)
})
test('a footer Location cannot override the role-owned field',async()=>{
 const c=control((s,url)=>url===qms?s.replace('Sonnenallee','<p>Location: Bengaluru, India</p>Sonnenallee'):s)
 await run(c);assert.equal(c.audits[0]?.records.at(-1).country,'Austria')
})
test('already canceled caller cannot read any current native page',async()=>{
 const c=control(),controller=new AbortController(),reason=Error('already canceled');controller.abort(reason)
 assert.equal(await failure(run({...c,signal:controller.signal})),reason);assert.deepEqual(c.calls,[])
})
test('caller cancellation takes priority over a rejecting audit observer',async()=>{
 const c=control(),controller=new AbortController(),reason=Error('observer canceled')
 assert.equal(await failure(run({...c,signal:controller.signal,onNativeAudit:async()=>{controller.abort(reason);throw Error('observer failed')}})),reason)
})
test('the observer receives a full isolated audit',async()=>{
 const c=control();const jobs=await run({...c,onNativeAudit:a=>{assert.equal(a.records[0].sourceNativeRecord.originalHTML,html(packets[1]));a.records[0].country='India';a.companyGlobalTotal=0}})
 assert.equal(jobs.nativeCollectionEvidence?.records[0].country,null);assert.equal(jobs.nativeCollectionEvidence?.companyGlobalTotal,null)
})
test('a default known HTTP403 remains terminal with unread body disposal before URL or identity',async()=>{
 const previous=globalThis.fetch;let reads=0,canceled=0,fetches=0
 globalThis.fetch=async()=>{fetches++;return{status:403,ok:false,url:'https://foreign.example/denied',headers:new Headers(),text:async()=>{reads++;throw Error('unread')},body:{cancel:async()=>{canceled++}}}}
 try{const e=await failure(run({requestIntervalMs:0,fetchImpl:globalThis.fetch}));assert.equal(e.status,403);assert.equal(e.abortRetries,true);assert.equal(reads,0);assert.equal(canceled,1);assert.equal(fetches,1)}finally{globalThis.fetch=previous}
})
test('a refused response URL accessor cannot hide a known native HTTP status',async()=>{
 let canceled=0
 const e=await failure(run({requestIntervalMs:0,fetchImpl:async()=>({status:403,get url(){throw Error('unavailable URL accessor')},text:()=>assert.fail('body stays unread'),body:{cancel:async()=>{canceled++}}})}))
 assert.equal(e.status,403);assert.equal(e.abortRetries,true);assert.equal(canceled,1)
})
test('the observation clock cannot notify after canceling the caller',async()=>{
 const c=control(),controller=new AbortController(),reason=Error('clock canceled');let observations=0
 const e=await failure(run({...c,signal:controller.signal,now:()=>{controller.abort(reason);return'2026-11-29T00:00:00.000Z'},onNativeAudit:()=>{observations++}}))
 assert.equal(e,reason);assert.equal(observations,0)
})
for(const mode of['reject','hang'])test('known native denial survives bounded unread cleanup '+mode,async()=>{
 let canceled=0;const started=performance.now()
 const e=await failure(run({requestIntervalMs:0,fetchImpl:async()=>({status:403,url:CAREERS_URL,text:()=>assert.fail('body stays unread'),body:{cancel:()=>{canceled++;if(mode==='reject')return Promise.reject(Error('cleanup rejected'));return new Promise(()=>{})}}})}))
 assert.equal(e.status,403);assert.equal(canceled,1);assert.ok(performance.now()-started<2500)
})
