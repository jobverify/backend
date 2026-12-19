import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,CAREER_PAGE_URL} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(await readFile(new URL('./fixtures/current-board-20261206.json.gz',import.meta.url))))
const PUBLISHER='https://www.attentive.ai/careers',ROOT='https://attentiveos.keka.com/careers/',ID='693c4b09-f58f-405d-a2c6-dee3227d1ea4'
const ACTIVE=ROOT+'api/embedjobs/default/active/'+ID,RENDERER=ROOT+'api/embedjobs/js/'+ID,INFO=ROOT+'api/organization/default/careerportalinfo',GROUP=ROOT+'api/embedjobs/grouplinkstatus/'+ID
const APP='https://cdn.keka.com/careers/v/2026/scripts/app/app.min.js',url=id=>ROOT+'jobdetails/'+id,now=new Date('2026-12-06T00:00:00Z')
const closedBody=fixture.packets.find(p=>p.url===url('138041')).body
const json=(packet,change)=>{const data=JSON.parse(packet.body);change(data);packet.body=JSON.stringify(data)}
function replay(change=()=>{},extra={}){
 const packets=new Map(),counts=new Map(),calls=[]
 for(const packet of fixture.packets){if(!packets.has(packet.url))packets.set(packet.url,[]);packets.get(packet.url).push(packet)}
 for(const [url,packet]of Object.entries(extra))packets.set(url,[packet])
 const fetchImpl=async(input,options={})=>{
  const requested=String(input),address=requested===CAREER_PAGE_URL?PUBLISHER:requested
  assert.equal(options.method||'GET','GET');assert.ok(packets.has(address),'Uncaptured read '+address)
  const count=(counts.get(address)||0)+1;counts.set(address,count);calls.push(address)
  const candidates=packets.get(address),packet=structuredClone(candidates[Math.min(count-1,candidates.length-1)])
  change(packet,address,count)
  return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.responseURL})
 }
 return {fetchImpl,fetchText:async address=>(await fetchImpl(address)).text(),calls}
}

test('the complete declared board and corporate cards reconcile four India jobs, four foreign jobs and two withdrawn cards',async()=>{
 const transport=replay(),jobs=await run({now,...transport}),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,4)
 assert.equal(readInventoryEvidence(jobs)?.status,'complete-inventory')
 assert.equal(audit.nativeInventoryCount,7);assert.equal(audit.publicActiveRecords,8)
 assert.equal(audit.indiaRecords,4);assert.equal(audit.foreignRecords,4)
 assert.deepEqual(audit.corporateOnlyNativeJobIds,['132695'])
 assert.deepEqual(audit.unavailableNativeJobIds,['138041','143786'])
 assert.deepEqual(audit.heldRecords,[]);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.ok(jobs.every(job=>job.sourceScopeComplete&&job.sourceDetailComplete&&job.lifecycleCleanupAllowed))
 const first=jobs.find(job=>job.jobId==='171019')
 assert.equal(first.city,null);assert.equal(first.postingDate,'2026-11-20T06:17:55.667Z');assert.equal(first.closingDate,null)
 assert.equal(jobs.find(job=>job.jobId==='75208').city,'New Delhi')
 assert.equal(transport.calls.filter(address=>address===ACTIVE).length,2)
})

test('current native role title wins over the corporate marketing title for the same declared requisition',async()=>{
 const jobs=await run({now,...replay()})
 assert.equal(jobs.find(job=>job.jobId==='130016').title,'Forward Deployed Engineer')
 assert.equal(jobs.find(job=>job.jobId==='75208').sourceDescriptionComplete,true)
})

test('new board-only India roles are hydrated even when absent from corporate cards',async()=>{
 const extra=structuredClone(fixture.packets.find(p=>p.url===url('171019')))
 extra.url=url('999999');extra.responseURL=extra.url;extra.body=extra.body.replaceAll('171019','999999')
 const jobs=await run({now,...replay((packet,address)=>{if(address===ACTIVE)json(packet,rows=>{const extra=structuredClone(rows[0]);extra.id=999999;rows.push(extra)})},{[extra.url]:extra})})
 assert.equal(jobs.length,5);assert.ok(jobs.some(job=>job.jobId==='999999'))
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
})

test('the declared active client, renderer and employer identity are required before certification',async()=>{
 for(const change of [
  (packet,address)=>{if(address===APP)packet.body+='\n/* changed contract */'},
  (packet,address)=>{if(address===RENDERER)packet.body+='\n/* changed contract */'},
  (packet,address)=>{if(address===INFO)json(packet,data=>{data.name='Unrelated Employer'})},
  (packet,address)=>{if(address===GROUP)json(packet,data=>{data.isGroupLinked=true})},
  (packet,address)=>{if(address===url('171019'))packet.body=packet.body.replace('<script src="'+APP+'"','<script hidden src="'+APP+'"')},
 ])await assert.rejects(run({now,...replay(change)}),/client|renderer|identity|employer|group|contract/i)
})

test('missing and duplicate native arrays cannot be interpreted as empty inventories',async()=>{
 for(const change of [
  packet=>{packet.body='{"jobs":[]}'},
  packet=>json(packet,rows=>rows.push(rows[0])),
 ])await assert.rejects(run({now,...replay((packet,address)=>{if(address===ACTIVE)change(packet)})}),/array|duplicate|inventory/i)
})

