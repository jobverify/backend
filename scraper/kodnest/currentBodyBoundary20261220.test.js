import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.fetch=async()=>{throw Error('Independent review forbids network')}
const {captureCurrentOptions,createCurrentReader}=await import('./currentRead20261219.js')
const {run}=await import('./script.js')
const url='https://kodnest.com/',headers=new Headers({'content-type':'text/html'}),bytes=new TextEncoder().encode('<p>genuine byte stream interface</p>')
const settle=p=>p.then(value=>({value}),error=>({error}))
for(const budget of ['request','source'])for(const elapsed of [90,120,150])test(budget+' deadline controls async getReader then-getter before returned callable',async t=>{
 let now=0,thenCalls=0,reads=0,disposals=0;t.mock.method(performance,'now',()=>now)
 const concrete={read(){reads++;return Promise.resolve(reads===1?{done:false,value:bytes}:{done:true})},cancel(){disposals++},releaseLock(){}}
 const thenable={get then(){now=elapsed;return resolve=>{thenCalls++;resolve(concrete)}},cancel(){disposals++},releaseLock(){}}
 const response={status:200,url,redirected:false,headers,body:{getReader(){return thenable},cancel(){disposals++}}}
 const reader=createCurrentReader(captureCurrentOptions({},{sourceTimeoutMs:budget==='source'?120:1500,openingTimeoutMs:120000/2,requestTimeoutMs:budget==='request'?120:1000,requestIntervalMs:0,fetchImpl:()=>response}),new Set([url]))
 // Source opening reservation is half of sourceTimeoutMs, so use the original
 // source deadline in closing phase rather than accidentally testing reservation.
 if(budget==='source')reader.beginClosing()
 const result=await settle(reader.read(url,'html'));reader.close()
 if(elapsed<120){assert.equal(result.error,undefined);assert.equal(thenCalls,1);assert.equal(reads,2)}
 else{assert.equal(result.error?.name,'TimeoutError');assert.equal(thenCalls,0,'Expired getReader then-getter must not invoke returned callable');assert.equal(reads,0)}
 assert(disposals<=1)
})
for(const reason of [null,0,Object.freeze({kind:'caller'})])test('async getReader then-getter cannot invoke callable after exact caller abort '+String(reason),async t=>{
 let now=0,thenCalls=0;t.mock.method(performance,'now',()=>now);const caller=new AbortController()
 const concrete={read(){assert.fail('No stream read after caller abort')},cancel(){},releaseLock(){}}
 const thenable={get then(){caller.abort(reason);return resolve=>{thenCalls++;resolve(concrete)}},cancel(){},releaseLock(){}}
 const response={status:200,url,redirected:false,headers,body:{getReader(){return thenable},cancel(){}}}
 const reader=createCurrentReader(captureCurrentOptions({},{signal:caller.signal,requestIntervalMs:0,fetchImpl:()=>response}),new Set([url]))
 const result=await settle(reader.read(url,'html'));try{reader.close()}catch(error){assert(error===reason,'Close caller reason changed')}await Promise.resolve();assert(result.error===reason,'Exact opaque caller reason changed');assert.equal(thenCalls,0,'Aborted getReader must not invoke returned callable')
})
for(const stage of ['done','value'])for(const elapsed of [90,120,150])test(stage+' getter preserves original deadline at '+elapsed,async t=>{
 let now=0,reads=0,values=0;t.mock.method(performance,'now',()=>now)
 const chunk={get done(){if(stage==='done')now=elapsed;return false},get value(){values++;if(stage==='value')now=elapsed;return bytes}}
 const stream={read(){reads++;return Promise.resolve(reads===1?chunk:{done:true})},cancel(){},releaseLock(){}}
 const response={status:200,url,redirected:false,headers,body:{getReader(){return stream},cancel(){}}}
 const reader=createCurrentReader(captureCurrentOptions({},{sourceTimeoutMs:1500,requestTimeoutMs:120,requestIntervalMs:0,fetchImpl:()=>response}),new Set([url]))
 const result=await settle(reader.read(url,'html'));reader.close()
 if(elapsed<120){assert.equal(result.error,undefined);assert.equal(reads,2)}else{assert.equal(result.error?.name,'TimeoutError');assert.equal(reads,1);if(stage==='done')assert.equal(values,0)}
})
for(const reason of [undefined,null,0,Object.freeze({kind:'entry'})])test('known source entry expiry stops later getter with caller priority '+String(reason),async t=>{
 let now=0,later=0,reads=0;t.mock.method(performance,'now',()=>now);const caller=new AbortController()
 const input={signal:caller.signal,get sourceTimeoutMs(){now=150;if(reason!==undefined)caller.abort(reason);return 100},get fetchPage(){later++;throw Error('Later getter')},fetchImpl(){reads++}}
 const result=await settle(run(input));if(reason===undefined)assert.equal(result.error?.name,'TimeoutError');else assert(result.error===reason,'Exact entry caller reason changed');assert.equal(later,0);assert.equal(reads,0)
})
for(const stage of ['late-status','late-url','timely-url-throw','timely-cancel'])test('denial physical receipt and deadline ownership '+stage,async t=>{
 let now=0,reads=0,cancels=0,bodyReads=0;t.mock.method(performance,'now',()=>now)
 const response={get status(){if(stage==='late-status')now=150;return 403},get url(){if(stage==='late-url')now=150;if(stage==='timely-url-throw')throw Error('URL unavailable');return url},body:{getReader(){bodyReads++;throw Error('Denied body read')},cancel(){cancels++;if(stage==='timely-cancel')now=150;return Promise.resolve()}}}
 const reader=createCurrentReader(captureCurrentOptions({},{sourceTimeoutMs:1500,requestTimeoutMs:120,requestIntervalMs:0,fetchImpl:()=>{reads++;return response}}),new Set([url]))
 const result=await settle(reader.read(url,'html'));reader.close();if(stage==='late-status')assert.equal(result.error?.name,'TimeoutError');else{assert.equal(result.error?.status,403);assert.equal(reader.receipts[0].status,403)}assert.equal(reads,1);assert.equal(cancels,1);assert.equal(bodyReads,0)
})

