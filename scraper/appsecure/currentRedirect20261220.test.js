import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=async()=>{throw Error('Offline redirect controls forbid network')}
const {run}=await import('./script.js')
const p=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/registered-redirect-media-20261220.json.gz',import.meta.url))))
for(const stripMIME of[false,true])test(`admitted unread308 needs no HTML entity MIME; exact actual metadata ${!stripMIME}`,async t=>{
 const stop=Object.freeze({reachedLiteralCanonical:true});let calls=0
 t.mock.method(globalThis,'fetch',async url=>{
  calls++;if(calls===2){assert.equal(String(url),new URL(p.headers.location,p.request.url).href);throw stop}
  assert.equal(String(url),p.request.url);const headers=new Headers(p.headers);if(stripMIME)headers.delete('content-type')
  return{status:p.status,url:p.finalURL,headers,body:null}
 })
 const result=await run().then(jobs=>({jobs}),error=>({error}));assert.equal(result.error,stop);assert.equal(calls,2)
})
