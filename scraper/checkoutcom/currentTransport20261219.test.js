import test from 'node:test'
import assert from 'node:assert/strict'
import {currentReader} from './currentRead20261120.js'
import {createCheckoutComScraper} from './script.js'
const url='https://www.checkout.com/careers'
const packet=(status,onCancel=()=>{})=>Object.defineProperty(new Response(new ReadableStream({cancel:onCancel},{highWaterMark:0}),{status,headers:{'content-type':'text/html'}}),'url',{value:url})
async function read(options){const io=currentReader([url],[new URL(url).origin],options);try{return await io.read(url)}finally{io.close()}}
for(const status of [401,403,429,502])test('Checkout retains HTTP '+status+' before body acquisition',async()=>{
 let readers=0,cancels=0;const value=packet(status,()=>{cancels++});value.body.getReader=()=>{readers++;throw Error('No unavailable body reader')}
 await assert.rejects(read({fetchImpl:async()=>value}),e=>(e.httpStatus??e.status)===status&&e.failureKind===(status===502?'network_or_timeout':'blocked_or_access_denied'))
 assert.equal(readers,0);assert.equal(cancels,1)
})
for(const status of [401,403,429])test('Checkout stalled denial cancellation retains physical HTTP '+status,async()=>{
 let readers=0,cancels=0;const value=packet(status,()=>{cancels++;return new Promise(()=>{})});value.body.getReader=()=>{readers++;throw Error('No denial body reader')}
 await assert.rejects(read({sourceTimeoutMs:5000,requestTimeoutMs:500,fetchImpl:async()=>value}),e=>(e.httpStatus??e.status)===status)
 assert.equal(readers,0);assert.equal(cancels,1)
})
for(const status of [401,403,429])test('Checkout caller identity wins during HTTP '+status+' disposal',async()=>{
 const caller=new AbortController(),reason=Object.freeze({caller:'opaque checkout cancellation'});let readers=0,cancels=0
 const value=packet(status,()=>{cancels++;caller.abort(reason)});value.body.getReader=()=>{readers++;throw Error('No denial body reader')}
 await assert.rejects(read({signal:caller.signal,fetchImpl:async()=>value}),e=>e===reason);assert.equal(readers,0);assert.equal(cancels,1)
})
for(const status of [200,403,502])test('Checkout source-expired '+status+' headers cannot qualify',async t=>{
 let now=0,readers=0,cancels=0;t.mock.method(performance,'now',()=>now)
 const value=packet(status,()=>{cancels++});value.body.getReader=()=>{readers++;throw Error('No expired body')}
 await assert.rejects(read({sourceTimeoutMs:100,fetchImpl:async()=>{now=101;return value}}),e=>e.name==='TimeoutError')
 assert.equal(readers,0);assert.equal(cancels,1)
})
test('Checkout source clock includes caller option getter work',async t=>{
 let now=0,reads=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(createCheckoutComScraper().run({sourceTimeoutMs:100,fetchImpl:async()=>{reads++;return packet(502)},get onAudit(){now=101;return undefined}}),e=>e.name==='TimeoutError')
 assert.equal(reads,0)
})
test('Checkout source clock includes the caller now callback',async t=>{
 let now=0,reads=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(createCheckoutComScraper().run({sourceTimeoutMs:100,now(){now=101;return '2026-12-19T00:00:00Z'},fetchImpl:async()=>{reads++;return packet(502)}}),e=>e.name==='TimeoutError')
 assert.equal(reads,0)
})
test('Checkout late request headers time out within a healthy source',async t=>{
 let now=0,cancels=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(read({sourceTimeoutMs:1000,requestTimeoutMs:10,fetchImpl:async()=>{now=11;return packet(403,()=>{cancels++})}}),e=>e.name==='TimeoutError');assert.equal(cancels,1)
})
test('Checkout already observed denial survives cleanup-only source expiry',async t=>{
 let now=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(read({sourceTimeoutMs:100,fetchImpl:async()=>packet(403,()=>{now=101})}),e=>(e.httpStatus??e.status)===403)
})
test('Checkout late fetch rejection remains timeout',async t=>{
 let now=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(read({sourceTimeoutMs:100,fetchImpl:async()=>{now=101;throw Error('Late transport failure')}}),e=>e.name==='TimeoutError')
})
test('Checkout successful-body await cannot exceed the absolute source clock',async t=>{
 let now=0,reads=0,cancels=0;t.mock.method(performance,'now',()=>now)
 const value=packet(200),body=value.body
 body.getReader=()=>({async read(){reads++;now=101;return{done:false,value:Buffer.from('<html></html>')}},async cancel(){cancels++},releaseLock(){}})
 await assert.rejects(read({sourceTimeoutMs:100,fetchImpl:async()=>value}),e=>e.name==='TimeoutError');assert.equal(reads,1);assert.equal(cancels,1)
})
test('Checkout physical success challenge is unavailable without reading its entity',async()=>{
 let readers=0,cancels=0;const value=packet(200,()=>{cancels++});value.headers.set('cf-mitigated','challenge');value.body.getReader=()=>{readers++;throw Error('No challenge reader')}
 await assert.rejects(read({fetchImpl:async()=>value}),e=>e.httpStatus===200&&e.failureKind==='blocked_or_access_denied');assert.equal(readers,0);assert.equal(cancels,1)
})
test('Checkout registered entry keeps the denial across cleanup-only source expiry',async t=>{
 let now=0,calls=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(createCheckoutComScraper().run({sourceTimeoutMs:100,fetchImpl:async()=>{calls++;return packet(403,()=>{now=101})}}),e=>e.httpStatus===403&&e.failureKind==='blocked_or_access_denied')
 assert.equal(calls,1)
})
test('Checkout registered entry keeps the denial when body cancellation never settles',async()=>{
 let calls=0,cancels=0
 await assert.rejects(createCheckoutComScraper().run({sourceTimeoutMs:100,requestTimeoutMs:1000,fetchImpl:async()=>{calls++;return packet(429,()=>{cancels++;return new Promise(()=>{})})}}),e=>e.httpStatus===429&&e.failureKind==='blocked_or_access_denied')
 assert.equal(calls,1);assert.equal(cancels,1)
})
