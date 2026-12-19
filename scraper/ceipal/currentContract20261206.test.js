import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as scraper from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-contract-20261206.json.gz',import.meta.url))))
globalThis.fetch=()=>{throw Error('Unexpected live request in fixture replay')}
const opening='https://www.ceipal.com/current-opening',career='https://www.ceipal.com/careers',contact='https://www.ceipal.com/contact'
const replay=(change=()=>{})=>{const calls=[];return {calls,fetchText:async url=>{calls.push(url);const name={[opening]:'openings',[career]:'careers',[contact]:'contact'}[url];assert.ok(name,'Only current declared surfaces');return change(name,fixture[name],calls)||fixture[name]}}}
test('current Ceipal role without the removed Experience label retains the full native description',()=>{
 const rows=scraper.extractOpenings(fixture.openings)
 assert.equal(rows.length,1);assert.equal(rows[0].title,'Enterprise Business Development Representative')
 assert.match(rows[0].jobDescription,/Strong emphasis on prospecting/);assert.match(rows[0].jobDescription,/College degree required/)
 assert.equal(rows[0].sourceNativeCountry,null);assert.equal(rows[0].country,null)
})
test('complete Ceipal public inventory uses exact current office corroboration and qualifies zero India rows',async()=>{
 const options=replay(),jobs=await scraper.run({...options,requestIntervalMs:0})
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.reportedTotal,1)
 assert.equal(jobs.nativeCollectionEvidence.records[0].country,'United States')
 assert.equal(jobs.nativeCollectionEvidence.records[0].sourceNativeCountry,null)
 assert.equal(jobs.nativeCollectionEvidence.records[0].countryEvidence.kind,'current-employer-office-city-region-match')
 assert.equal(options.calls.length,6)
 verifyCurrentRegisteredCompletion(jobs,'ceipal',new Date().toISOString(),1)
})
test('Ceipal refuses conflicting visible and structured office countries',async()=>{
 const options=replay((name,html)=>name==='contact'?html.replaceAll('Rochester, NY 14606 USA','Rochester, NY 14606 India'):html)
 await assert.rejects(scraper.run({...options,requestIntervalMs:0}),/office|country/i)
})
test('Ceipal rejects a changed closing role and an additional active recruitment frame',async()=>{
 const closing=replay((name,html,calls)=>name==='openings'&&calls.filter(x=>x===opening).length===2?html.replaceAll('Enterprise Business Development Representative','Additional Role'):html)
 await assert.rejects(scraper.run({...closing,requestIntervalMs:0}),/closing.*changed/i)
 const framed=replay((name,html)=>name==='openings'?html+'<iframe src="https://example.com/jobs"></iframe>':html)
 await assert.rejects(scraper.run({...framed,requestIntervalMs:0}),/frame/i)
})
test('Ceipal refuses an additional same-origin openings handoff on either complete public surface',async()=>{
 for(const surface of ['careers','openings']){
  const options=replay((name,html)=>name===surface?html+'<a href="/jobs/other">Other openings</a>':html)
  await assert.rejects(scraper.run({...options,requestIntervalMs:0}),/additional.*recruitment.*handoff/i)
  assert.ok(options.calls.length<=2,'The extra declared inventory stops completion before closing reads')
 }
})
test('Ceipal stops on the first rate limited current page',async()=>{
 let count=0
 await assert.rejects(scraper.run({requestIntervalMs:0,fetchImpl:async()=>{count++;return new Response('rate limited',{status:429,headers:{'content-type':'text/html'}})}}),error=>error.status===429)
 assert.equal(count,1)
})
