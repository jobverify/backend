import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
globalThis.fetch=async()=>{throw Error('Fresh-original test network forbidden')}
const {run}=await import('./script.js'),raw=fs.readFileSync(new URL('./test-data-20261219/registered-current-originals.json.gz',import.meta.url)),fixture=JSON.parse(gunzipSync(raw)),manifest=JSON.parse(fs.readFileSync(new URL('./test-data-20261219/manifest.json',import.meta.url)))
test('all twenty independent fresh opening/closing responses retain current partial publication evidence',async()=>{
 assert.equal(createHash('sha256').update(raw).digest('hex'),manifest.sha256);assert.equal(manifest.openingClosingIndependent,true)
 let reads=0
 const jobs=await run({requestIntervalMs:0,now:()=>fixture.at,fetchImpl:async(url,init)=>{const p=fixture.packets[reads++];assert.equal(p.url,url);assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');const body=Buffer.from(p.bodyBase64,'base64');assert.equal(createHash('sha256').update(body).digest('hex'),p.sha256);return Object.defineProperty(new Response(body,{status:p.status,headers:p.headers}),'url',{value:p.finalURL})}})
 assert.equal(reads,20);assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.observations.length,3)
 assert.deepEqual(jobs.nativeCollectionEvidence.rawOpeningClosingBodiesEqual,manifest.comparisons.map(p=>({url:p.url,equal:p.rawBodiesEqual})))
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false);assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})
