import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.fetch=async()=>{throw Error('Offline entry tests forbid real network')}
const {run}=await import('./script.js')
for(const reason of [null,0,Object.freeze({caller:'aandb'})])for(const throws of [false,true])test(`caller owns callback getter cancellation ${String(reason)} throws=${throws}`,async()=>{
 const caller=new AbortController(),secondary=Object.freeze({secondary:true});let signalReads=0,callbackReads=0
 const options={get signal(){signalReads++;if(caller.signal.aborted)throw secondary;return caller.signal},get fetchPage(){callbackReads++;caller.abort(reason);if(throws)throw secondary;return undefined}}
 const outcome=await run(options).then(value=>({value}),error=>({error}))
 assert(outcome.error===reason,'Exact original caller reason must win');assert.equal(signalReads,1);assert.equal(callbackReads,1)
})
