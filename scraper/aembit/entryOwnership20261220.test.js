import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.fetch=async()=>{throw Error('Offline entry tests forbid real network')}
const {run,CAREERS_URL,LIST_URL,EMBED_URL}=await import('./script.js')
for(const reason of [null,0,Object.freeze({caller:'aembit'})])for(const throws of [false,true])test(`caller owns callback getter cancellation ${String(reason)} throws=${throws}`,async()=>{
 const caller=new AbortController(),secondary=Object.freeze({secondary:true});let signalReads=0,jsonReads=0
 const options={get signal(){signalReads++;if(caller.signal.aborted)throw secondary;return caller.signal},get fetchPage(){caller.abort(reason);if(throws)throw secondary;return undefined},get fetchJson(){jsonReads++;throw secondary}}
 const outcome=await run(options).then(value=>({value}),error=>({error}))
 assert(outcome.error===reason,'Exact original caller reason must win');assert.equal(signalReads,1);assert.equal(jsonReads,0)
})
for(const key of ['fetchPage','fetchJson'])test(`partial ${key} hook is rejected before callbacks or native traffic`,async()=>{
 let calls=0
 const outcome=await run({[key]:async()=>{calls++;throw Error('Partial hook must not be invoked')}}).then(value=>({value}),error=>({error}))
 assert.equal(outcome.error?.message,'Aembit legacy transport requires both fetchPage and fetchJson callbacks');assert.equal(calls,0)
})
test('complete explicit historical callbacks retain their separate empty-envelope compatibility',async()=>{
 const calls=[]
 const jobs=await run({fetchPage:async url=>{calls.push(url);return{status:200,finalUrl:url,html:'<div id="BambooHR" data-domain="aembit.bamboohr.com"></div>'}},fetchJson:async url=>{calls.push(url);return url===LIST_URL?{meta:{totalCount:0},result:[]}:{success:true,version:'1.0.0',departments:[],labels:{blankStateTitle:'We currently have no open positions.'}}}})
 assert.deepEqual(calls,[CAREERS_URL,LIST_URL,EMBED_URL]);assert.equal(jobs.length,0)
})
