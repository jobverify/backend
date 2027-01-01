import assert from 'node:assert/strict'
import test from 'node:test'
import {setTimeout as delay} from 'node:timers/promises'
import {createBoundedPublicCareerTransport} from '../utils/boundedPublicCareerTransport.js'

const page='https://careers.example.org/openings',jsonURL=page+'/data',scriptURL='https://assets.example.org/jobs.js'
const admitted=new Set([page,jsonURL,scriptURL])
function packet({status=200,url=page,mime='text/html',body='<p>Native careers</p>',headers={},cancel=async()=>{},read}={}){
 const stats={reads:0,cancels:0,releases:0};let emitted=false
 const reader={
  async read(){stats.reads++;if(read)return read();if(emitted)return {done:true};emitted=true;return {done:false,value:Buffer.from(body)}},
  async cancel(){stats.cancels++;return cancel()},releaseLock(){stats.releases++},
 }
 return {stats,response:{status,url,headers:new Headers({'content-type':mime,...headers}),bodyUsed:false,
  body:{getReader:()=>reader,cancel:reader.cancel,[Symbol.asyncIterator]:()=>({next:reader.read,return:async()=>{await reader.cancel();return {done:true}}})}}}
}
function create(context,fetchImpl,extra={}){
 const io=createBoundedPublicCareerTransport({source:'bounded-test',allowedURL:(url,method)=>admitted.has(url)&&method==='GET',requestIntervalMs:0,fetchImpl,...extra})
 context.after(()=>io.close());return io
}

