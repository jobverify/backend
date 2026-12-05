import assert from 'node:assert/strict'
import test from 'node:test'
import {boundedDeclaredPublicRead} from './boundedDeclaredPublicRead.js'

// Synthetic reader-ownership controls only. These are not employer captures or
// evidence of current inventory, country, availability, or company coverage.
const url='https://synthetic-owned-reader.invalid/careers'
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return{promise,resolve,reject}}
const turn=()=>new Promise(resolve=>setImmediate(resolve))
const opaque=()=>Object.freeze({get message(){throw Error('Opaque reason inspected')},toString(){throw Error('Opaque reason coerced')}})
const stats=()=>({opens:0,reads:0,bodyCancels:0,readerCancels:0,releases:0,bodyReasons:[],readerReasons:[]})
const readerFor=state=>({
 read(){state.reads++;return new Promise(()=>{})},
 cancel(reason){state.readerCancels++;state.readerReasons.push(reason);return Promise.resolve()},
 releaseLock(){state.releases++},
})
const responseFor=(state,getReader)=>({url,status:200,headers:new Headers({'content-type':'text/plain'}),body:{
 getReader(){state.opens++;return getReader()},
 cancel(reason){state.bodyCancels++;state.bodyReasons.push(reason);return Promise.resolve()},
}})
const read=(response,options={})=>boundedDeclaredPublicRead(url,{fetchImpl:()=>response,overflowError:Error('Synthetic overflow'),...options})

for(const asynchronous of[false,true])for(const kind of['null','opaque'])test((asynchronous?'async':'sync')+' getReader cancellation transfers one owner for '+kind+' caller reason',async()=>{
 const caller=new AbortController(),reason=kind==='null'?null:opaque(),state=stats(),reader=readerFor(state)
 const response=responseFor(state,()=>{caller.abort(reason);return asynchronous?Promise.resolve(reader):reader})
 let rejected=false
 try{await read(response,{signal:caller.signal})}catch(error){rejected=true;assert.equal(error,reason)}
 await turn()
 assert.equal(rejected,true)
 assert.equal(state.opens,1)
 assert.equal(state.reads,0)
 assert.equal(state.bodyCancels,asynchronous?1:0,'an actual synchronous reader transfers disposal; a pending adapter retains its original body owner')
 assert.equal(state.readerCancels,1)
 assert.equal(state.releases,1)
 assert.equal(state.readerReasons[0],reason)
})

test('an asynchronously acquired reader arriving after cancellation owns one late disposal',async()=>{
 const caller=new AbortController(),reason=opaque(),state=stats(),entered=deferred(),delivery=deferred(),reader=readerFor(state)
 const response=responseFor(state,()=>{entered.resolve();return delivery.promise})
 let rejected=false
 const operation=read(response,{signal:caller.signal}).then(()=>assert.fail('Canceled acquisition completed'),error=>{rejected=true;assert.equal(error,reason)})
 await entered.promise;caller.abort(reason);await operation
 assert.equal(rejected,true)
 assert.equal(state.bodyCancels,1,'a pending adapter still owns an original body that must be canceled')
 assert.equal(state.readerCancels,0)
 delivery.resolve(reader);await turn()
 assert.equal(state.bodyCancels,1)
 assert.equal(state.readerCancels,1)
 assert.equal(state.releases,1)
 assert.equal(state.reads,0)
 assert.equal(state.readerReasons[0],reason)
})

test('a late asynchronous acquisition failure cancels the original body with the caller reason once',async()=>{
 const caller=new AbortController(),reason=opaque(),state=stats(),entered=deferred(),delivery=deferred()
 const response=responseFor(state,()=>{entered.resolve();return delivery.promise})
 const operation=read(response,{signal:caller.signal}).then(()=>assert.fail('Canceled acquisition completed'),error=>assert.equal(error,reason))
 await entered.promise;caller.abort(reason);await operation
 assert.equal(state.bodyCancels,1)
 delivery.reject(opaque());await turn()
 assert.equal(state.bodyCancels,1)
 assert.equal(state.bodyReasons[0],reason)
 assert.equal(state.readerCancels,0)
 assert.equal(state.releases,0)
})

for(const asynchronous of[false,true])test((asynchronous?'async':'sync')+' getReader rejection retains exact failure and disposes the original body once',async()=>{
 const reason=opaque(),state=stats()
 const response=responseFor(state,()=>{if(asynchronous)return Promise.reject(reason);throw reason})
 let rejected=false
 try{await read(response)}catch(error){rejected=true;assert.equal(error,reason)}
 await turn()
 assert.equal(rejected,true)
 assert.equal(state.bodyCancels,1)
 assert.equal(state.bodyReasons[0],reason)
 assert.equal(state.readerCancels,0)
 assert.equal(state.releases,0)
})

test('a getReader getter failure preserves the original body owner',async()=>{
 const reason=opaque(),state=stats(),response=responseFor(state,()=>assert.fail('Getter must fail first'))
 Object.defineProperty(response.body,'getReader',{get(){throw reason}})
 let rejected=false
 try{await read(response)}catch(error){rejected=true;assert.equal(error,reason)}
 assert.equal(rejected,true)
 assert.equal(state.bodyCancels,1)
 assert.equal(state.bodyReasons[0],reason)
})

