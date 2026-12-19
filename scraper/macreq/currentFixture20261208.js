import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
export const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/publisher-20261208.json.gz',import.meta.url))))
export function currentTransport(change){
 const calls=[]
 return {calls,fetchImpl:async(url,init)=>{
  const ordinal=calls.push(url),row=structuredClone(fixture.responses[(ordinal-1)%fixture.responses.length])
  assert.equal(url,row.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  assert.equal(createHash('sha256').update(Buffer.from(row.bodyBase64,'base64')).digest('hex'),row.sha256)
  change?.(row,ordinal)
  return Object.defineProperty(new Response(Buffer.from(row.bodyBase64,'base64'),{status:row.status,headers:row.headers}),'url',{value:row.url})
 }}
}
