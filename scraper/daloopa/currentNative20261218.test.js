import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runCurrentDaloopaData} from './nativeData20261115.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-native-20261218.json.gz',import.meta.url))))
const replay=change=>{const pages=structuredClone(fixture),calls=[];return{calls,fetchImpl:async(url,init)=>{const i=pages.findIndex(p=>p.requestedUrl===url&&p.method===(init.method??'GET')&&p.requestBody===(init.body??null));assert.ok(i>=0,'Uncaptured native request '+url);const p=pages.splice(i,1)[0];calls.push(p);change?.(p,calls);const response=new Response(p.body,{status:p.status,headers:p.headers});Object.defineProperty(response,'url',{value:p.url});return response}}}
test('genuine current16-row source retains only45supportedIndiaRemote with closing and all wider scope holds',async()=>{
 const io=replay(),jobs=await runCurrentDaloopaData(io),audit=jobs.nativeCollectionEvidence
 assert.deepEqual(jobs.map(j=>j.jobId),['45']);assert.equal(io.calls.length,10);assert.equal(audit.nativeObservedRecordCount,16);assert.equal(audit.heldRows.length,15);assert.equal(jobs[0].nativeRawDataSHA256,jobs[0].nativeClosingRawDataSHA256);assert.equal(jobs[0].nativeRoleClosingReconciled,true);assert.equal(jobs[0].sourceRenderedCriteriaComplete,false);assert.equal(jobs[0].sourceApplicationQualificationComplete,false);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(jobs[0].lifecycleCleanupAllowed,false)
})
test('registered source retains runtime counts rather than old11-row catalog examples',async()=>{
 const provider=getScraperCatalog().find(row=>row.source==='daloopa'),io=replay(),jobs=await createCatalogScraper(provider).run(io)
 assert.equal(provider.nativeObservedRecordCount,null);assert.equal(provider.nativeQualifiedIndiaCandidateCount,null);assert.equal(provider.lifecycleCleanupAllowed,false);assert.equal(io.calls.length,10);assert.deepEqual(jobs.map(j=>j.jobId),['45']);assert.equal(jobs.nativeCollectionEvidence.nativeObservedRecordCount,16);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
})
test('current native role closing data mutation is held despite supported exact version pair',async()=>{
 let detailReads=0;const io=replay(p=>{if(p.requestedUrl.includes('/requisition/object')&&++detailReads===2)p.body=p.body.replace(/("activeApplicationCount":)(\d+)/,(_,prefix,n)=>prefix+(Number(n)+1))})
 await assert.rejects(runCurrentDaloopaData(io),e=>e.code==='DALOOPA_NATIVE_DATA_GAP'&&e.lifecycleCleanupAllowed===false)
})
