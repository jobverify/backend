import test from 'node:test'
import assert from 'node:assert/strict'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {fixture,capturedTransport} from './currentTestSupport20261219.js'

globalThis.fetch=async()=>{throw Error('Network forbidden in captured Kreeti tests')}
const {run}=await import('./script.js')
test('current genuine publisher is observed without granting empty inventory or browser authority',async()=>{
 assert.equal(fixture.closingObserved,false)
 const transport=capturedTransport(),jobs=await run({...transport,requestIntervalMs:0,now:()=> '2026-12-19T00:00:00Z'})
 assert.equal(transport.calls.length,20)
 assert.equal(jobs.length,0)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.nativeProgrammeScopeComplete,false)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.equal(audit.lifecycleCleanupAllowed,false);assert.equal(audit.browserExecutionQualified,false)
 assert.equal(audit.protectedCarriersUninterpreted,true);assert.equal(audit.originals.length,20)
 assert.equal(audit.observations.length,3)
 assert.equal(transport.calls[0].redirect,'error')
 assert(transport.calls.slice(1).every(call=>call.redirect==='manual'&&call.method==='GET'&&call.credentials==='omit'))
})
