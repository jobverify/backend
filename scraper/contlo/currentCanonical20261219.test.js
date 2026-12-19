import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {flightBindingProfile,bindNativeFlight,nativeFlightRows} from './currentFlight20261117.js'
import {detailBasis} from './currentModels20261117.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {currentTransport} from './currentTransport20261117.js'

const captured=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261219.json.gz',import.meta.url))))
const packets=new Map(captured.responses.map(p=>[p.url,p]))
const text=p=>Buffer.from(p.bodyBase64,'base64').toString()
const payload=JSON.parse(text(packets.get('https://outrely.com/api/embed/contlo')))
const row=payload.jobs[0],canonical=packets.get(row.url).headers.location
const html=text(packets.get(canonical)),bound={...row,url:canonical,nativeToken:row.url.split('/').at(-1)}
const replay=(edit=p=>p)=>{
 const reads=[],counts=new Map()
 return {reads,options:{requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const original=packets.get(url);assert.ok(original,'Only retained declared public requests: '+url)
  assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual')
  const count=(counts.get(url)||0)+1;counts.set(url,count);reads.push(url)
  const p=edit({...original},count)
  return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }}}
}

test('Contlo current canonical routes preserve all three full India descriptions and original application identities',async()=>{
 const {options,reads}=replay(),jobs=await run(options)
 assert.equal(jobs.length,3);assert.deepEqual(jobs.map(j=>j.jobId),payload.jobs.map(r=>r.url.split('/').at(-1)))
 for(const job of jobs){assert.equal(job.country,'India');assert.equal(job.sourceDetailComplete,true);assert.equal(job.applicationVisited,false);assert.match(job.sourceUrl,/^https:\/\/contlo.outrely.com\/jobs\//)}
 assert.equal(jobs.nativeCollectionEvidence.closingFullNativeModelsMatch,true)
 assert.equal(readInventoryEvidence(jobs).reportedTotal,3)
 assert.ok(reads.includes(canonical))
})

test('Contlo canonical hydration binds the full original application token separately from the public slug',()=>{
 const basis=detailBasis(html,bound),profile=flightBindingProfile(html,bound,basis.schema)
 assert.ok(profile.bindings.some(b=>b.kind==='token'))
 assert.deepEqual(bindNativeFlight(html,bound,basis.schema,profile),nativeFlightRows(html))
 assert.throws(()=>bindNativeFlight(html,{...bound,nativeToken:'0'.repeat(24)},basis.schema,profile),/token|hydration/)
})

const editText=(p,transform)=>({...p,bodyBase64:Buffer.from(transform(text(p))).toString('base64')})
for(const location of ['https://foreign.invalid/jobs/example-99f019','https://contlo.outrely.com/jobs/example-000000',
 canonical+'?override=1',canonical+'#extra','/jobs/example-99f019',canonical.replace('/jobs/','/jobs/%2f'),
 canonical.replace('https://','https://user:password@')])test('Contlo refuses an unqualified literal canonical destination '+location,async()=>{
 const r=replay(p=>p.url===row.url?{...p,headers:{...p.headers,location}}:p)
 await assert.rejects(run(r.options));assert.equal(r.reads.includes(location),false)
})
for(const status of [301,302,307])test('Contlo does not reinterpret an unreviewed native redirect status '+status,async()=>{
 const r=replay(p=>p.url===row.url?{...p,status}:p);await assert.rejects(run(r.options))
 assert.equal(r.reads.includes(canonical),false)
})
for(const [label,change]of [
 ['active ancestor',s=>s.replace('<body','<body onload="window.location=\'/other-jobs\'"')],
 ['hidden frame',s=>s.replace('</head>','<iframe hidden src="https://foreign.invalid/jobs"></iframe></head>')],
 ['MathML declaration context',s=>s.replace('</head>','<math><script src="https://foreign.invalid/jobs.js"></script></math></head>')],
 ['unknown criteria stylesheet',s=>s.replace('</head>','<style>.rich-text{display:none}</style></head>')],
 ['foreign canonical identity',s=>s.replaceAll(canonical,'https://foreign.invalid/jobs/example-99f019')],
 ['different original token',s=>s.replaceAll(bound.nativeToken,'0'.repeat(24))],
 ['additional schema criteria',s=>s.replace('"directApply":true','"directApply":true,"qualifications":"Mandatory additional condition"')],
])test('Contlo current '+label+' cannot retain a full canonical role',async()=>{
 let changed=false;const r=replay(p=>{if(p.url!==canonical)return p;return editText(p,s=>{const next=change(s);assert.notEqual(next,s);changed=true;return next})})
 await assert.rejects(run(r.options));assert.equal(changed,true)
})
for(const [label,extra]of [
 ['media','<img src="requirements.png" alt="Additional mandatory criteria">'],
 ['unknown information-link context','<a href="https://contlo.com/" target="_blank" rel="noopener noreferrer nofollow"></a>'],
 ['criteria handler','<span onclick="window.location=\'/full-rules\'"></span>'],
])test('Contlo '+label+' preserves both healthy roles and the affected original observations',async()=>{
 const r=replay(p=>p.url===canonical?editText(p,s=>s.replace('<div class="rich-text text-sm leading-relaxed text-sw-ink-2">','<div class="rich-text text-sm leading-relaxed text-sw-ink-2">'+extra)):p)
 const jobs=await run(r.options);assert.equal(jobs.length,2)
 assert.equal(jobs.nativeCollectionEvidence.nativeOpeningModel.nativePayload.jobs.length,3)
 assert.equal(jobs.nativeCollectionEvidence.nativeClosingModel.nativePayload.jobs.length,3)
 assert.equal(jobs.nativeCollectionEvidence.failures[0].id,bound.nativeToken)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})
for(const location of ['London (UK), India','Tokyo, Japan, India','Pune, Maharashtra','Remote','Chennai, Tamil Nadu, India'])test('Contlo retains unreviewed current workplace '+location+' without promotion',async()=>{
 const r=replay(p=>p.url==='https://outrely.com/api/embed/contlo'?editText(p,s=>{const data=JSON.parse(s);data.jobs[0].location=location;return JSON.stringify(data)}):p)
 const jobs=await run(r.options);assert.equal(jobs.length,2);assert.equal(r.reads.includes(row.url),false)
 assert.equal(jobs.nativeCollectionEvidence.failures[0].nativeRecord.location,location)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('Contlo closes the whole current source rather than admitting a changed closing job',async()=>{
 const r=replay((p,visit)=>p.url===canonical&&visit===2?editText(p,s=>s.replace('</main>','<p>Extra closing-only mandatory eligibility.</p></main>')):p)
 await assert.rejects(run(r.options))
})
test('Contlo pins complete current corporate and native dependency bodies',async()=>{
 for(const url of ['https://contlo.com/_next/static/chunks/028eu515a7-rk.css',
  'https://contlo.outrely.com/_next/static/chunks/7603-bbebdf632b80c817.js']){
  const r=replay(p=>p.url===url?editText(p,s=>s+'\n/* changed current dependency */'):p)
  await assert.rejects(run(r.options),/dependency|program/)
 }
})
for(const status of [401,403,429])test('Contlo native '+status+' disposal preserves the exact caller reason without consuming the body',async()=>{
 const caller=new AbortController(),reason=Object.freeze({caller:'cancel during known denial disposal'})
 let reads=0,cancels=0
 const response=new Response(new ReadableStream({
  start(controller){controller.enqueue(new TextEncoder().encode('denied'))},
  cancel(){cancels++;caller.abort(reason)},
 }),{status,headers:{'content-type':'text/html'}})
 Object.defineProperty(response,'url',{value:'https://contlo.com/'})
 response.body.getReader=()=>{reads++;throw Error('Denied entity must not be consumed')}
 const io=currentTransport({label:'Contlo',allowedURL:()=>true,fetchImpl:async()=>response,requestIntervalMs:0,signal:caller.signal})
 try{await assert.rejects(io.read('https://contlo.com/'),e=>e===reason);assert.equal(reads,0);assert.equal(cancels,1)}finally{io.close()}
})
