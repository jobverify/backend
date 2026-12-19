import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {run,HOMEPAGE_URL,CAREERS_URL} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-documents-20261219.json.gz',import.meta.url)))),provider=getScraperCatalog().find(provider=>provider.source==='kaizeninstitute')
function pages(change=(_url,page)=>page){const calls=[],fetchPage=async url=>{calls.push(url);const packet=fixture.packets.find(packet=>packet.url===url);assert.ok(packet);return change(url,{status:packet.status,url:packet.finalUrl,headers:packet.headers,html:Buffer.from(packet.bodyBase64,'base64').toString()})};return{calls,fetchPage}}
for(const entry of ['direct','registered'])test(`${entry}: genuine current redesign is retained as unknown recruitment, not fake zero`,async()=>{
 const io=pages(),jobs=await(entry==='direct'?run({...io,requestIntervalMs:0}):createCatalogScraper(provider).run({...io,requestIntervalMs:0}));assert.equal(jobs.length,0);assert.deepEqual(io.calls,[HOMEPAGE_URL,CAREERS_URL,HOMEPAGE_URL,CAREERS_URL])
 const evidence=readInventoryEvidence(jobs);assert.equal(evidence.status,'coverage-gap');assert.equal(evidence.listingComplete,false);assert.equal(evidence.reportedTotal,null);assert.equal(evidence.indiaFacetCount,null);assert.equal(evidence.lifecycleCleanupAllowed,false)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false);assert.equal(jobs.nativeCollectionEvidence.browserQualified,false);assert.equal(jobs.nativeCollectionEvidence.documents.length,4);assert.equal(jobs.nativeCollectionEvidence.advertisedRecruitmentChannels[0].vacancyCount,null);assert.equal(jobs.nativeCollectionEvidence.advertisedRecruitmentChannels[0].country,null)
 const assessment=assessSoftFailureAcquisition(provider,jobs);assert.equal(assessment.runnerOutcome.success,false);assert.equal(assessment.runnerOutcome.partial,true);assert.deepEqual(assessment.cleanupOptions,{replaceExisting:false})
})
test('a changed current careers identity is held',async()=>{const io=pages((url,page)=>url===CAREERS_URL?{...page,html:page.html.replace('Career Opportunities at Kaizen Institute India','Unrelated publisher')}:page);await assert.rejects(run({...io,requestIntervalMs:0}),/careers|identity|document/i)})
