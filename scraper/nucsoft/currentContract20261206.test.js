import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as scraper from './script.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-contract-20261206.json.gz',import.meta.url))))
globalThis.fetch=()=>{throw Error('Unexpected live request in fixture replay')}
const career='https://nucsoft.com/career-base',opening='https://nucsoft.com/openings'
const replay=(change=()=>{})=>{const calls=[];return {calls,fetchText:async url=>{calls.push(url);const name={[career]:'careers',[opening]:'openings'}[url];assert.ok(name,'Only current declared pages');return change(name,fixture[name],calls)||fixture[name]}}}
test('Nucsoft current classed card bodies yield all six identities without an invented India country',()=>{
 const rows=scraper.extractVisibleJobCards(fixture.careers)
 assert.equal(rows.length,6);assert.ok(rows.every(row=>row.country===null&&row.location===null))
 assert.ok(rows.some(row=>row.title==='PL/SQL & ETL Developer'))
})
test('Nucsoft follows the current six-record pagination model and retains full native text plus real scope holds',async()=>{
 const options=replay()
 await assert.rejects(scraper.run({...options,requestIntervalMs:0}),error=>{
  assert.equal(error.code,'CURRENT_NATIVE_SCOPE_UNRESOLVED')
  const audit=error.nativeCollectionEvidence;assert.equal(audit.records.length,6);assert.equal(audit.nativeListingReadComplete,true)
  assert.equal(audit.publicInventoryComplete,false);assert.equal(audit.unknownCountryCount,6)
  assert.equal(audit.incompleteDescriptionCount,1)
  assert.ok(audit.records.every(r=>r.applyUrl.startsWith('https://nucsoft.com/application-form?job=')))
  assert.match(audit.records.find(r=>r.title==='PL/SQL & ETL Developer').jobDescription,/Actuarial, Finance, Infrastructure/)
  assert.ok(audit.records.every(r=>r.country===null));return true
 })
 assert.equal(options.calls.length,4)
})
test('Nucsoft rejects hidden missing records and changed pagination code',async()=>{
 const hidden=replay((name,html)=>name==='openings'?html.replace('<div class="opening-cards">','<div class="opening-cards" hidden>'):html)
 await assert.rejects(scraper.run({...hidden,requestIntervalMs:0}),/identity|count|reconcile/i)
 const changed=replay((name,html)=>name==='openings'?html.replace('const jobsPerPage = 5','const jobsPerPage = 1'):html)
 await assert.rejects(scraper.run({...changed,requestIntervalMs:0}),/client|program/i)
})
test('Nucsoft parses only a literal declared application navigation without executing onclick code',async()=>{
 const changed=replay((name,html)=>name==='openings'?html.replace("window.location.href = 'https://nucsoft.com/application-form?job=Sr.%20Software%20Engineer%20%28Lead%29'","globalThis.unexpectedProgramExecution = true"):html)
 await assert.rejects(scraper.run({...changed,requestIntervalMs:0}),/application|navigation/i)
 assert.equal(globalThis.unexpectedProgramExecution,undefined)
})
test('Nucsoft rate limit stops before any secondary current route',async()=>{
 let count=0
 await assert.rejects(scraper.run({requestIntervalMs:0,fetchImpl:async()=>{count++;return new Response('denied',{status:429,headers:{'content-type':'text/html'}})}}),error=>error.status===429)
 assert.equal(count,1)
})