for(const budget of ['request','source'])for(const elapsed of [90,120,150])test(budget+' getReader return checks deadline before then property at '+elapsed,async t=>{
 let now=0,thenGets=0,reads=0;t.mock.method(performance,'now',()=>now)
 const stream={get then(){thenGets++;return undefined},read(){reads++;return Promise.resolve(reads===1?{done:false,value:bytes}:{done:true})},cancel(){},releaseLock(){}}
 const response={status:200,url,redirected:false,headers,body:{getReader(){now=elapsed;return stream},cancel(){}}}
 const reader=createCurrentReader(captureCurrentOptions({},{sourceTimeoutMs:budget==='source'?120:1500,requestTimeoutMs:budget==='request'?120:1000,requestIntervalMs:0,fetchImpl:()=>response}),new Set([url]))
 if(budget==='source')reader.beginClosing()
 const result=await settle(reader.read(url,'html'));reader.close()
 if(elapsed<120){assert.equal(result.error,undefined);assert(thenGets>0);assert.equal(reads,2)}
 else{assert.equal(result.error?.name,'TimeoutError');assert.equal(thenGets,0,'Expired getReader must not inspect returned then getter');assert.equal(reads,0)}
})
for(const reason of [null,0,Object.freeze({kind:'caller-after-getReader'})])test('caller abort inside getReader prevents returned then getter '+String(reason),async()=>{
 let thenGets=0;const caller=new AbortController(),stream={get then(){thenGets++;return undefined},read(){assert.fail('No read after caller abort')},cancel(){},releaseLock(){}}
 const response={status:200,url,redirected:false,headers,body:{getReader(){caller.abort(reason);return stream},cancel(){}}}
 const reader=createCurrentReader(captureCurrentOptions({},{signal:caller.signal,requestIntervalMs:0,fetchImpl:()=>response}),new Set([url]))
 const result=await settle(reader.read(url,'html'));try{reader.close()}catch(error){assert(error===reason,'Close caller reason changed')}assert(result.error===reason,'Exact caller reason changed');assert.equal(thenGets,0,'Aborted getReader must not inspect returned then getter')
})

