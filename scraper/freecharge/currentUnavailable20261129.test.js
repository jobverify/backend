import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run,HOMEPAGE_URL,hasVerifiedHomepageSignal,extractCareersHandoffUrl} from './script.js'
const {packet}=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-entry-20261129.json.gz',import.meta.url))))
const bytes=Buffer.from(packet.bodyBase64,'base64'),html=bytes.toString('utf8'),sha=b=>createHash('sha256').update(b).digest('hex')
test('the genuine97-byte current homepage contains no declared recruiting or script surface',()=>{
 assert.equal(packet.status,200);assert.equal(packet.bodyBytes,97);assert.equal(packet.bodyComplete,true);assert.equal(packet.bodyOriginalRetained,true);assert.equal(sha(bytes),packet.bodySHA256);assert.match(html,/<TITLE>Free Charge<\/TITLE>/);assert.doesNotMatch(html,/<(?:a|script|iframe)\b/i);assert.equal(hasVerifiedHomepageSignal(html),false);assert.equal(extractCareersHandoffUrl(html),null)
})
test('actual default transport stops at the blank current publisher without an ATS or application request',async()=>{
 const previous=globalThis.fetch,calls=[];globalThis.fetch=async url=>{calls.push(url);assert.deepEqual(calls,[HOMEPAGE_URL]);const r=new Response(bytes,{status:packet.status});Object.defineProperty(r,'url',{value:packet.finalUrl});return r}
 try{await assert.rejects(run(),/FreeCharge verified homepage no longer matches the known first-party surface/)}finally{globalThis.fetch=previous}
 assert.deepEqual(calls,[HOMEPAGE_URL])
})
