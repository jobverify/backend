import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,HOMEPAGE_URL} from './script.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-publication-20261129.json.gz',import.meta.url))))
const html=Buffer.from(fixture.packets.find(row=>row.status===200).bodyBase64,'base64').toString('utf8')

test('a genuine redirect to another publisher does not establish zero GGK vacancies',async()=>{
 const calls=[]
 await assert.rejects(run({fetchText:async url=>{calls.push(url);return html}}),error=>{
  assert.equal(error.failureKind,'source_inventory_unavailable');assert.equal(error.lifecycleCleanupAllowed,false)
  const audit=error.nativeCollectionEvidence
  assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null)
  assert.equal(audit.configuredEmployerQualified,false);assert.equal(audit.sourceNativeRaw[0].sourceNativeHtml,html)
  assert.equal(audit.sourceNativeRaw[0].country,null);assert.equal(audit.sourceNativeRaw[0].jobId,null)
  return true
 })
 assert.deepEqual(calls,[HOMEPAGE_URL])
})
test('a pre-cancelled GGK caller cannot read the redirected publisher',async()=>{
 const controller=new AbortController(),reason=Object.freeze({caller:'ggk stopped'});controller.abort(reason);let calls=0,caught
 try{await run({signal:controller.signal,fetchText:async()=>{calls++;return html}})}catch(error){caught=error}
 assert.equal(caught,reason);assert.equal(calls,0)
})
test('a GGK caller cancellation retains its identity over a later reader failure',async()=>{
 const controller=new AbortController(),reason=Error('caller stopped')
 await assert.rejects(run({signal:controller.signal,fetchText:async(url,options)=>{assert.equal(options.signal,controller.signal);controller.abort(reason);throw Error('later reader')}}),error=>error===reason)
})
test('known GGK refusal metadata cannot be erased by page identity parsing',async()=>{
 await assert.rejects(run({fetchText:async()=>({status:403,url:HOMEPAGE_URL,html:'unread'})}),error=>error.status===403&&error.abortRetries===true)
})
