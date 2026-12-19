import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
import {readParadoxPreload,createParadoxPublicScraper} from '../../scraper-support/shared/paradoxPublicInventory.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/native-count-drift-20261219.json.gz',import.meta.url))))
const NOW=new Date(fixture.sourceClockTape[0].epoch),INDEX='https://careers.gevernova.com/jobs',TARGET=INDEX+'/page/4'
const body=p=>Buffer.from(p.bodyBase64,'base64').toString('utf8')
const rewrite=(html,change)=>{const state=readParadoxPreload(html);change(state.jobSearch);return html.replace(/window\.__PRELOAD_STATE__\s*=\s*[\s\S]*?;\s*window\.__BUILD__/,`window.__PRELOAD_STATE__ = ${JSON.stringify(state)}; window.__BUILD__`)}
const replay=(change=html=>html)=>{const counts=new Map(),calls=[];return{calls,fetchText:async(url,{signal})=>{signal.throwIfAborted();const count=(counts.get(url)??0)+1;counts.set(url,count);calls.push(url);const packets=fixture.packets.filter(p=>p.requestUrl===url),packet=packets[count-1];assert.ok(packet,'Only original request occurrence '+url+' #'+count);return change(body(packet),{url,count,packet})}}}
const bounds={now:NOW,maxPages:10,maxJobs:250}

test('genuine interrupted28 plus6 declared closing reads retain every original body and coherent raw drift',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.packets.length,34)
 for(const p of fixture.packets){const b=Buffer.from(p.bodyBase64,'base64');assert.equal(b.length,p.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),p.sha256);assert.equal(p.status,200)}
 const pair=fixture.packets.filter(p=>p.requestUrl===TARGET).map(p=>readParadoxPreload(body(p)).jobSearch)
 assert.equal(pair[0].totalJob,2131);assert.equal(pair[1].totalJob,2130);assert.deepEqual(pair[0].jobs,pair[1].jobs);assert.notDeepEqual(pair[0].facets,pair[1].facets)
})

