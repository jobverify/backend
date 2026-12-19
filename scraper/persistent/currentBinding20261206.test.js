import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {verifyPersistentBinding} from './script.js'
const capture=JSON.parse(gunzipSync(readFileSync(new URL('./nativeEvidence/current-binding-20261206.json.gz',import.meta.url))))
const originals=new Map(capture.responses.map(row=>[row.requestedURL,row]))
const read=url=>{const row=originals.get(url);assert.ok(row,'Captured current public request: '+url);const raw=Buffer.from(row.bodyBase64,'base64');assert.equal(createHash('sha256').update(raw).digest('hex'),row.sha256);return {text:raw.toString(),finalUrl:row.finalURL}}
async function replay(change=s=>s){return verifyPersistentBinding({fetchTextImpl:async url=>{const row=read(url);return {...row,text:change(row.text,url)}},fetchJsonImpl:async url=>JSON.parse(read(url).text)})}
test('Persistent current module filename preserves official account and endpoint binding',async()=>{
 const binding=await replay()
 assert.equal(binding.mainUrl,'https://careers.persistent.com/main-FKFDXIF7.js')
 assert.equal(binding.companyId,'16344');assert.equal(binding.companyName,'Persistent Systems')
 assert.equal(binding.clientSha256,'28c563a4b63aea1b85d95613a73169b61e653f05fd6f4ad35a8dd67dcb6d3146')
})
for(const[name,change,pattern]of[
 ['duplicate main declaration',s=>s.replace('<script src="main-FKFDXIF7.js" type="module"></script>','<script src="main-FKFDXIF7.js" type="module"></script><script src="main-AAAAAAAA.js" type="module"></script>'),/main client/],
 ['inert main declaration',s=>s.replace('<script src="main-FKFDXIF7.js" type="module"></script>','<template><script src="main-FKFDXIF7.js" type="module"></script></template>'),/main client/],
 ['foreign main origin',s=>s.replace('src="main-FKFDXIF7.js"','src="https://example.org/main-FKFDXIF7.js"'),/untrusted native client origin/],
 ['wrong account domain',s=>s.replace('DOMAIN:"careers.persistent.com"','DOMAIN:"careers.example.org"'),/untrusted endpoint/],
])test('Persistent current binding rejects '+name,async()=>assert.rejects(()=>replay(change),pattern))
