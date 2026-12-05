import test from 'node:test'
import assert from 'node:assert/strict'
import {collectCurrentFlatgigs} from './currentInventory.js'
import {fetchNativePacket} from './nativeTransport.js'
import {CAREERS_URL,EMBED_URL,CLIENT_URL} from './nativeContract.js'

const home='https://flatgigs.com/'
const denied=error=>error.accessChallenge===true&&error.failureKind==='blocked_or_access_denied'&&error.abortRetries===true&&error.softFailure===true&&error.lifecycleCleanupAllowed===false&&error.sourceScopeComplete===false
for(const [label,run,url,status]of[
 ['current200',collectCurrentFlatgigs,home,200],['current503',collectCurrentFlatgigs,home,503],
 ['retained200',options=>fetchNativePacket(CAREERS_URL,options),CAREERS_URL,200],
 ['retained302',options=>fetchNativePacket(EMBED_URL,options),EMBED_URL,302],
])for(const header of ['cf-mitigated','x-amzn-waf-action'])test(label+' explicit '+header+' is typed before body acquisition with one bounded cancellation',async()=>{
 let calls=0,opens=0,cancels=0
 await assert.rejects(run({fetchImpl:async()=>{
  calls++
  return{status,url,redirected:false,headers:new Headers({'content-type':'application/octet-stream',[header]:' CHALLENGE ','retry-after':'7'}),body:{getReader(){opens++;throw Error('Challenge body must remain unread')},cancel(){cancels++;return new Promise(()=>{})}}}
 }}),error=>denied(error)&&error.status===status&&error.httpStatus===status&&(status!==503||error.retryDelayMs===7000))
 assert.equal(calls,1);assert.equal(opens,0);assert.equal(cancels,1)
})
for(const header of ['cf-mitigated','x-amzn-waf-action'])test('current complete injected '+header+' packet preserves explicit metadata without decoding the entity',async()=>{
 let calls=0,reads=0
 await assert.rejects(collectCurrentFlatgigs({fetchPage:async()=>{
  calls++;return{url:home,status:200,headers:{'content-type':'text/html',[header]:'challenge'},get bodyBase64(){reads++;throw Error('Challenge body must remain undecoded')}}
 }}),error=>denied(error)&&error.status===200)
 assert.equal(calls,1);assert.equal(reads,0)
})
for(const [label,run,url]of[['current',collectCurrentFlatgigs,home],['retained',options=>fetchNativePacket(CAREERS_URL,options),CAREERS_URL]])test(label+' expected200 foreign final URL cannot gain challenge authority',async()=>{
 const body=new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('<p>Foreign</p>'));controller.close()}})
 await assert.rejects(run({fetchImpl:async()=>({status:200,url:url+'foreign',redirected:false,headers:new Headers({'content-type':'text/html','cf-mitigated':'challenge'}),body})}),error=>error?.accessChallenge!==true)
 assert.equal(body.locked,false)
})
for(const [label,run,url]of[['current',collectCurrentFlatgigs,home],['retained',options=>fetchNativePacket(CAREERS_URL,options),CAREERS_URL]])test(label+' caller cancellation during challenge disposal retains its exact null reason',async()=>{
 const caller=new AbortController();let cancels=0,opens=0,rejected=false
 try{await run({signal:caller.signal,fetchImpl:async()=>({status:200,url,redirected:false,headers:new Headers({'cf-mitigated':'challenge'}),body:{getReader(){opens++;throw Error('unread')},cancel(){cancels++;caller.abort(null);return new Promise(()=>{})}}})})}catch(error){rejected=true;assert.equal(error,null)}
 assert.equal(rejected,true);assert.equal(cancels,1);assert.equal(opens,0)
})
test('ordinary retained publisher302 keeps the exact reviewed redirect and original bytes',async()=>{
 const response=Object.defineProperty(new Response('Original redirect',{status:302,headers:{'content-type':'text/html',location:CLIENT_URL,'cf-mitigated':'not-challenge'}}),'url',{value:EMBED_URL})
 const packet=await fetchNativePacket(EMBED_URL,{fetchImpl:async()=>response})
 assert.equal(packet.status,302);assert.equal(packet.redirectLocation,CLIENT_URL);assert.equal(packet.body,'Original redirect')
})
test('ordinary retained200 with challenge-like unrelated header keeps its original entity',async()=>{
 const response=Object.defineProperty(new Response('<h1>Career</h1>',{headers:{'content-type':'text/html','x-amzn-waf-action':'challenge-extra'}}),'url',{value:CAREERS_URL})
 const packet=await fetchNativePacket(CAREERS_URL,{fetchImpl:async()=>response})
 assert.equal(packet.status,200);assert.equal(packet.body,'<h1>Career</h1>')
})