test('unknown or conflicting native country metadata holds the role and prevents cleanup',async()=>{
 for(const change of [
  row=>{row.jobLocations[0].countryName='Unspecified'},
  row=>{row.jobLocations[0].countryCode='US'},
  row=>{row.jobLocations=[]},
 ]){
  const jobs=await run({now,...replay((packet,address)=>{if(address===ACTIVE)json(packet,rows=>change(rows[0]))})})
  assert.equal(jobs.length,3);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
  assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row=>row.id==='171019'))
 }
})

test('the corporate-only role requires explicit role-owned country evidence and does not infer a country from San Jose',async()=>{
 const jobs=await run({now,...replay((packet,address)=>{
  if(address===PUBLISHER)packet.body=packet.body.replace(/(<[^>]+class="job-meta-text"[^>]*>)US(<\/[^>]+>)/g,'$1Remote$2')
 })})
 assert.equal(jobs.length,4);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row=>row.id==='132695'&&/country/i.test(row.reason)))
})

test('active native criteria, requisition identity and location must reconcile with the inventory',async()=>{
 for(const change of [
  html=>html.replace('class="job-description-container kch-description-color"','class="job-description-container kch-description-color" hidden'),
  html=>html.replace(/(selectedjobid\s*=\s*")171019"/gi,(_,prefix)=>prefix+'999999"'),
  html=>html.replaceAll('Remote (India)','Remote (US)'),
  html=>html.replace('degree is a must.','degree is no longer required.'),
 ]){
  const jobs=await run({now,...replay((packet,address)=>{if(address===url('171019')){const changed=change(packet.body);assert.ok(changed!==packet.body,'Current detail must be mutated');packet.body=changed}})})
  assert.equal(jobs.length,3);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 }
})

test('the full required section cannot be replaced by equally long overview content',async()=>{
 const jobs=await run({now,...replay((packet,address)=>{
  if(address===ACTIVE)json(packet,rows=>{rows[0].description=rows[0].description.replaceAll('Requirements for the Role:','Unqualified Overview:')})
  if(address===url('171019'))packet.body=packet.body.replaceAll('Requirements for the Role:','Unqualified Overview:')
 })})
 assert.equal(jobs.length,3);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('closing native membership changes cannot certify the opening inventory',async()=>{
 await assert.rejects(run({now,...replay((packet,address,count)=>{if(address===ACTIVE&&count===2)json(packet,rows=>rows.pop())})}),/closing|changed|inventory/i)
})

test('a withdrawn detail for a still-active native row is a held lifecycle conflict',async()=>{
 const jobs=await run({now,...replay((packet,address)=>{if(address===url('171019'))packet.body=closedBody})})
 assert.equal(jobs.length,3);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row=>row.id==='171019'))
})

test('all held India roles remain unavailable rather than verified empty',async()=>{
 const india=new Set(['171019','75208','130016','135792'].map(url))
 const jobs=await run({now,...replay((packet,address)=>{if(india.has(address))packet.body=packet.body.replace('class="job-description-container kch-description-color"','class="job-description-container kch-description-color" hidden')})})
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('only a complete native and corporate census with explicit withdrawn India pages can verify India zero',async()=>{
 const india=new Set(['171019','75208','130016','135792'].map(url))
 const jobs=await run({now,...replay((packet,address)=>{
  if(address===ACTIVE)json(packet,rows=>{for(let i=rows.length-1;i>=0;i--)if(rows[i].jobLocations.some(location=>location.countryCode==='IN'))rows.splice(i,1)})
  if(india.has(address))packet.body=closedBody
 })})
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).status,'verified-empty')
 assert.equal(readInventoryEvidence(jobs).reportedTotal,0);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})

test('cancellation and HTTP errors never become zero inventories',async()=>{
 const controller=new AbortController();controller.abort();const transport=replay()
 await assert.rejects(run({now,signal:controller.signal,...transport}),/abort/i)
 assert.equal(transport.calls.length,0)
 await assert.rejects(run({now,...replay((packet,address)=>{if(address===ACTIVE)packet.status=503})}),/HTTP|503/i)
})

test('a later native detail access denial preserves retry metadata and stops all further reads',async()=>{
 for(const status of [403,429]){
  const denied=url('75208'),transport=replay((packet,address)=>{if(address===denied)packet.status=status})
  await assert.rejects(run({now,...transport}),error=>{
   assert.equal(error.status,status);assert.equal(error.abortRetries,true);return true
  })
  assert.equal(transport.calls.at(-1),denied)
  assert.equal(transport.calls.includes(url('130016')),false)
  assert.equal(transport.calls.filter(address=>address===ACTIVE).length,1)
 }
})

test('the registered production adapter preserves complete public inventory evidence',async()=>{
 const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
 const provider=getScraperCatalog().find(row=>row.source==='attentiveai'),original=globalThis.fetch
 globalThis.fetch=replay().fetchImpl
 try{const jobs=await createCatalogScraper(provider).run({now});assert.equal(jobs.length,4);assert.equal(readInventoryEvidence(jobs).status,'complete-inventory');assert.equal(sourceLifecycleCleanupForbidden(jobs),false)}finally{globalThis.fetch=original}
})
