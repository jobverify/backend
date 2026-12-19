import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
export const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261219/discovery-originals.json.gz',import.meta.url))))
export const originals=fixture.originals
export function responseFor(p){return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.url})}
export function capturedTransport(mutate=packet=>packet){
 const calls=[]
 return {calls,fetchImpl:async(url,init)=>{
  calls.push({url,method:init.method,redirect:init.redirect,credentials:init.credentials})
  const found=originals.find(packet=>packet.url===url);assert(found,'Unexpected network URL '+url)
  return responseFor(mutate(structuredClone(found),calls.length))
 }}
}
