import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runCurrentJabilFeed} from './currentPublicFeed.js'
const records=JSON.parse(gunzipSync(readFileSync(new URL('./test-data-20261107/current-prefix-20261218.json.gz',import.meta.url))))
const LIST='https://careers.jabil.com/.rest/delivery/jobs?all=true&slim=true'
const replay=change=>{const calls=[],boundary=Object.assign(new Error('Declared current feed reached'),{abortRetries:true});return{calls,boundary,fetchImpl:async(url,init={})=>{
 calls.push(url);assert.equal(init.credentials,'omit')
 if(url===LIST)throw boundary
 const packet=records.find(p=>p.url===url);assert.ok(packet,'Only captured declared public URLs')
 let body=Buffer.from(packet.bodyBase64,'base64').toString();body=change?.(body,url)??body
 return Object.defineProperty(new Response(body,{status:packet.status,headers:packet.headers}),'url',{value:packet.finalUrl})
}}}
test('Jabil current reviewed unchanged careers module reaches its declared native feed',async()=>{
 const io=replay();await assert.rejects(runCurrentJabilFeed({fetchImpl:io.fetchImpl}),error=>{
  for(let observed=error;observed;observed=observed.cause)if(observed===io.boundary)return true
  return false
 })
 assert.equal(io.calls.length,5)
})
test('Jabil rejects changed executable bytes at the reviewed current client URL before inventory',async()=>{
 const io=replay((body,url)=>url.includes('/common~')?body+';window.publisher="different";':body)
 await assert.rejects(runCurrentJabilFeed({fetchImpl:io.fetchImpl}),/current jobs client changed/)
 assert.equal(io.calls.length,4)
})
