import fs from 'node:fs'
import test,{mock} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {run} from './nativeData20261115.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-prefix-20261219.json.gz',import.meta.url)))),byURL=new Map(fixture.originals.map(p=>[p.url,p]))
const saved=p=>Object.defineProperties(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),{url:{value:p.finalURL},redirected:{value:p.redirected}})
test('actual current app/career/card deployment reaches the programme-proved listing without old2113 filename assumption',async()=>{
 const boundary=Object.freeze({boundary:'current42-record listing next page remains unread'}),calls=[]
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  calls.push(url);assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual')
  if(url==='https://api.pyjamahr.com/api/career/jobs/?company_uuid=8B92017E1E&is_careers_page=true&page=2')throw boundary
  const p=byURL.get(url);assert.ok(p,'Only actual recorded declared prefix permitted');return saved(p)
 }}),error=>error===boundary)
 assert.equal(calls.filter(url=>url===fixture.originals[3].url).length,1);assert.ok(calls.includes(fixture.originals[9].url))
})
for(const reason of[Object.freeze({owner:'Kuku getter'}),null,false,0,''])test('public transport getter preserves exact caller '+String(reason),async()=>{
 const caller=new AbortController();let calls=0
 await assert.rejects(run({signal:caller.signal,get fetchImpl(){caller.abort(reason);return false},fetchPage:undefined}),e=>Object.is(e,reason));assert.equal(calls,0)
})
const complete=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-discovery-20261219.json.gz',import.meta.url)))),completeByURL=new Map(complete.originals.map(p=>[p.url,p]))
function replay(change=()=>{}){const calls=[],phases=new Map();return{calls,fetchImpl:async(url,init)=>{
 assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
 const p=structuredClone(completeByURL.get(url));assert.ok(p,'Only genuine current bound originals');const n=phases.get(url)??0;phases.set(url,n+1);change(p,n);calls.push(url);return saved(p)
}}}
test('current full42-row listing and six complete35field API/SSR pairs close with all other observations held',async()=>{
 const r=replay(),jobs=await run({fetchImpl:r.fetchImpl,requestIntervalMs:0}),a=jobs.nativeCollectionEvidence
 assert.equal(r.calls.length,46);assert.equal(jobs.length,6);assert.equal(a.observedRecordCount,42);assert.equal(a.observations.length,42);assert.equal(a.unhydratedNativeRecordCount,36);assert.equal(a.publicInventoryComplete,true);assert.equal(a.sourceScopeComplete,false);assert.equal(a.companyGlobalTotal,null);assert.equal(a.companyIndiaTotal,null);assert.equal(a.lifecycleCleanupAllowed,false);assert.equal(a.wholeNativeRoleModelsClosingReconciled,true)
 for(const job of jobs){assert.equal(Object.keys(job.sourceNativeRecord).length,35);assert.deepEqual(job.sourceNativeRecord,job.sourceNativeSSR.props.pageProps.job);assert.equal(job.country,'India');assert.equal(job.applyUrl,null);assert.equal(job.sourceRenderedCriteriaComplete,false);assert.equal(job.sourceApplicationQualificationComplete,false);assert.equal(job.postingDate,null);assert.ok(job.jobDescription.startsWith(job.sourceNativeRecord.description))}
})
function editModel(p,fn){let body=Buffer.from(p.bodyBase64,'base64').toString();if(p.url.startsWith('https://api.')){const m=JSON.parse(body);fn(m);body=JSON.stringify(m)}else{const marker='<script id="__NEXT_DATA__" type="application/json">',start=body.indexOf(marker)+marker.length,end=body.indexOf('</script>',start),m=JSON.parse(body.slice(start,end));fn(m.props.pageProps.job);body=body.slice(0,start)+JSON.stringify(m)+body.slice(end)}p.bodyBase64=Buffer.from(body).toString('base64')}
for(const[label,mutation]of[
 ['new image criteria',j=>{j.description+='<p><img src="https://other.example/mandatory.png" alt="Mandatory eligibility"></p>'}],
 ['CSS media criteria',j=>{j.description+='<p style="background-image:url(https://other.example/mandatory.png)">Additional mandatory eligibility</p>'}],
 ['written foreign country',j=>{j.location='Tokyo. Japan'}],
 ['invalid calendar',j=>{j.valid_through='2027-02-31T19:24:17.309352+05:30'}],
 ['unknown whole criterion',j=>{j.description+='<p>Applicants from any country may work here.</p>'}],
])test('current '+label+' is held as a whole original model while healthy siblings remain',async()=>{
 const r=replay(p=>{if(p.url.includes('/444406/')||p.url.includes('job_id=444406&'))editModel(p,mutation)}),jobs=await run({fetchImpl:r.fetchImpl,requestIntervalMs:0}),a=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,5);assert.ok(!jobs.some(j=>j.jobId==='444406'));assert.equal(a.observations.find(o=>o.id===444406).qualified,false);assert.ok(a.nativeOpening.models[0].nativeSourceRecord.description.length>100);assert.equal(a.lifecycleCleanupAllowed,false)
})
test('changed sameID closing native criteria are withheld individually with both original models retained',async()=>{
 const r=replay((p,n)=>{if(n===1&&(p.url.includes('/444406/')||p.url.includes('job_id=444406&')))editModel(p,j=>{j.description+='<p>A new licence is mandatory.</p>'})}),jobs=await run({fetchImpl:r.fetchImpl,requestIntervalMs:0}),a=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,5);assert.equal(a.wholeNativeRoleModelsClosingReconciled,false);assert.notEqual(a.nativeOpening.models[0].nativeSourceRecord.description,a.nativeClosing.models[0].nativeSourceRecord.description);assert.equal(a.observations.find(o=>o.id===444406).qualified,false)
})
test('observation before native creation does not qualify any role',async()=>{
 const r=replay(),jobs=await run({fetchImpl:r.fetchImpl,requestIntervalMs:0,now:'2026-12-01T00:00:00.000Z'});assert.equal(jobs.length,0);assert.ok(jobs.nativeCollectionEvidence.observations.filter(o=>o.opening).every(o=>!o.qualified))
})
test('native expiry crossing final observer withholds the staged job',async()=>{
 let clock=0;const timer=mock.method(performance,'now',()=>clock)
 try{const r=replay(),jobs=await run({fetchImpl:r.fetchImpl,requestIntervalMs:0,now:'2027-02-16T13:54:17.280Z',onAudit(){clock=100}});assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)}finally{timer.mock.restore()}
})
for(const change of[
 s=>s.replace('<body','<body onload="unreviewed()"'),
 s=>s.replace('</body>','<iframe hidden src="https://other.example/openings"></iframe></body>'),
 s=>s.replace('</head>','<meta http-equiv="Content-Security-Policy" content="script-src none"></head>'),
])test('unknown complete current native board context holds before follow-up acquisition',async()=>{
 const r=replay(p=>{if(p.url===fixture.originals[3].url)p.bodyBase64=Buffer.from(change(Buffer.from(p.bodyBase64,'base64').toString())).toString('base64')})
 await assert.rejects(run({fetchImpl:r.fetchImpl,requestIntervalMs:0}),e=>{assert.ok(e.nativeCollectionEvidence.rawPublisherResponses[0].text);return /context changed/.test(e.message)});assert.equal(r.calls.length,1)
})
for(const at of['now','onAudit'])test('late throwing '+at+' callback retains source timeout ownership',async()=>{
 let clock=0;const timer=mock.method(performance,'now',()=>clock)
 try{const r=replay(),options={fetchImpl:r.fetchImpl,requestIntervalMs:0,sourceTimeoutMs:1000,[at](){clock=1001;throw Error('Late callback failure')}};await assert.rejects(run(options),e=>e.name==='TimeoutError')}finally{timer.mock.restore()}
})
for(const late of['reader','chunk'])test('source deadline stops body work immediately after late '+late,async()=>{
 let clock=0,reads=0;const timer=mock.method(performance,'now',()=>clock)
 try{await assert.rejects(run({sourceTimeoutMs:100,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async url=>({status:200,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){if(late==='reader')clock=150;return{async read(){reads++;if(late==='chunk')clock=150;return reads===1?{done:false,value:Buffer.from('late body')}:{done:true}},cancel:async()=>{},releaseLock(){}}},cancel:async()=>{}}})}),e=>e.name==='TimeoutError');assert.equal(reads,late==='reader'?0:1)}finally{timer.mock.restore()}
})
