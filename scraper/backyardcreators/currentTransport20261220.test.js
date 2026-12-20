import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.fetch=async()=>{throw Error('Offline transport tests forbid network')}
const {run,CAREERS_URL}=await import('./script.js')
for(const status of[401,403,429])test(`physical${status} stops after one configured read and does not read denied body`,async()=>{
 let reads=0,cancels=0,calls=0
 const outcome=await run({fetchImpl:async(url,init)=>{calls++;assert.equal(url,CAREERS_URL);assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual');return{status,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){reads++;throw Error('Denied entity must remain unread')},cancel(){cancels++}},redirected:false}},requestIntervalMs:0}).then(jobs=>({jobs}),error=>({error}))
 assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1);assert.equal(outcome.error.status??outcome.error.statusCode??outcome.error.httpStatus,status)
 assert.equal(outcome.error.nativeCollectionEvidence.sourceScopeComplete,false);assert.equal(outcome.error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})
for(const reason of[null,Object.freeze({caller:'getter'})])test(`captured caller stops later entry getters ${String(reason)}`,async()=>{
 const caller=new AbortController(),secondary=Object.freeze({secondary:true});let later=0,signalReads=0
 const outcome=await run({get signal(){signalReads++;return caller.signal},get fetchText(){caller.abort(reason);throw secondary},get fetchPage(){later++;throw secondary}}).then(jobs=>({jobs}),error=>({error}))
 assert.equal(outcome.error,reason);assert.equal(later,0);assert.equal(signalReads,1)
})
test('ignored fetch signal still respects bounded request deadline',async()=>{
 const before=performance.now(),outcome=await run({fetchImpl:()=>new Promise(()=>{}),requestTimeoutMs:15,sourceTimeoutMs:500,requestIntervalMs:0}).then(jobs=>({jobs}),error=>({error}))
 assert.equal(outcome.error.name,'TimeoutError');assert(performance.now()-before<500)
})
