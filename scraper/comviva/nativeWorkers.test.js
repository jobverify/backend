import test from 'node:test'
import assert from 'node:assert/strict'
import {readNativeWorkers} from './nativeWorkers.js'

const turn=()=>new Promise(resolve=>setImmediate(resolve))
function deferred(){let resolve;const promise=new Promise(done=>{resolve=done});return{promise,resolve}}

test('native source rejection waits for a buffered handoff body and its already-started worker followup',async()=>{
 const gate=deferred(),events=[],original=Object.freeze({reason:'first native worker failed'})
 let sourceSettled=false
 const source=readNativeWorkers([0,1],async row=>{
  if(row===0)throw original
  const response=await gate.promise
  assert.equal(await response.text(),'original complete handoff body')
  events.push('followup request');await Promise.resolve();events.push('worker finished')
 }).catch(error=>{sourceSettled=true;events.push('source rejected');return error})
 try{
  await turn();assert.equal(sourceSettled,false,'capture must not finalize while a started worker can follow a buffered response')
 }finally{gate.resolve(new Response('original complete handoff body'));await source}
 assert.equal(await source,original)
 assert.deepEqual(events,['followup request','worker finished','source rejected'])
})

test('native failure stops assigning rows, drains all started workers and preserves the first error identity',async()=>{
 const gate=deferred(),started=[],completed=[],first=Object.freeze({reason:'first failure'}),later=Object.freeze({reason:'later failure'})
 const source=readNativeWorkers([0,1,2,3,4,5],async row=>{
  started.push(row)
  if(row===0)throw first
  await gate.promise;completed.push(row)
  if(row===1)throw later
  return row
 }).then(()=>assert.fail('source must retain its failure'),error=>error)
 await turn();gate.resolve();assert.equal(await source,first)
 assert.deepEqual(started,[0,1,2,3]);assert.deepEqual(completed,[1,2,3])
})

test('a falsy native failure still stops assignment and is rethrown unchanged after draining',async()=>{
 const gate=deferred(),started=[]
 const source=readNativeWorkers([0,1,2,3,4,5],async row=>{
  started.push(row);if(row===0)throw 0
  await gate.promise;return row
 }).then(()=>({rejected:false}),error=>({rejected:true,error}))
 await turn();gate.resolve()
 assert.deepEqual(await source,{rejected:true,error:0});assert.deepEqual(started,[0,1,2,3])
})