test('caller cancellation during a throwing getReader preserves the exact null reason',async()=>{
 const caller=new AbortController(),state=stats(),response=responseFor(state,()=>{caller.abort(null);throw opaque()})
 let rejected=false
 try{await read(response,{signal:caller.signal})}catch(error){rejected=true;assert.equal(error,null)}
 assert.equal(rejected,true)
 assert.equal(state.bodyCancels,1)
 assert.equal(state.bodyReasons[0],null)
})

test('poisoned cancel and release getters cannot replace caller cancellation',async()=>{
 const caller=new AbortController(),reason=opaque(),state=stats(),entered=deferred()
 const reader={read(){entered.resolve();return new Promise(()=>{})},get cancel(){state.readerCancels++;throw opaque()},get releaseLock(){state.releases++;throw opaque()}}
 const operation=read(responseFor(state,()=>reader),{signal:caller.signal}).then(()=>assert.fail('Canceled read completed'),error=>assert.equal(error,reason))
 await entered.promise;caller.abort(reason);await operation;await turn()
 assert.equal(state.bodyCancels,0)
 assert.equal(state.readerCancels,1)
 assert.equal(state.releases,1)
})

test('a response arriving after cancellation is disposed without acquiring its reader',async()=>{
 const caller=new AbortController(),reason=opaque(),state=stats(),entered=deferred(),delivery=deferred()
 const operation=boundedDeclaredPublicRead(url,{signal:caller.signal,fetchImpl(){entered.resolve();return delivery.promise}}).then(()=>assert.fail('Canceled fetch completed'),error=>assert.equal(error,reason))
 await entered.promise;caller.abort(reason);await operation
 delivery.resolve(responseFor(state,()=>assert.fail('Late reader cannot be opened')));await turn()
 assert.equal(state.opens,0)
 assert.equal(state.bodyCancels,1)
 assert.equal(state.bodyReasons[0],reason)
})

for(const method of['GET','POST'])test(method+' preserves its admitted descriptor and exact successful original entity',async()=>{
 const bytes=Buffer.from('Synthetic original — criteria\n'),request=method==='GET'?{method}:{method,body:'id=123'}
 const response=Object.defineProperty(new Response(bytes,{status:200,headers:{'content-type':'text/plain','x-original':'retained'}}),'url',{value:url})
 const result=await boundedDeclaredPublicRead(url,{request,fetchImpl:(requested,init)=>{
  assert.equal(requested,url)
  assert.equal(init.method,method)
  assert.equal(init.body,request.body)
  assert.equal(init.redirect,'manual')
  return response
 }})
 assert.deepEqual(Buffer.from(result.bodyBase64,'base64'),bytes)
 assert.equal(result.status,200)
 assert.equal(result.url,url)
 assert.equal(result.headers['x-original'],'retained')
 assert.equal(response.body.locked,false)
})

test('a never-settled asynchronous reader acquisition cancels its original body and releases the caller',async()=>{
 const caller=new AbortController(),reason=opaque(),state=stats(),entered=deferred()
 const response=responseFor(state,()=>{entered.resolve();return new Promise(()=>{})})
 const operation=read(response,{signal:caller.signal}).then(()=>assert.fail('Canceled acquisition completed'),error=>assert.equal(error,reason))
 await entered.promise;caller.abort(reason);await operation
 assert.equal(state.bodyCancels,1)
 assert.equal(state.bodyReasons[0],reason)
 assert.equal(state.readerCancels,0)
 assert.equal(state.releases,0)
})

for(const settlement of['resolve','reject','never'])test('pending thenable acquisition '+settlement+' preserves original-body and late-reader ownership',async()=>{
 const caller=new AbortController(),reason=opaque(),state=stats(),entered=deferred(),reader=readerFor(state)
 let resolveAcquired,rejectAcquired,thenReads=0
 const thenable={get then(){thenReads++;return(resolve,reject)=>{resolveAcquired=resolve;rejectAcquired=reject;entered.resolve()}}}
 const response=responseFor(state,()=>thenable)
 const operation=read(response,{signal:caller.signal}).then(()=>assert.fail('Canceled acquisition completed'),error=>assert.equal(error,reason))
 await entered.promise;caller.abort(reason);await operation
 assert.equal(thenReads,1)
 assert.equal(state.bodyCancels,1)
 assert.equal(state.bodyReasons[0],reason)
 if(settlement==='resolve')resolveAcquired(reader)
 if(settlement==='reject')rejectAcquired(opaque())
 await turn()
 assert.equal(state.bodyCancels,1)
 assert.equal(state.readerCancels,settlement==='resolve'?1:0)
 assert.equal(state.releases,settlement==='resolve'?1:0)
 assert.equal(state.reads,0)
})

test('a poisoned acquisition then getter retains the exact failure and body cleanup',async()=>{
 const reason=opaque(),state=stats();let inspected=0
 const response=responseFor(state,()=>({get then(){inspected++;throw reason}}))
 let rejected=false
 try{await read(response)}catch(error){rejected=true;assert.equal(error,reason)}
 assert.equal(rejected,true)
 assert.equal(inspected,1)
 assert.equal(state.bodyCancels,1)
 assert.equal(state.bodyReasons[0],reason)
})
