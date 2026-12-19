import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-migration-20261219.json.gz',import.meta.url))))
const replay=(edit=p=>p)=>{
 const calls=[]
 const promise=run({requestIntervalMs:0,now:()=>fixture.capturedAt,fetchImpl:async(url,init)=>{
  const original=fixture.packets[calls.length];assert.ok(original,'No unsupported acquisition after current destination hold')
  assert.equal(url,original.url);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const p=edit(structuredClone(original),calls.length),body=Buffer.from(p.bodyBase64,'base64');calls.push(String(url))
  return Object.defineProperty(new Response(body,{status:p.status,headers:p.headers}),'url',{value:p.responseURL})
 }})
 return{calls,promise}
}
test('current authentic two-hop migration reaches the declared corporate destination but holds its unreviewed document',async()=>{
 const io=replay()
 await assert.rejects(io.promise,error=>{
  assert.match(error.message,/whole current native publisher/)
  assert.equal(error.sourceScopeComplete,false);assert.equal(error.lifecycleCleanupAllowed,false)
  assert.equal(error.sourceAudit.originalResponses.length,3)
  assert.equal(error.sourceAudit.originalResponses[2].url,'https://www.lightmetrics.ai/')
  assert.equal(error.sourceAudit.originalResponses[2].status,200)
  return true
 })
 assert.deepEqual(io.calls,fixture.packets.map(p=>p.url))
})
test('migration originals retain response URL, MIME, location, bytes and body SHA',()=>{
 assert.equal(fixture.packets.length,3)
 for(const p of fixture.packets){const body=Buffer.from(p.bodyBase64,'base64');assert.equal(body.length,p.bytes);assert.equal(createHash('sha256').update(body).digest('hex'),p.sha256);assert.equal(p.responseURL,p.url)}
})
for(const [name,index,mutate]of[
 ['first foreign origin',0,p=>{p.headers.location='https://foreign.invalid/'}],
 ['second foreign origin',1,p=>{p.headers.location='https://foreign.invalid/'}],
 ['encoded destination path',0,p=>{p.headers.location='https://lightmetrics.ai/%2e%2e/'}],
 ['redirect query',0,p=>{p.headers.location+='?next=foreign'}],
 ['unexpected response final URL',1,p=>{p.responseURL='https://www.lightmetrics.ai/'}],
 ['altered intermediate body',1,p=>{p.bodyBase64=Buffer.from('unreviewed carrier').toString('base64')}],
 ['unexpected empty-carrier MIME',0,p=>{p.headers['content-type']='application/javascript'}],
])test('current migration holds '+name+' before destination acquisition',async()=>{
 const io=replay((p,i)=>{if(i===index)mutate(p);return p})
 await assert.rejects(io.promise,error=>error.sourceScopeComplete===false&&error.lifecycleCleanupAllowed===false)
 assert.equal(io.calls.length,index+1)
})
