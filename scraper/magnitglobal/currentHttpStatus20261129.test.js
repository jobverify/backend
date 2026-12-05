import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createMagnitNativeInventory} from './nativeInventory.js'

const {packets}=JSON.parse(gunzipSync(readFileSync(new URL('./test-inputs/current-legacy-board-outage-20261129.json.gz',import.meta.url))))
const [corporate,legacy,board,redirect,regional,unavailable]=packets
const original=packet=>{
 const bytes=Buffer.from(packet.bodyBase64,'base64')
 assert.equal(bytes.length,packet.bodyBytes)
 assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.bodySHA256)
 return{status:packet.status,url:packet.finalUrl,body:bytes.toString('utf8'),contentType:packet.selectedNoncredentialHeaders['content-type'],headers:new Headers(packet.selectedNoncredentialHeaders),setCookies:[]}
}

test('current declared Magnit legacy redirect chain ends at original HTTP502 without creating inventory authority',async()=>{
 assert.equal(redirect.status,301)
 assert.equal(regional.status,302)
 assert.equal(new URL(redirect.selectedNoncredentialHeaders.location,redirect.url).href,regional.url)
 assert.equal(new URL(regional.selectedNoncredentialHeaders.location,regional.url).href,unavailable.url)
 assert.equal(unavailable.status,502)
 const calls=[]
 await assert.rejects(createMagnitNativeInventory().run({fetchPage:async url=>{
  calls.push(url)
  const packet=[corporate,legacy,board].find(row=>row.url===url)
  if(packet)return original(packet)
  assert.equal(url,redirect.url)
  // The production default fetch follows the two retained HTTP redirects.
  // Its final response has the exact final URL/status/body captured above.
  return original(unavailable)
 }}),error=>error.status===502&&error.httpStatus===502&&error.requestedUrl===redirect.url&&error.responseUrl===unavailable.finalUrl)
 assert.deepEqual(calls,[corporate.url,legacy.url,board.url,redirect.url])
})

for(const status of [302,403,429])test(`actual HTTP${status} survives changed final URL and stops acquisition`,async()=>{
 let calls=0
 await assert.rejects(createMagnitNativeInventory().run({fetchPage:async()=>{
  calls++
  return{...original(corporate),status,url:'https://unrelated.example/denial',headers:new Headers({'retry-after':'7'})}
 }}),error=>error.status===status&&error.httpStatus===status&&(status===429?error.abortRetries!==true&&error.retryDelayMs===7000:error.abortRetries===true)&&error.requestedUrl===corporate.url&&error.responseUrl==='https://unrelated.example/denial')
 assert.equal(calls,1)
})

test('HTTP200 at a different final URL still has no Magnit employer authority',async()=>{
 let calls=0
 await assert.rejects(createMagnitNativeInventory().run({fetchPage:async()=>{
  calls++;return{...original(corporate),url:'https://unrelated.example/careers'}
 }}),error=>error.name==='MagnitIdentityError'&&/redirected outside/.test(error.message)&&error.status==null)
 assert.equal(calls,1)
})

test('missing original HTTP status cannot qualify even the complete current corporate body',async()=>{
 let calls=0
 await assert.rejects(createMagnitNativeInventory().run({fetchPage:async()=>{
  calls++;return{...original(corporate),status:undefined}
 }}))
 assert.equal(calls,1)
})

test('pre-aborted caller retains its exact reason without any public request',async()=>{
 const caller=new AbortController(),reason=Object.freeze({caller:'Magnit cancellation'})
 caller.abort(reason)
 await assert.rejects(createMagnitNativeInventory().run({signal:caller.signal,fetchPage:async()=>assert.fail('No request after caller cancellation')}),error=>error===reason)
})