test('registered source preserves seven fully rechecked India roles despite genuine unselected count drift',async()=>{
 const io=replay(),jobs=await run({...bounds,fetchText:io.fetchText});assert.equal(io.calls.length,34);assert.equal(jobs.length,7)
 assert.ok(jobs.every(j=>j.country==='India'&&j.sourceDetailComplete===true&&j.jobDescription.length>1000&&j.sourceDescription===j.nativeJobPosting.description))
 assert.ok(jobs.every(j=>!j.sourceScopeComplete&&!j.sourceListingComplete&&!j.lifecycleCleanupAllowed&&j.sourceNativeClosingContext.fullRoleRechecked&&j.sourceNativeClosingContext.selectedListingPagesRechecked))
 const audit=jobs.nativeCollectionEvidence;assert.equal(audit.selectedNativeRecords.length,100);assert.equal(audit.selectedListingPages.length,10);assert.equal(audit.countDriftEvents.length,7)
 assert.deepEqual(audit.selectedListingPages.map(p=>p.opening.totalJob),Array(10).fill(2131));assert.deepEqual(audit.selectedListingPages.map(p=>p.closing.totalJob),[2131,2131,2131,2130,2129,2129,2129,2129,2129,2129])
 for(const p of audit.selectedListingPages)assert.deepEqual(p.opening.jobs,p.closing.jobs)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.sourceScopeComplete,false)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('default direct shared source behavior remains strict for the same genuine observations',async()=>{
 const io=replay();await assert.rejects(createParadoxPublicScraper('gevernova').run({...bounds,fetchText:io.fetchText}),/closing native listing changed/);assert.equal(io.calls.length,28)
})

const facet=(s,field)=>s.facets.find(f=>f.field===field)
for(const[name,change]of[
 ['total only without corroborating counters',s=>{s.facets=readParadoxPreload(body(fixture.packets.find(p=>p.requestUrl===TARGET))).jobSearch.facets}],
 ['counter only without changed total',s=>{s.totalJob=2131}],
 ['counter in opposing direction',s=>{facet(s,'country').facet_field_keyvalue[0].doc_count+=10}],
 ['negative counter',s=>{facet(s,'country').facet_field_keyvalue[0].doc_count=-1}],
 ['string counter',s=>{facet(s,'country').facet_field_keyvalue[0].doc_count='1'}],
 ['unknown facet schema',s=>{facet(s,'country').facet_field_keyvalue[0].unreviewed=true}],
 ['changed bucket identity',s=>{facet(s,'country').facet_field_keyvalue[0].original_value+=' changed'}],
 ['removed bucket',s=>{facet(s,'country').facet_field_keyvalue.pop()}],
 ['duplicate bucket',s=>{facet(s,'country').facet_field_keyvalue.push({...facet(s,'country').facet_field_keyvalue[0]})}],
 ['country bucket order',s=>{facet(s,'country').facet_field_keyvalue.reverse()}],
 ['extra search directive',s=>{s.isWholeCompanyComplete=true}],
 ['changed native job identity',s=>{s.jobs[0].uniqueID+='-changed'}],
 ['changed native title',s=>{s.jobs[0].title+=' changed'}],
 ['changed native country',s=>{s.jobs[0].locations[0].country='India';s.jobs[0].locations[0].countryAbbr='IN'}],
 ['changed native publication',s=>{s.jobs[0].isInternal='true'}],
 ['changed native job order',s=>{s.jobs.reverse()}],
 ['changed native query',s=>{s.params.sort='title'}],
])test('count drift cannot admit '+name,async()=>{
 const io=replay((html,{url,count})=>url===TARGET&&count===2?rewrite(html,change):html)
 await assert.rejects(run({...bounds,fetchText:io.fetchText}),/closing native listing changed|native search envelope changed/)
 assert.equal(io.calls.length,28)
})

test('native criteria changes remain fatal before any inventory comparison',async()=>{
 const io=replay((html,{url,count})=>url.includes('/job/')&&count===2?html.replaceAll('Job Description Summary','Job Description Summary revised'):html)
 await assert.rejects(run({...bounds,fetchText:io.fetchText}),/closing native role changed/)
})

test('real access status stays fatal with no later public read',async()=>{
 const denial=Object.assign(Error('HTTP403'),{status:403,abortRetries:true}),io=replay();let calls=0
 await assert.rejects(run({...bounds,fetchText:async(url,options)=>{calls++;if(calls===25)throw denial;return io.fetchText(url,options)}}),e=>e===denial)
 assert.equal(calls,25)
})

for(const options of [null,{partialInventoryComparison:1},{unknown:true}])test('invalid comparison factory options reject: '+JSON.stringify(options),()=>{
 assert.throws(()=>createParadoxPublicScraper('gevernova',options),/comparison|option/)
})
test('FedEx cannot opt in to a GE Vernova comparison hook',()=>assert.throws(()=>createParadoxPublicScraper('fedex',{partialInventoryComparison:()=>null}),/comparison|source/))
for(const output of [{kind:'native-total-and-facet-count-drift',complete:true},true,'accept'])test('comparison cannot declare completeness or use invalid result: '+JSON.stringify(output),async()=>{
 const io=replay();await assert.rejects(createParadoxPublicScraper('gevernova',{partialInventoryComparison:()=>output}).run({...bounds,fetchText:io.fetchText}),/comparison/)
})
test('async comparison rejection is observed and rejected rather than ignored',async()=>{
 const io=replay();await assert.rejects(createParadoxPublicScraper('gevernova',{partialInventoryComparison:()=>Promise.reject(Error('not synchronous'))}).run({...bounds,fetchText:io.fetchText}),/comparison/)
})
test('caller opaque cancellation during comparison preserves exact reason',async()=>{
 const controller=new AbortController(),reason=Object.freeze({kind:'caller stop'}),io=replay()
 await assert.rejects(createParadoxPublicScraper('gevernova',{partialInventoryComparison:()=>{controller.abort(reason);return{kind:'native-total-and-facet-count-drift'}}}).run({...bounds,signal:controller.signal,fetchText:io.fetchText}),e=>e===reason)
})

test('genuine count and facet models also preserve roles when drift first occurs during pagination',async()=>{
 const context=readParadoxPreload(body(fixture.packets.findLast(p=>p.requestUrl===TARGET))).jobSearch
 const io=replay((html,{url})=>new URL(url).pathname.match(/^\/jobs\/page\/([4-9]|10)$/)?rewrite(html,s=>{s.totalJob=context.totalJob;s.facets=structuredClone(context.facets)}):html)
 const jobs=await run({...bounds,fetchText:io.fetchText});assert.equal(jobs.length,7);assert.equal(io.calls.length,34)
 assert.ok(jobs.nativeCollectionEvidence.countDriftEvents.some(e=>e.phase==='pagination'))
 assert.equal(jobs[0].nativeInventoryContext.selectedPaginationComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('default source still rejects opening pagination count drift before another detail',async()=>{
 const context=readParadoxPreload(body(fixture.packets.findLast(p=>p.requestUrl===TARGET))).jobSearch
 const io=replay((html,{url,count})=>url===TARGET&&count===1?rewrite(html,s=>{s.totalJob=context.totalJob;s.facets=context.facets}):html)
 await assert.rejects(createParadoxPublicScraper('gevernova').run({...bounds,fetchText:io.fetchText}),/native total changed during pagination/)
 assert.equal(io.calls.at(-1),TARGET)
})

test('even an accepting hook cannot admit changed selected full rows',async()=>{
 let invoked=0
 const io=replay((html,{url,count})=>url===TARGET&&count===2?rewrite(html,s=>{s.jobs[0].title+=' changed'}):html)
 await assert.rejects(createParadoxPublicScraper('gevernova',{partialInventoryComparison:()=>{invoked++;return{kind:'native-total-and-facet-count-drift'}}}).run({...bounds,fetchText:io.fetchText}),/closing native listing changed/)
 assert.equal(invoked,0);assert.equal(io.calls.length,28)
})

test('caller cancellation outranks a callback that subsequently throws',async()=>{
 const controller=new AbortController(),reason=Object.freeze({stop:true}),io=replay()
 await assert.rejects(createParadoxPublicScraper('gevernova',{partialInventoryComparison:()=>{controller.abort(reason);throw Error('later callback failure')}}).run({...bounds,signal:controller.signal,fetchText:io.fetchText}),e=>e===reason)
})

test('caller cancellation owns an async rejected callback before preserving exact reason',async()=>{
 const controller=new AbortController(),reason=Object.freeze({stop:true}),io=replay()
 await assert.rejects(createParadoxPublicScraper('gevernova',{partialInventoryComparison:()=>{controller.abort(reason);return Promise.reject(Error('owned rejection'))}}).run({...bounds,signal:controller.signal,fetchText:io.fetchText}),e=>e===reason)
})
