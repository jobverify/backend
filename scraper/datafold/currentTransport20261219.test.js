import test from 'node:test'
import assert from 'node:assert/strict'
import {currentReader} from './currentRead20261120.js'
import {createDatafoldScraper} from './script.js'
const url='https://www.datafold.com/careers/'
const packet=(status,onCancel=()=>{})=>Object.defineProperty(new Response(new ReadableStream({cancel:onCancel},{highWaterMark:0}),{status,headers:{'content-type':'text/html'}}),'url',{value:url})
async function read(options){const io=currentReader([url],[new URL(url).origin],options);try{return await io.read(url)}finally{io.close()}}
for(const status of [401,403,429,502])test('Datafold retains HTTP '+status+' before body acquisition',async()=>{
 let readers=0,cancels=0;const value=packet(status,()=>{cancels++});value.body.getReader=()=>{readers++;throw Error('No unavailable body reader')}
 await assert.rejects(read({fetchImpl:async()=>value}),e=>(e.httpStatus??e.status)===status&&e.failureKind===(status===502?'network_or_timeout':'blocked_or_access_denied'))
 assert.equal(readers,0);assert.equal(cancels,1)
})
for(const status of [401,403,429])test('Datafold stalled denial cancellation retains physical HTTP '+status,async()=>{
 let readers=0,cancels=0;const value=packet(status,()=>{cancels++;return new Promise(()=>{})});value.body.getReader=()=>{readers++;throw Error('No denial body reader')}
 await assert.rejects(read({sourceTimeoutMs:5000,requestTimeoutMs:500,fetchImpl:async()=>value}),e=>(e.httpStatus??e.status)===status)
 assert.equal(readers,0);assert.equal(cancels,1)
})
for(const status of [401,403,429])test('Datafold caller identity wins during HTTP '+status+' disposal',async()=>{
 const caller=new AbortController(),reason=Object.freeze({caller:'opaque datafold cancellation'});let readers=0,cancels=0
 const value=packet(status,()=>{cancels++;caller.abort(reason)});value.body.getReader=()=>{readers++;throw Error('No denial body reader')}
 await assert.rejects(read({signal:caller.signal,fetchImpl:async()=>value}),e=>e===reason);assert.equal(readers,0);assert.equal(cancels,1)
})
for(const status of [200,403,502])test('Datafold source-expired '+status+' headers cannot qualify',async t=>{
 let now=0,readers=0,cancels=0;t.mock.method(performance,'now',()=>now)
 const value=packet(status,()=>{cancels++});value.body.getReader=()=>{readers++;throw Error('No expired body')}
 await assert.rejects(read({sourceTimeoutMs:100,fetchImpl:async()=>{now=101;return value}}),e=>e.name==='TimeoutError')
 assert.equal(readers,0);assert.equal(cancels,1)
})
test('Datafold source clock includes caller option getter work',async t=>{
 let now=0,reads=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(createDatafoldScraper().run({sourceTimeoutMs:100,fetchImpl:async()=>{reads++;return packet(502)},get onAudit(){now=101;return undefined}}),e=>e.name==='TimeoutError')
 assert.equal(reads,0)
})
test('Datafold source clock includes the caller now callback',async t=>{
 let now=0,reads=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(createDatafoldScraper().run({sourceTimeoutMs:100,now(){now=101;return '2026-12-19T00:00:00Z'},fetchImpl:async()=>{reads++;return packet(502)}}),e=>e.name==='TimeoutError')
 assert.equal(reads,0)
})
test('Datafold late request headers time out within a healthy source',async t=>{
 let now=0,cancels=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(read({sourceTimeoutMs:1000,requestTimeoutMs:10,fetchImpl:async()=>{now=11;return packet(403,()=>{cancels++})}}),e=>e.name==='TimeoutError');assert.equal(cancels,1)
})
test('Datafold already observed denial survives cleanup-only source expiry',async t=>{
 let now=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(read({sourceTimeoutMs:100,fetchImpl:async()=>packet(403,()=>{now=101})}),e=>(e.httpStatus??e.status)===403)
})
test('Datafold late fetch rejection remains timeout',async t=>{
 let now=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(read({sourceTimeoutMs:100,fetchImpl:async()=>{now=101;throw Error('Late transport failure')}}),e=>e.name==='TimeoutError')
})
test('Datafold successful-body await cannot exceed the absolute source clock',async t=>{
 let now=0,reads=0,cancels=0;t.mock.method(performance,'now',()=>now)
 const value=packet(200),body=value.body
 body.getReader=()=>({async read(){reads++;now=101;return{done:false,value:Buffer.from('<html></html>')}},async cancel(){cancels++},releaseLock(){}})
 await assert.rejects(read({sourceTimeoutMs:100,fetchImpl:async()=>value}),e=>e.name==='TimeoutError');assert.equal(reads,1);assert.equal(cancels,1)
})
test('Datafold physical success challenge is unavailable without reading its entity',async()=>{
 let readers=0,cancels=0;const value=packet(200,()=>{cancels++});value.headers.set('cf-mitigated','challenge');value.body.getReader=()=>{readers++;throw Error('No challenge reader')}
 await assert.rejects(read({fetchImpl:async()=>value}),e=>e.httpStatus===200&&e.failureKind==='blocked_or_access_denied');assert.equal(readers,0);assert.equal(cancels,1)
})
test('Datafold registered entry keeps the denial across cleanup-only source expiry',async t=>{
 let now=0,calls=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(createDatafoldScraper().run({sourceTimeoutMs:100,fetchImpl:async()=>{calls++;return packet(403,()=>{now=101})}}),e=>e.httpStatus===403&&e.failureKind==='blocked_or_access_denied')
 assert.equal(calls,1)
})
test('Datafold registered entry keeps the denial when body cancellation never settles',async()=>{
 let calls=0,cancels=0
 await assert.rejects(createDatafoldScraper().run({sourceTimeoutMs:100,requestTimeoutMs:1000,fetchImpl:async()=>{calls++;return packet(429,()=>{cancels++;return new Promise(()=>{})})}}),e=>e.httpStatus===429&&e.failureKind==='blocked_or_access_denied')
 assert.equal(calls,1);assert.equal(cancels,1)
})
test('Datafold zero cap still rejects a caller clock that exhausts the source deadline',async t=>{
 let now=0,calls=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(createDatafoldScraper().run({maxJobs:0,sourceTimeoutMs:100,now(){now=101;return '2026-12-19T00:00:00Z'},fetchImpl:async()=>{calls++;throw Error('No read')}}),e=>e.name==='TimeoutError')
 assert.equal(calls,0)
})
test('Datafold post-callback check owns synchronous caller work and opaque cancellation',async t=>{
 let now=0;t.mock.method(performance,'now',()=>now)
 const io=currentReader([url],[new URL(url).origin],{sourceTimeoutMs:100,fetchImpl:async()=>{throw Error('No read')}})
 try{await assert.rejects(io.callback(()=>{now=101}),e=>e.name==='TimeoutError')}finally{io.close()}
 const caller=new AbortController(),reason=Object.freeze({caller:'opaque callback'})
 now=0;const next=currentReader([url],[new URL(url).origin],{signal:caller.signal,sourceTimeoutMs:100,fetchImpl:async()=>{throw Error('No read')}})
 try{await assert.rejects(next.callback(()=>{now=101;caller.abort(reason)}),e=>e===reason)}finally{next.close()}
})
test('Datafold successful-body await cannot exceed the individual request clock',async t=>{
 let now=0;t.mock.method(performance,'now',()=>now)
 const value=packet(200);value.body.getReader=()=>({async read(){now=11;return{done:true}},async cancel(){},releaseLock(){}})
 await assert.rejects(read({sourceTimeoutMs:1000,requestTimeoutMs:10,fetchImpl:async()=>value}),e=>e.name==='TimeoutError')
})
