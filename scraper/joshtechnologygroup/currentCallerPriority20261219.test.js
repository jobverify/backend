import assert from 'node:assert/strict'
import test from 'node:test'
import {run,createJoshTechnologyGroupScraper} from './script.js'
const entries=[['public',options=>run(options)],['factory',options=>createJoshTechnologyGroupScraper().run(options)]],reasons=[['frozen-object',Object.freeze({owner:'Josh exact caller'})],['null',null],['false',false],['zero',0],['empty-string',''],['string','caller cancellation']]
for(const [entry,invoke]of entries)for(const getter of['fetchText','fetchImpl'])for(const invalid of[false,0,'invalid'])for(const [label,reason]of reasons)test('Josh '+entry+' '+getter+' abort then returns '+String(invalid)+' retains '+label,async()=>{
 const caller=new AbortController(),counts={signal:0,fetchText:0,fetchImpl:0,reads:0},options={requestIntervalMs:0,get signal(){counts.signal++;return caller.signal},get fetchText(){counts.fetchText++;if(getter==='fetchText'){caller.abort(reason);return invalid}return undefined},get fetchImpl(){counts.fetchImpl++;if(getter==='fetchImpl'){caller.abort(reason);return invalid}return async()=>{counts.reads++;throw Error('No request after cancellation')}}}
 await assert.rejects(invoke(options),error=>error===reason);assert.equal(caller.signal.reason,reason);assert.equal(counts.signal,1);assert.equal(counts.fetchText,1);assert.equal(counts.fetchImpl,getter==='fetchText'?0:1);assert.equal(counts.reads,0)
})
for(const [entry,invoke]of entries)for(const getter of['fetchText','fetchImpl'])for(const [label,reason]of reasons)test('Josh '+entry+' throwing '+getter+' getter preserves already captured '+label,async()=>{
 const caller=new AbortController();let reads=0,otherGetter=0;const options={signal:caller.signal,requestIntervalMs:0,get fetchText(){if(getter==='fetchText'){caller.abort(reason);throw Error('Unrelated getter failure')}return undefined},get fetchImpl(){otherGetter++;if(getter==='fetchImpl'){caller.abort(reason);throw Error('Unrelated getter failure')}return async()=>{reads++}}}
 await assert.rejects(invoke(options),error=>error===reason);assert.equal(reads,0);assert.equal(otherGetter,getter==='fetchText'?0:1)
})
for(const [entry,invoke]of entries)for(const invalid of[false,0,'invalid'])test('Josh '+entry+' still rejects invalid fetchText '+String(invalid)+' without cancellation or reads',async()=>{
 let reads=0;const caller=new AbortController();await assert.rejects(invoke({signal:caller.signal,fetchText:invalid,fetchImpl:async()=>{reads++;throw Error('Invalid callback must not fetch')}}),error=>error instanceof TypeError&&/fetchText must be a function/.test(error.message));assert.equal(caller.signal.aborted,false);assert.equal(reads,0)
})
for(const [entry,invoke]of entries)for(const [label,reason]of reasons)test('Josh '+entry+' pre-aborted '+label+' never touches later option getters',async()=>{
 const caller=new AbortController();caller.abort(reason);let getters=0;await assert.rejects(invoke({signal:caller.signal,get fetchText(){getters++;throw Error('No later getter')},get fetchImpl(){getters++;throw Error('No later getter')}}),error=>error===reason);assert.equal(getters,0)
})
for(const [entry,invoke]of entries)for(const [label,reason]of reasons)test('Josh '+entry+' legacy guard stops after cancelling getter '+label,async()=>{
 const caller=new AbortController();let laterGetters=0,reads=0;await assert.rejects(invoke({signal:caller.signal,fetchText:async()=>{reads++;return''},get probeUrl(){caller.abort(reason);return null},get fetchBrowserText(){laterGetters++;throw Error('Must not touch later getter')}}),error=>error===reason);assert.equal(laterGetters,0);assert.equal(reads,0)
})
