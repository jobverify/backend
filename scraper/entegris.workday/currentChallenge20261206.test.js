import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runNativeEntegris,API} from './native.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-20261206.json.gz',import.meta.url))))
test('current declared Workday429 challenge preserves status and prevents source retries or alternate requests',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,init={})=>{
  const p=fixture.responses[calls.length++];assert.ok(p,'No request after the explicit access challenge')
  assert.equal(url,p.url);assert.equal(init.method??'GET',p.method);assert.equal(init.body??null,p.requestBody??null)
  return Object.defineProperty(new Response(Buffer.from(p.rawBodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 })
 await assert.rejects(runNativeEntegris(),error=>{
  assert.equal(error.status,429);assert.equal(error.httpStatus,429);assert.equal(error.requestedUrl,API)
  assert.equal(error.abortRetries,true);assert.equal(error.accessChallenge,true);assert.equal(error.failureKind,'blocked_or_access_denied')
  return true
 })
 assert.equal(calls.length,3)
})
