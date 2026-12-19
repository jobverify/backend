import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createIqviaScraper} from './script.js'

const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/terminal-denial-20261219.json.gz',import.meta.url))))
for(const [status,slowDisposal]of [[403,false],[401,false],[429,false],[403,true]])test('IQVIA stops its whole denied origin after original current responses HTTP '+status+(slowDisposal?' before slow body disposal':''),async t=>{
 const reads=[]
 t.mock.method(globalThis,'fetch',async(input,init)=>{
  const url=String(input),p=capture.packets.find(p=>p.url===url)
  reads.push(url);assert.ok(p,'No uncaptured endpoint '+url);assert.equal(init.method||'GET','GET')
  if(!slowDisposal&&p.status===200&&/\/en\/jobs\//.test(url))await new Promise(resolve=>setTimeout(resolve,15))
  const response=Object.defineProperties(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status===403?status:p.status,headers:p.headers}),{url:{value:p.responseURL},redirected:{value:p.redirected}})
  if(slowDisposal&&p.status===403)Object.defineProperty(response,'body',{value:{cancel:()=>new Promise(resolve=>setTimeout(resolve,30))}})
  return response
 })
 await assert.rejects(createIqviaScraper().run(),error=>{
  assert.equal(reads.length,8,'No request may start after the denial headers while body disposal is pending')
  assert.equal(error.status,status,error.stack);assert.equal(error.abortRetries,true)
  assert.equal(error.recruitmentObservations.source,'iqvia')
  assert.equal(error.recruitmentObservations.closingReconciled,false)
  assert.equal(error.recruitmentObservations.lifecycleCleanupAllowed,false)
  assert.equal(error.recruitmentObservations.observedOpeningDetails.length,1)
  assert.equal(error.recruitmentObservations.observedOpeningDetails[0].nativeInstanceId,'R1580194-0')
  assert.ok(error.recruitmentObservations.observedOpeningDetails[0].nativeFullDescription.length>300)
  return true
 })
 assert.deepEqual(reads,capture.packets.map(p=>p.url),'Only the original already-started cohort may drain; no closing or client read follows denial')
})
