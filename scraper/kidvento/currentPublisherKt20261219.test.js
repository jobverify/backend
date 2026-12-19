import test from'node:test'
import assert from'node:assert/strict'
import fs from'node:fs'
import{gunzipSync}from'node:zlib'
import baselines from'./native.scope.json'with{type:'json'}
import{verifyGoogleSitesPublisher}from'./publisherChain.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261219/current-publisher-kt.json.gz',import.meta.url))))
const text=p=>Buffer.from(p.bodyBase64,'base64').toString(),find=url=>fixture.packets.find(p=>p.url===url)
test('Kidvento current KT publisher cohort preserves the complete registered controller-to-own-embed flow',async()=>{
 const reads=[],proof=await verifyGoogleSitesPublisher(async url=>{reads.push(url);assert.ok(find(url));return text(find(url))},baselines.$publisher)
 assert.equal(reads.length,4);assert.equal(proof.nativeShell,'https://kidvento.keka.com/careers');assert.equal(proof.websiteJavaScriptExecuted,false)
 assert.equal(proof.controllerSha256,'2736551a615581f9e54a4e61526fb2cabb124c15e41aef4b41363e374248723d')
})
test('Kidvento KT cohort cannot accept modified whole controller bytes',async()=>{
 await assert.rejects(verifyGoogleSitesPublisher(async url=>text(find(url))+(url.endsWith('/m=N0NZx')?';unreviewed()':''),baselines.$publisher),/controller bytes changed/)
})
