import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'

export const currentCompleteFixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-full-inventory-20261206.json.gz',import.meta.url))))
export async function replayCurrentComplete(entry){
 let index=0
 const jobs=await entry({requestIntervalMs:0,now:()=>currentCompleteFixture.observationInterval.completedAt,fetchImpl:async(url,init)=>{
  const packet=currentCompleteFixture.responses[index++]
  assert.ok(packet,'Current original replay response required')
  assert.equal(url,packet.requestedUrl);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const response=new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers})
  Object.defineProperty(response,'url',{value:packet.url});Object.defineProperty(response,'redirected',{value:packet.redirected})
  return response
 }})
 assert.equal(index,currentCompleteFixture.responses.length)
 return jobs
}
