import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-contract-20261206.json.gz',import.meta.url))))
const career='https://www.arianespace.com/careers/',board='https://talent.arianespace.com/jobs'
globalThis.fetch=()=>{throw Error('Unexpected live request in fixture replay')}
const replay=(change=()=>{})=>{const calls=[];return {calls,fetchImpl:async url=>{
 calls.push(url);const name={[career]:'careers',[board]:'board'}[url];assert.ok(name,'Only the declared public inventory is read')
 const response=new Response(change(name,fixture[name],calls)||fixture[name],{status:200,headers:{'content-type':'text/html'}})
 Object.defineProperty(response,'url',{value:url});return response
}}}
test('Arianespace completes its current unfiltered Teamtailor authored empty public inventory',async()=>{
 const options=replay(),jobs=await run({...options,requestIntervalMs:0})
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty')
 assert.equal(readInventoryEvidence(jobs)?.reportedTotal,0)
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,true)
 assert.deepEqual(options.calls,[career,board,career,board])
 verifyCurrentRegisteredCompletion(jobs,'arianespace',new Date().toISOString(),0)
})
test('Arianespace rejects an inactive empty message or a newly declared native vacancy',async()=>{
 for(const mutate of [html=>html.replace('Aucune offre pour le moment',''),html=>html.replace('Aucune offre pour le moment','<span hidden>Aucune offre pour le moment</span>'),html=>html+'<a href="/jobs/123-new-role">New role</a>']){
  await assert.rejects(run({...replay((name,html)=>name==='board'?mutate(html):html),requestIntervalMs:0}),/empty|vacanc|inventory/i)
 }
})
test('Arianespace rejects a filtered search or a deferred jobs frame',async()=>{
 for(const mutate of [html=>html.replace('name="query"','name="query" value="India"'),html=>html.replace('<turbo-frame id="jobs_list">','<turbo-frame id="jobs_list" src="/jobs?page=2">')]){
  await assert.rejects(run({...replay((name,html)=>name==='board'?mutate(html):html),requestIntervalMs:0}),/filter|deferred|frame/i)
 }
})
test('Arianespace holds a newly declared public openings handoff or active frame',async()=>{
 for(const [surface,extra] of [['careers','<a href="https://example.com/jobs">Other openings</a>'],['board','<iframe src="https://example.com/jobs"></iframe>']]){
  await assert.rejects(run({...replay((name,html)=>name===surface?html+extra:html),requestIntervalMs:0}),/handoff|frame/i)
 }
})
test('Arianespace rejects active button recruitment navigation and srcdoc frames on either public surface',async()=>{
 for(const surface of ['careers','board'])for(const extra of ['<button onclick="window.open(\'https://example.com/jobs\')">View jobs</button>','<iframe srcdoc="&lt;a href=https://example.com/jobs&gt;View jobs&lt;/a&gt;"></iframe>']){
  await assert.rejects(run({...replay((name,html)=>name===surface?html+extra:html),requestIntervalMs:0}),/navigation|handoff|frame/i)
 }
})
test('Arianespace requires the closing native empty contract',async()=>{
 const options=replay((name,html,calls)=>name==='board'&&calls.filter(v=>v===board).length===2?html.replace('Aucune offre pour le moment','One opening'):html)
 await assert.rejects(run({...options,requestIntervalMs:0}),/empty|changed/i)
})
test('Arianespace stops after a denied current public read',async()=>{
 let calls=0
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async()=>{calls++;return new Response('denied',{status:429,headers:{'content-type':'text/html'}})}}),error=>error.status===429)
 assert.equal(calls,1)
})