for(const stage of ['getReader-getter','read-getter','read-return','chunk-then-getter'])for(const reason of [undefined,null,0,Object.freeze({kind:'body-boundary'})])test(stage+' prevents continuation after '+String(reason),async t=>{
 let now=0,nextCalls=0,cancels=0,releases=0;const caller=new AbortController();t.mock.method(performance,'now',()=>now)
 const cross=()=>{if(reason===undefined)now=150;else caller.abort(reason)}
 const stream={get read(){if(stage==='read-getter'){cross();return()=>{nextCalls++;return undefined}}return()=>{if(stage==='read-return'){cross();return{get then(){nextCalls++;return undefined}}}if(stage==='chunk-then-getter')return{get then(){cross();return()=>{nextCalls++}}};return{done:true}}},cancel(){cancels++},releaseLock(){releases++}}
 const body={get getReader(){if(stage==='getReader-getter'){cross();return()=>{nextCalls++}}return()=>stream},cancel(){cancels++}}
 const io=createCurrentReader(captureCurrentOptions({},{signal:caller.signal,sourceTimeoutMs:1500,requestTimeoutMs:120,requestIntervalMs:0,fetchImpl:()=>({status:200,url,redirected:false,headers,body})}),new Set([url]))
 const result=await settle(io.read(url,'html'));try{io.close()}catch(error){assert(error===reason,'Close caller identity changed')}
 if(reason===undefined)assert.equal(result.error?.name,'TimeoutError');else assert(result.error===reason,'Original caller identity changed')
 assert.equal(nextCalls,0,'No body continuation after owned boundary');assert.equal(cancels,1);assert.equal(releases,stage==='getReader-getter'?0:1)
})
for(const reason of [undefined,null,0,Object.freeze({kind:'fulfilled-owner'})])test('fulfilled native reader promise retains disposal after '+String(reason),async t=>{
 let now=0,reads=0,cancels=0,releases=0;const caller=new AbortController();t.mock.method(performance,'now',()=>now)
 const stream={read(){reads++;return{done:true}},cancel(){cancels++},releaseLock(){releases++}}
 const body={async getReader(){if(reason===undefined)now=150;else caller.abort(reason);return stream},cancel(){cancels++}}
 const io=createCurrentReader(captureCurrentOptions({},{signal:caller.signal,sourceTimeoutMs:1500,requestTimeoutMs:120,requestIntervalMs:0,fetchImpl:()=>({status:200,url,redirected:false,headers,body})}),new Set([url]))
 const result=await settle(io.read(url,'html'));try{io.close()}catch(error){assert(error===reason,'Close caller identity changed')}await new Promise(resolve=>setImmediate(resolve))
 if(reason===undefined)assert.equal(result.error?.name,'TimeoutError');else assert(result.error===reason,'Original caller identity changed')
 assert.equal(reads,0);assert.equal(cancels,1);assert.equal(releases,1)
})
test('timely native promises and ordinary thenables preserve original byte streams',async()=>{
 for(const asynchronous of ['native','thenable']){
  let reads=0,cancels=0,releases=0
  const stream={read(){reads++;return reads===1?{done:false,value:bytes}:{done:true}},cancel(){cancels++},releaseLock(){releases++}}
  const response={status:200,url,redirected:false,headers,body:{getReader(){return asynchronous==='native'?Promise.resolve(stream):{then(resolve){resolve(stream)}}},cancel(){cancels++}}}
  const io=createCurrentReader(captureCurrentOptions({},{requestIntervalMs:0,fetchImpl:()=>response}),new Set([url]))
  try{const result=await io.read(url,'html');assert(result.raw.equals(Buffer.from(bytes)));assert.equal(reads,2);assert.equal(cancels,0);assert.equal(releases,1)}finally{io.close()}
 }
})
