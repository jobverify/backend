import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
const original=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-public-20261219.json.gz',import.meta.url)))),changed=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-career-drift-20261219.json.gz',import.meta.url)))),body=p=>Buffer.from(p.bodyBase64,'base64').toString()
const transport=(change=()=>{},mixed=false)=>{const calls=[];return{calls,fetchImpl:async(url,init)=>{calls.push(url);const n=calls.length,p=structuredClone(original.packets[(n-1)%12].packet);assert.equal(p.url,url);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');if(n%12===4&&(!mixed||n>12))p.bodyBase64=changed.packet.bodyBase64;change(p,n);return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})}}}
test('genuine complete career metadata change qualifies as partial observation with all raw body bytes retained',async()=>{const io=transport(),jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0});assert.equal(io.calls.length,24);assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.originalModels.opening.documents[3].text,body(changed.packet));assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false);assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)})
test('genuine prior/current career contexts may differ while closing native client/config/response remains strict',async()=>{const io=transport(undefined,true),jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),audit=jobs.nativeCollectionEvidence;assert.equal(io.calls.length,24);assert.equal(audit.originalModels.opening.documents[3].text,body(original.packets[3].packet));assert.equal(audit.originalModels.closing.documents[3].text,body(changed.packet));assert.notEqual(audit.originalModels.opening.documents[3].sha256,audit.originalModels.closing.documents[3].sha256);assert.equal(audit.fullNativeClosingEqual,false);assert.equal(audit.reviewedPublisherContextClosingEqual,true);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)})
for(const[name,change]of[
 ['tenant',s=>s.replace('CompanyID=INTELLECT','CompanyID=OTHER')],
 ['hidden form identity shape',s=>s.replace('hsform_64579','hsform_abcde')],
 ['unreviewed policy URL',s=>s.replaceAll('https://intellectdesign.com/resources/blog/the-great-europe-banking-transformation-is-composable-architecture-the-big-game-changer/','https://example.org/policy/')],
 ['contradictory policy links',s=>s.replace('https://intellectdesign.com/resources/blog/the-great-europe-banking-transformation-is-composable-architecture-the-big-game-changer/','https://intellectdesign.com/media/intellect-global-transaction-banking-and-credit-agricole-cib-forge-a-strategic-partnership-for-cash-pooling-digital-transformation/')],
 ['unreviewed telemetry value',s=>s.replace("'wp_alloptions_bytes':'601086'","'wp_alloptions_bytes':'999999'")],
 ['consumer binding',s=>s.replace('let targetId = "#" + el.id','let targetId = "#" + el.otherId')],
 ['body activation',s=>s.replace('<body ','<body onload="location.href=\'https://example.org\'" ')],
 ['extra content',s=>s+' '],
])test('reviewed metadata contexts reject changed '+name,async()=>{let mutated=false;const io=transport((p,n)=>{if(n===4){const before=body(p),after=change(before);assert.notEqual(after,before);p.bodyBase64=Buffer.from(after).toString('base64');mutated=true}});await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/profile/);assert.equal(mutated,true);assert.equal(io.calls.length,4)})
