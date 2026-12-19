import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(await readFile(new URL('./fixtures/current-native-20261206.json.gz',import.meta.url))))
const PAGE='https://www.chippercash.com/careers',LIST='https://www.chippercash.com/career-current-openings',DETAIL='https://www.chippercash.com/career/risk-and-compliance-officer-associate-rwanda'
const packets=new Map(fixture.packets.map(p=>[p.url,p]))
function transport(change=body=>body,extra=[]){
 const calls=[],responses=new Map([...packets,...extra])
 const fetchImpl=async(url,options={})=>{
  assert.equal(options.method||'GET','GET');assert.ok(responses.has(url),'undeclared request '+url);calls.push(url)
  const value=change(responses.get(url).body,url,calls.filter(x=>x===url).length),body=typeof value==='string'?value:value.body,status=typeof value==='string'?200:value.status
  const response=new Response(body,{status,headers:typeof value==='object'&&value.location?{location:value.location}:{}});Object.defineProperty(response,'url',{value:url});return response
 }
 return {calls,fetchImpl}
}
async function invoke(io,options={}){const old=globalThis.fetch;globalThis.fetch=io.fetchImpl;try{return await run({fetchImpl:io.fetchImpl,sourceTimeoutMs:5000,...options})}finally{globalThis.fetch=old}}

test('the configured global Chipper Cash source proves India zero from the complete current foreign-role census',async()=>{
 const io=transport(),jobs=await invoke(io)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(jobs.nativeCollectionEvidence.nativeInventoryCount,1)
 assert.equal(jobs.nativeCollectionEvidence.indiaRecords,0)
 assert.equal(jobs.nativeCollectionEvidence.foreignRecords,1)
 assert.equal(jobs.nativeCollectionEvidence.foreignCountryEvidence[0].countryCode,'RW')
 assert.equal(jobs.nativeCollectionEvidence.foreignCountryEvidence[0].closingDate,'2026-02-24')
 assert.equal(jobs.nativeCollectionEvidence.foreignCountryEvidence[0].expired,true)
 assert.deepEqual(jobs.nativeCollectionEvidence.heldRecords,[])
 assert.deepEqual(io.calls.slice(0,2),[PAGE,LIST]);assert.equal(io.calls.at(-1),LIST);assert.ok(io.calls.includes(DETAIL))
})

const roleCard=packets.get(LIST).body.match(/<div role="listitem" class="w-dyn-item"><a href="https:\/\/www\.chippercash\.com\/career\/risk-and-compliance-officer-associate-rwanda"[\s\S]*?<\/a><\/div>/)[0]
const roleList=packets.get(LIST).body.match(/<div fs-cmsfilter-element="list" role="list" class="careers-wrapper w-dyn-items">[\s\S]*?<\/a><\/div><\/div>/)[0]
const empty='<div class="w-dyn-empty"><div>No items found.</div></div>'

test('all explicit empty department collections can prove global and India zero',async()=>{
 const io=transport((body,url)=>url===LIST?body.replace(roleList,empty):body),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty');assert.equal(jobs.nativeCollectionEvidence.nativeInventoryCount,0)
 assert.equal(io.calls.includes(DETAIL),false)
})

test('a second new foreign role is enumerated instead of requiring a frozen historical role list',async()=>{
 const next=DETAIL.replace('rwanda','ghana'),card=roleCard.replaceAll('rwanda','ghana').replaceAll('Rwanda','Ghana').replaceAll('RWANDA','GHANA'),detail=packets.get(DETAIL).body.replaceAll('rwanda','ghana').replaceAll('Rwanda','Ghana').replaceAll('RWANDA','GHANA')
 const io=transport((body,url)=>url===LIST?body.replace(roleCard,roleCard+card):body,[[next,{body:detail}]]),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty');assert.equal(jobs.nativeCollectionEvidence.foreignRecords,2);assert.ok(io.calls.includes(next))
})

test('a newly declared India role cannot silently retain the historical India-zero result',async()=>{
 const next=DETAIL.replace('rwanda','india'),card=roleCard.replaceAll('rwanda','india').replaceAll('Rwanda','India').replaceAll('RWANDA','INDIA'),detail=packets.get(DETAIL).body.replaceAll('rwanda','india').replaceAll('Rwanda','India').replaceAll('RWANDA','INDIA')
 const io=transport((body,url)=>url===LIST?body.replace(roleCard,roleCard+card):body,[[next,{body:detail}]]),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap');assert.equal(jobs.nativeCollectionEvidence.knownIndiaRecords,1)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,1)
 assert.ok(io.calls.includes(next))
})

for(const [label,change] of [
 ['hidden department',body=>body.replace('class="career-category-wrapper"','hidden class="career-category-wrapper"')],
 ['missing empty evidence',body=>body.replace('No items found.','Please check back')],
 ['selected country',body=>body.replace('<option value="Rwanda">','<option selected value="Rwanda">')],
 ['unreviewed pagination',body=>body.replace('</body>','<a class="w-pagination-next" href="?jobs_page=2">Next</a></body>')],
 ['duplicate role identity',body=>body.replace(roleCard,roleCard+roleCard)],
 ['uncounted department',body=>body.replace('<option value="Engineering">','<option value="New Team">New Team</option><option value="Engineering">')],
 ['unassigned native role link',body=>body.replace('</body>','<a href="/career/unassigned-role">New role</a></body>')],
 ['additional recruitment handoff',body=>body.replace('</body>','<a href="https://jobs.example/chipper">Other careers</a></body>')],
 ['embedded recruitment frame',body=>body.replace('</body>','<iframe src="https://jobs.example/chipper"></iframe></body>')],
 ['inline recruitment frame',body=>body.replace('</body>','<iframe srcdoc="&lt;h1&gt;Engineer&lt;/h1&gt;"></iframe></body>')],
 ['button recruitment navigation',body=>body.replace('</body>','<button onclick="window.open(\'https://jobs.example/chipper\')">Explore jobs</button></body>')],
 ['unknown native controller',body=>body.replace('</body>','<script src="https://www.chippercash.com/jobs.js"></script></body>')],
 ['new inline loader',body=>body.replace('</body>','<script>fetch("/jobs.json")</script></body>')],
 ['inert filter controller',body=>body.replace('src="https://cdn.jsdelivr.net/npm/@finsweet/attributes-cmsfilter','hidden src="https://cdn.jsdelivr.net/npm/@finsweet/attributes-cmsfilter')],
 ])test(label+' prevents a complete public inventory',async()=>{
 const io=transport((body,url)=>url===LIST?change(body):body)
 await assert.rejects(invoke(io),/current native inventory/i);assert.equal(io.calls.includes(DETAIL),false)
})

