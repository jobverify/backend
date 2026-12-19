import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=()=>{throw Error('Telemetry context checks have no network')}
const {run}=await import('./script.js')
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url)))),fresh=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/initial-fresh-20261219.json.gz',import.meta.url))))
const saved=packet=>Object.defineProperty(new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers}),'url',{value:packet.finalUrl})
test('Kissflow retains actual publisher telemetry changes without qualifying browser or country',async()=>{
 let calls=0
 const jobs=await run({requestIntervalMs:0,fetchImpl:async url=>{const index=calls++,packet=index===0?fresh:fixture.originals[index%3];assert.equal(url,packet.url);return saved(packet)}})
 assert.equal(calls,6);assert.equal(jobs.length,0)
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.heldRecords.length,2);assert.equal(audit.fullNativeModelClosingEqual,false);assert.equal(audit.fullObservedRoleAndContextClosingEqual,true);assert.equal(audit.fullBrowserDocumentEquivalent,false)
 assert.equal(audit.opening.originals[0].body,Buffer.from(fresh.bodyBase64,'base64').toString())
 assert.equal(audit.closing.originals[0].body,Buffer.from(fixture.originals[0].bodyBase64,'base64').toString())
 assert.notDeepEqual(audit.opening.models[0].publisherTelemetry,audit.closing.models[0].publisherTelemetry)
 assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
 for(const record of audit.heldRecords){assert.equal(record.country,null);assert.equal(record.sourceDetailComplete,false)}
})
const originalBody=packet=>Buffer.from(packet.bodyBase64,'base64').toString()
const withBody=(packet,body)=>({...packet,bodyBase64:Buffer.from(body).toString('base64')})
for(const[name,index,mutate]of[
 ['stable publisher portal',0,body=>body.replace('portal_id: 20215080','portal_id: 20215081')],
 ['stable page identity',0,body=>body.replace('page_id: 91154892147','page_id: 91154892148')],
 ['stable native dynamic identity',1,body=>body.replace('dynamic_page_id: "hubdb-91154892147-5571105-212437029214"','dynamic_page_id: "hubdb-91154892147-5571105-212437029216"')],
 ['browser-side country metadata',0,body=>body.replace('data-country="in"','data-country="us"')],
 ['malformed render identifier',0,body=>body.replace(/render_id: "[^"]+"/,'render_id: "unreviewed-identifier"')],
 ['computed telemetry ticks',0,body=>body.replace(/ticks: \d+/,'ticks: Date.now()')],
 ['string telemetry ticks',0,body=>body.replace(/ticks: (\d+)/,'ticks: "$1"')],
 ['short telemetry ticks',0,body=>body.replace(/ticks: \d+/,'ticks: 123')],
 ['added executable statement',0,body=>body.replace('is_hubspot_user: false\n}','is_hubspot_user: false\n}; document.body.hidden=true;')],
 ['added property',0,body=>body.replace('is_hubspot_user: false\n}','is_hubspot_user: false, extra_field: true\n}')],
 ['object accessor',0,body=>body.replace(/render_id: "[^"]+"/,'get render_id(){return "6e09d2d5-d75b-481c-ad20-60494d5bff90"}')],
 ['changed script context',0,body=>body.replace('<script type="text/javascript">\nvar hsVars = {','<script type="text/javascript" hidden>\nvar hsVars = {')],
 ['closing stable native identity',5,body=>body.replace('dynamic_page_id: "hubdb-91154892147-5571105-212437029216"','dynamic_page_id: "hubdb-91154892147-5571105-212437029214"')],
])test('Kissflow rejects '+name+' outside the two finite telemetry data slots',async()=>{
 let calls=0,changed
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{const current=calls++,packet=fixture.originals[current%3];assert.equal(url,packet.url);if(current===index){changed=mutate(originalBody(packet));assert.notEqual(changed,originalBody(packet))}return saved(current===index?withBody(packet,changed):packet)}}),error=>{
  assert.equal(error.nativeCollectionEvidence[index<3?'opening':'closing'].originals.at(-1).body,changed);assert.equal(error.nativeCollectionEvidence.lifecycleCleanupAllowed,false);assert.equal(error.nativeCollectionEvidence.fullBrowserDocumentEquivalent,false);return true
 });assert.equal(calls,index+1)
})
for(const target of[0,1,2,3,4,5])test('Kissflow retains both unused telemetry literals at read '+target+' without modifying original evidence',async()=>{
 let calls=0,changed
 const jobs=await run({requestIntervalMs:0,fetchImpl:async url=>{const index=calls++,packet=fixture.originals[index%3];assert.equal(url,packet.url);if(index===target)changed=originalBody(packet).replace(/render_id: "[^"]+"/,'render_id: "123e4567-e89b-42d3-a456-426614174000"').replace(/ticks: \d+/,'ticks: 1797669999999');return saved(index===target?withBody(packet,changed):packet)}})
 assert.equal(calls,6);assert.equal(jobs.length,0);const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.heldRecords.length,2);assert.equal(audit.fullNativeModelClosingEqual,false);assert.equal(audit.fullObservedRoleAndContextClosingEqual,true);assert.equal(audit.fullBrowserDocumentEquivalent,false)
 const phase=target<3?'opening':'closing',document=target%3
 assert.equal(audit[phase].originals[document].body,changed);assert.equal(audit[phase].models[document].publisherTelemetry.render_id,'123e4567-e89b-42d3-a456-426614174000');assert.equal(audit[phase].models[document].publisherTelemetry.ticks,1797669999999)
 assert.equal(audit[phase].models[document].publisherTelemetry.retainedAsUnusedData,true)
})