test('bounded reader preserves ordinary complete HTML JSON and JavaScript without changing request safety',async context=>{
 const calls=[]
 const io=create(context,async(url,init)=>{
  calls.push({url,init});const values=url===jsonURL?{body:'{"data":[1]}',mime:'application/json'}:url===scriptURL?{body:'const nativeJobs=[]',mime:'application/javascript'}:{}
  return packet({url,...values}).response
 })
 assert.equal(await io.fetchText(page),'<p>Native careers</p>');assert.deepEqual(await io.fetchJson(jsonURL),{data:[1]})
 assert.equal(await io.fetchScript(scriptURL),'const nativeJobs=[]')
 for(const {init}of calls){assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual');assert.ok(init.signal)}
})

for(const [header,value,status]of [['cf-mitigated','challenge',200],['x-amzn-waf-action','challenge',200],['CF-MiTiGaTeD',' CHALLENGE ',202],['x-amzn-waf-action','CHALLENGE',403]]){
 test('bounded reader preserves explicit '+header+' challenge HTTP'+status+' before any body read',async context=>{
  const p=packet({status,headers:{[header]:value}});let calls=0
  const io=create(context,async()=>{calls++;return p.response})
  await assert.rejects(io.fetchText(page),error=>error.httpStatus===status&&error.accessChallenge===true&&error.abortRetries===true&&error.failureKind==='blocked_or_access_denied')
  assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
  await assert.rejects(io.fetchText(page),/origin already denied/);assert.equal(calls,1)
 })
}

for(const status of [401,403,429,451,503])test('bounded reader retains typed HTTP'+status+' and retry metadata while disposing its unread body',async context=>{
 const p=packet({status,headers:{'retry-after':'7'}}),io=create(context,async()=>p.response)
 await assert.rejects(io.fetchText(page),error=>error.status===status&&error.httpStatus===status&&error.publicReadFailure===true&&(![429,503].includes(status)||error.retryDelayMs===7000))
 assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
})

test('nonchallenge headers preserve a successful body',async context=>{
 const p=packet({headers:{'cf-mitigated':'not-a-challenge'}}),io=create(context,async()=>p.response)
 assert.equal(await io.fetchText(page),'<p>Native careers</p>')
})

test('foreign final URL is terminal and disposes the unread response',async context=>{
 const p=packet({url:'https://foreign.example.org/openings'}),io=create(context,async()=>p.response)
 await assert.rejects(io.fetchText(page),/unexpected final URL/);assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
})

test('unexpected MIME is terminal and disposes the unread response',async context=>{
 const p=packet({mime:'application/octet-stream'}),io=create(context,async()=>p.response)
 await assert.rejects(io.fetchText(page),/unexpected response MIME/);assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
})

test('plain-text scripts require the exact configured URL',async context=>{
 const io=create(context,async url=>packet({url,mime:'text/plain; charset=utf-8',body:'const jobs=[]'}).response,
  {plainTextScriptURL:scriptURL})
 assert.equal(await io.fetchScript(scriptURL),'const jobs=[]')
 await assert.rejects(io.fetchScript(page),/unexpected response MIME/)
 await assert.rejects(io.fetchText(scriptURL),/unexpected response MIME/)
})

test('an observed typed challenge survives a local deadline while cleanup is pending',async context=>{
 const p=packet({headers:{'cf-mitigated':'challenge'},cancel:async()=>delay(45)}),io=create(context,async()=>p.response,{timeoutMs:15})
 await assert.rejects(io.fetchText(page),error=>error.httpStatus===200&&error.accessChallenge===true)
 assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
})

test('cleanup rejection cannot replace the observed HTTP error',async context=>{
 const p=packet({status:403,cancel:async()=>{throw Error('cleanup failed')}}),io=create(context,async()=>p.response)
 await assert.rejects(io.fetchText(page),error=>error.httpStatus===403)
})

test('cleanup that never settles cannot hold an observed primary failure forever',async context=>{
 const p=packet({status:403,cancel:()=>new Promise(()=>{})}),io=create(context,async()=>p.response,{timeoutMs:20})
 await assert.rejects(io.fetchText(page),error=>error.httpStatus===403);assert.equal(p.stats.cancels,1)
})

for(const reason of [null,Object.freeze({kind:'opaque caller reason'})])test('an opaque caller abort remains exact before starting any request',async context=>{
 const controller=new AbortController();controller.abort(reason);let calls=0
 const io=create(context,async()=>{calls++;return packet().response},{signal:controller.signal})
 await assert.rejects(io.fetchText(page),error=>error===reason);assert.equal(calls,0)
})

test('caller cancellation overrides an observed challenge without coercing its opaque reason',async context=>{
 const controller=new AbortController(),reason=Object.freeze({toString(){throw Error('must not coerce')}})
 const p=packet({headers:{'cf-mitigated':'challenge'},cancel:async()=>{controller.abort(reason)}})
 const io=create(context,async()=>p.response,{signal:controller.signal})
 await assert.rejects(io.fetchText(page),error=>error===reason);assert.equal(p.stats.cancels,1)
})

test('abort-ignoring late fetch disposes its response without beginning body interpretation',async context=>{
 const controller=new AbortController();let resolveFetch
 const p=packet(),io=create(context,()=>new Promise(resolve=>{resolveFetch=resolve}),{signal:controller.signal})
 const pending=io.fetchText(page);await new Promise(resolve=>setImmediate(resolve));controller.abort(null)
 await assert.rejects(pending,error=>error===null);resolveFetch(p.response);await delay(20)
 assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
})

test('cancellation during an owned body read cannot retain or return the late chunk',async context=>{
 const controller=new AbortController();let resolveRead,started
 const begun=new Promise(resolve=>{started=resolve}),p=packet({read:()=>{started();return new Promise(resolve=>{resolveRead=resolve})}})
 const io=create(context,async()=>p.response,{signal:controller.signal}),pending=io.fetchText(page)
 await begun;controller.abort(null);await assert.rejects(pending,error=>error===null)
 resolveRead({done:false,value:Buffer.from('late native data')});await delay(20)
 assert.equal(p.stats.reads,1);assert.equal(p.stats.cancels,1)
})

test('source close prevents another HTTP operation after an in-flight fetch settles late',async context=>{
 let resolveFetch,calls=0
 const p=packet(),io=create(context,()=>{calls++;return new Promise(resolve=>{resolveFetch=resolve})})
 const pending=io.fetchText(page);await new Promise(resolve=>setImmediate(resolve));io.close()
 await assert.rejects(pending);resolveFetch(p.response);await delay(20)
 await assert.rejects(io.fetchText(page));assert.equal(calls,1);assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
})

test('existing body-only injected readers remain supported and receive composed cancellation',async context=>{
 let signal
 const io=create(context,async()=>{throw Error('unexpected physical fetch')},{fetchText:async(_url,options)=>{signal=options.signal;return 'legacy injected body'}})
 assert.equal(await io.fetchText(page),'legacy injected body');assert.ok(signal)
})

test('a foreign or unqualified request is rejected before physical transport',async context=>{
 let calls=0;const io=create(context,async()=>{calls++;return packet().response})
 for(const url of ['http://careers.example.org/openings','https://careers.example.org/unreviewed','https://user@careers.example.org/openings'])await assert.rejects(io.fetchText(url),/outside bounded public contract/)
 assert.equal(calls,0)
})

test('ordinary fetch failures retain the existing bounded public-read error contract',async context=>{
 const io=create(context,async()=>{throw new TypeError('fetch failed')})
 await assert.rejects(io.fetchText(page),error=>error.publicReadFailure===true&&/bounded-test public read: fetch failed/.test(error.message))
})

test('the stream byte bound disposes its owned reader before another chunk can be retained',async context=>{
 const p=packet({body:'x'.repeat(4000001)}),io=create(context,async()=>p.response)
 await assert.rejects(io.fetchText(page),/response body limit/)
 assert.equal(p.stats.reads,1);assert.equal(p.stats.cancels,1);assert.equal(p.stats.releases,1)
})

test('malformed JSON never becomes an inventory response and releases its complete reader',async context=>{
 const p=packet({url:jsonURL,mime:'application/json',body:'{"data":'}),io=create(context,async()=>p.response)
 await assert.rejects(io.fetchJson(jsonURL),/malformed public JSON/);assert.equal(p.stats.releases,1)
})

test('metadata-complete async-iterable bodies remain supported without getReader',async context=>{
 const p=packet();delete p.response.body.getReader
 const io=create(context,async()=>p.response)
 assert.equal(await io.fetchText(page),'<p>Native careers</p>');assert.equal(p.stats.reads,2)
})

test('caller cancellation during origin pacing preserves the exact reason and starts no second fetch',async context=>{
 const controller=new AbortController();let calls=0
 const io=create(context,async()=>{calls++;return packet().response},{signal:controller.signal,requestIntervalMs:1000})
 await io.fetchText(page)
 const pending=io.fetchText(page);await new Promise(resolve=>setImmediate(resolve));controller.abort(null)
 await assert.rejects(pending,error=>error===null);assert.equal(calls,1)
})

test('caller cancellation before the queued operation starts prevents physical transport',async context=>{
 const controller=new AbortController();let calls=0
 const io=create(context,async()=>{calls++;return packet().response},{signal:controller.signal})
 const pending=io.fetchText(page);controller.abort(null)
 await assert.rejects(pending,error=>error===null);assert.equal(calls,0)
})
