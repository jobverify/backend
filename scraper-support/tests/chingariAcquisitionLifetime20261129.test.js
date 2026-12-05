import test from 'node:test'
import assert from 'node:assert/strict'
import {nativeTransport} from '../../scraper/chingari/transport20261107.js'
const url='https://careers.example.org/declared-native',partial=Buffer.from('original partial entity')
const cases=[[200,null],[200,'cf-mitigated'],[202,'x-amzn-waf-action'],[503,'cf-mitigated']]
const headers=header=>new Headers({'content-type':'text/html',...(header?{[header]:'challenge'}:{})})
const flush=()=>new Promise(resolve=>setImmediate(resolve))
async function exact(promise,reason){let rejected=false;try{await promise}catch(error){rejected=true;assert.equal(error,reason)}assert.equal(rejected,true)}
function recorder(){let receipt;const publications=[];return{retain:value=>{receipt=value;publications.push(structuredClone(value))},get receipt(){return receipt},publications}}
for(const[status,header]of cases){
 test('Chingari discards an HTTP'+status+' late fetch after its local deadline: '+(header??'ordinary'),async t=>{
  let settle,cancels=0,opens=0;const audit=recorder()
  t.mock.method(globalThis,'fetch',()=>new Promise(resolve=>{settle=resolve}))
  await assert.rejects(nativeTransport({timeoutMs:40,onReceipt:audit.retain})(url,{}),error=>error.code==='CHINGARI_READ_TIMEOUT')
  assert.equal(typeof settle,'function');assert.equal(audit.publications.length,0)
  settle({status,url,redirected:false,headers:headers(header),body:{getReader(){opens++;throw Error('unowned late body opened')},cancel(){cancels++;return Promise.reject(Error('controlled disposal rejection'))}}})
  await flush();assert.equal(audit.publications.length,0);assert.equal(cancels,1);assert.equal(opens,0)
 })
 for(const completion of['chunk','EOF'])test('Chingari HTTP'+status+' '+(header??'ordinary')+' preserves its terminal partial receipt after a late '+completion,async t=>{
  let settle,reads=0,cancels=0,releases=0;const audit=recorder()
  const entity={status,url,redirected:false,headers:headers(header),body:{getReader(){return{read(){reads++;return reads===1?Promise.resolve({done:false,value:partial}):new Promise(resolve=>{settle=resolve})},cancel(){cancels++},releaseLock(){releases++}}}}}
  t.mock.method(globalThis,'fetch',async()=>entity)
  const reject=error=>header?error.status===status&&error.failureKind==='blocked_or_access_denied':error.code==='CHINGARI_READ_TIMEOUT'
  try{
   await assert.rejects(nativeTransport({timeoutMs:40,onReceipt:audit.retain})(url,{}),reject)
   assert.equal(audit.receipt.bodyComplete,false);assert.equal(Buffer.from(audit.receipt.rawBodyBase64,'base64').toString(),partial.toString());assert.equal(cancels,1);assert.equal(releases,1)
   const terminal=structuredClone(audit.receipt),count=audit.publications.length
   assert.equal(typeof settle,'function');settle(completion==='EOF'?{done:true}:{done:false,value:Buffer.from('late bytes must be discarded')});await flush()
   assert.deepEqual(audit.receipt,terminal);assert.equal(audit.publications.length,count);assert.equal(cancels,1);assert.equal(releases,1)
  }finally{settle?.({done:true})}
 })
}
const opaque=Object.freeze({get message(){throw Error('opaque caller reason inspected')}})
for(const[name,reason]of[['null',null],['opaque',opaque]]){
 test('Chingari preserves exact '+name+' caller cancellation before disposing a late fetch',async t=>{
  const caller=new AbortController(),audit=recorder();let settle,started,cancels=0
  const ready=new Promise(resolve=>{started=resolve})
  t.mock.method(globalThis,'fetch',()=>new Promise(resolve=>{settle=resolve;started()}))
  const pending=nativeTransport({timeoutMs:1000,onReceipt:audit.retain})(url,{signal:caller.signal})
  await ready;caller.abort(reason);await exact(pending,reason);assert.equal(audit.publications.length,0)
  settle({status:200,url,redirected:false,headers:headers('cf-mitigated'),body:{getReader(){throw Error('late body opened')},cancel(){cancels++}}});await flush()
  assert.equal(audit.publications.length,0);assert.equal(cancels,1)
 })
 test('Chingari preserves exact '+name+' caller cancellation and the final partial challenged entity',async t=>{
  const caller=new AbortController(),audit=recorder();let settle,started,reads=0,cancels=0,releases=0
  const ready=new Promise(resolve=>{started=resolve})
  t.mock.method(globalThis,'fetch',async()=>({status:200,url,redirected:false,headers:headers('cf-mitigated'),body:{getReader(){return{read(){reads++;if(reads===1)return Promise.resolve({done:false,value:partial});return new Promise(resolve=>{settle=resolve;started()})},cancel(){cancels++},releaseLock(){releases++}}}}}))
  const pending=nativeTransport({timeoutMs:1000,onReceipt:audit.retain})(url,{signal:caller.signal})
  try{
   await ready;caller.abort(reason);await exact(pending,reason)
   const terminal=structuredClone(audit.receipt),count=audit.publications.length
   assert.equal(cancels,1);assert.equal(releases,1);assert.equal(terminal.bodyComplete,false)
   settle({done:true});await flush();assert.deepEqual(audit.receipt,terminal);assert.equal(audit.publications.length,count)
  }finally{settle?.({done:true})}
 })
}
test('Chingari ordinary whole HTML preserves its raw entity and releases the reader once',async t=>{
 let reads=0,cancels=0,releases=0;const audit=recorder()
 t.mock.method(globalThis,'fetch',async()=>({status:200,url,redirected:false,headers:headers(null),body:{getReader(){return{async read(){reads++;return reads===1?{done:false,value:partial}:{done:true}},cancel(){cancels++},releaseLock(){releases++}}}}}))
 const result=await nativeTransport({timeoutMs:1000,onReceipt:audit.retain})(url,{})
 assert.equal(result,audit.receipt);assert.equal(result.bodyComplete,true);assert.equal(result.body,partial.toString());assert.equal(Buffer.from(result.rawBodyBase64,'base64').toString(),partial.toString());assert.equal(cancels,0);assert.equal(releases,1)
})