for(const [label,change] of [
 ['unqualified detail country',body=>body.replace('class="job_location">Rwanda','class="job_location">Remote')],
 ['conflicting mandatory residence',body=>body.replace('currently residing in Rwanda','currently residing in India')],
 ['unqualified remote eligibility',body=>body.replace('hybrid work arrangement','work from anywhere arrangement')],
 ['hidden native title',body=>body.replace('class="career_h1"','hidden class="career_h1"')],
 ['hidden native description',body=>body.replace('class="text-size-medium w-richtext"','hidden class="text-size-medium w-richtext"')],
 ['contradictory publisher identity',body=>body.replace('Chipper Cash was founded in 2018','Another Employer was founded in 2018')],
 ['impossible explicit deadline',body=>body.replace('24th February 2026','31st February 2026')],
 ])test(label+' stays held and cannot prove India zero',async()=>{
 const io=transport((body,url)=>{if(url!==DETAIL)return body;const changed=change(body);assert.notEqual(changed,body,'mutation must alter the captured detail');return changed}),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(jobs.nativeCollectionEvidence.indiaRecords,null);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,1)
})

test('an absent closing date is retained as unknown without invalidating explicit foreign residence',async()=>{
 const io=transport((body,url)=>url===DETAIL?body.replace(/by\s*(?:<[^>]+>)*24th February 2026(?:<[^>]+>)*/,''):body),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty');assert.equal(jobs.nativeCollectionEvidence.foreignCountryEvidence[0].closingDate,null)
})

for(const part of ['attributes-cmsfilter','attributes-cmscore','.css'])test('changed '+part+' semantics cannot certify a complete inventory',async()=>{
 const io=transport((body,url)=>url.includes(part)?body+'\n/* changed */':body)
 await assert.rejects(invoke(io),/reviewed client/i);assert.equal(io.calls.includes(DETAIL),false)
})

test('a changed closing role census forbids lifecycle cleanup',async()=>{
 const io=transport((body,url,count)=>url===LIST&&count===2?body.replace(roleList,empty):body)
 await assert.rejects(invoke(io),/closing native inventory/i)
})

for(const status of [403,429])test('a detail '+status+' stops before the closing read',async()=>{
 const io=transport((body,url)=>url===DETAIL?{body:'Denied',status}:body)
 await assert.rejects(invoke(io),error=>error.status===status&&error.abortRetries===true)
 assert.equal(io.calls.at(-1),DETAIL);assert.equal(io.calls.filter(url=>url===LIST).length,1)
})

test('cancellation and a request limit stop before later network reads',async()=>{
 const controller=new AbortController();controller.abort();const cancelled=transport()
 await assert.rejects(invoke(cancelled,{signal:controller.signal}),/abort/i);assert.deepEqual(cancelled.calls,[])
 const limited=transport();await assert.rejects(invoke(limited,{maxRequests:2}),/request bound/i);assert.deepEqual(limited.calls,[PAGE,LIST])
})

test('the declared corporate www-to-bare same-path redirect preserves the native inventory',async()=>{
 const canonical=PAGE.replace('www.',''),io=transport((body,url)=>url===PAGE?{body:'Moved',status:301,location:canonical}:body,[[canonical,{body:packets.get(PAGE).body}]])
 const jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty');assert.deepEqual(io.calls.slice(0,3),[PAGE,canonical,LIST])
 assert.equal(jobs.nativeCollectionEvidence.receipts[0].status,301)
})

for(const target of ['https://other.example/careers','https://chippercash.com/different-path'])test('an unreviewed redirect to '+target+' is never followed',async()=>{
 const io=transport((body,url)=>url===PAGE?{body:'Moved',status:301,location:target}:body)
 await assert.rejects(invoke(io),/unreviewed redirect/i);assert.deepEqual(io.calls,[PAGE])
})

test('a denied canonical redirect destination stops before any inventory read',async()=>{
 const canonical=PAGE.replace('www.',''),io=transport((body,url)=>url===PAGE?{body:'Moved',status:301,location:canonical}:url===canonical?{body:'Denied',status:403}:body,[[canonical,{body:''}]])
 await assert.rejects(invoke(io),error=>error.status===403&&error.abortRetries===true);assert.deepEqual(io.calls,[PAGE,canonical])
})

test('an additional direct publisher role outside its declared inventory remains unqualified',async()=>{
 const io=transport((body,url)=>url===PAGE?body.replace('</body>','<a href="/career/new-india-role">New India role</a></body>'):body)
 await assert.rejects(invoke(io),/handoff|scope/i);assert.deepEqual(io.calls,[PAGE])
})
