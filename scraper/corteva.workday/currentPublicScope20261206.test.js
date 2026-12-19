import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {nativeBoard} from './nativeDeclarations.js'
import {runNativeCorteva} from './nativeCurrent.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/deployment-20261206.json.gz',import.meta.url))))
const alternate='https://corteva.wd5.myworkdayjobs.com/Corteva?source=AIOptOut'
test('current Corteva native configuration retains its explicitly declared alternative public application board',()=>{
 const packet=fixture.responses.find(r=>r.url==='https://apply.corteva.com/careers')
 const board=nativeBoard(Buffer.from(packet.bodyBase64,'base64').toString('utf8'))
 assert.deepEqual(board.alternativePublicApplicationBoards,[alternate])
})
test('stable native inventory keeps its concrete declared public-board hold without application-execution or legal-entity prerequisites',async()=>{
 let audit
 const jobs=await runNativeCorteva({now:'2026-12-05T20:10:24.000Z',onAudit:value=>{audit=value},fetchResponse:async url=>{
  const p=fixture.responses.find(r=>r.url===url);assert.ok(p,'Only captured current public reads')
  return{status:p.status,finalURL:p.url,headers:p.headers,contentType:p.headers['content-type'],bytes:Buffer.from(p.bodyBase64,'base64')}
 }})
 assert.equal(jobs.length,1)
 assert.equal(audit.reportedGlobalSearchCount,27)
 assert.equal(audit.configuredNativeListingComplete,true)
 assert.deepEqual(audit.remainingPublicInventoryChannels,[alternate])
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 assert.equal(readInventoryEvidence(jobs).reason,'declared-alternative-public-application-board-not-reconciled')
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
 assert.equal(jobs[0].sourceDetailComplete,true)
 assert.equal(jobs[0].legalEmployer,null)
 assert.equal(jobs[0].applicationVisited,false)
})
