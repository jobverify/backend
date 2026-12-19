import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
export const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/publisher-20261208.json.gz',import.meta.url))))
const historical=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-20261117.json.gz',import.meta.url)))).originals
export function currentTransport(change,{historicalClosing=false}={}){
 const calls=[]
 return {calls,fetchImpl:async(url,init)=>{
  const ordinal=calls.push(url),offset=ordinal-1
  const original=historicalClosing&&offset>=fixture.responses.length?historical[offset-fixture.responses.length]:fixture.responses[offset%fixture.responses.length]
  assert.ok(original,'No additional unit transport acquisition')
  const row=structuredClone(original);row.url??=row.finalURL
  assert.equal(url,row.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  if(row.sha256)assert.equal(createHash('sha256').update(Buffer.from(row.bodyBase64,'base64')).digest('hex'),row.sha256)
  change?.(row,ordinal)
  return Object.defineProperty(new Response(Buffer.from(row.bodyBase64,'base64'),{status:row.status,headers:row.headers}),'url',{value:row.url})
 }}
}
