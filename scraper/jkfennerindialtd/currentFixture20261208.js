import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
export const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-data-20261208.json.gz',import.meta.url))))
export function currentTransport(change){
 const calls=[],overrides=new Map(),occurrences=new Map()
 return {calls,fetchImpl:async(value,init={})=>{
  const url=String(value),method=init.method??'GET';calls.push({url,method,headers:Object.fromEntries(new Headers(init.headers))})
  assert.ok(calls.length<=34,'No extra/generic/unbounded acquisition')
  assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const original=fixture.packets.find(row=>(overrides.get(row.url)??row.url)===url&&row.method===method)
  assert.ok(original,'Only exact retained native reads and explicit synthetic lease rotations')
  if(method==='POST')assert.deepEqual(JSON.parse(init.body),JSON.parse(original.requestBody))
  const occurrence=(occurrences.get(original.url)??0)+1;occurrences.set(original.url,occurrence)
  const packet=structuredClone(original);packet.url=url;packet.finalURL=url
  change?.(packet,calls.length,{occurrence,replaceExpectedURL:(before,after)=>overrides.set(before,after)})
  return Object.defineProperty(new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers}),'url',{value:packet.finalURL})
 }}
}
