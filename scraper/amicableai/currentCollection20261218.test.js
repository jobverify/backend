import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/native-20261218.json.gz',import.meta.url))))
const packets=fixture.packets,BOARD='https://app.screenloop.com/careers/amicable',CAREERS='https://amicable.io/careers'
const provider=()=>getScraperCatalog().find(p=>p.source==='amicableai')
const props=html=>JSON.parse(readNativeDocument(html).nodes(n=>n.attrs['data-react-class']?.startsWith('applicant_tracking/'))[0].attrs['data-react-props'])
function editModel(html,change){
 const value=props(html);change(value)
 const encoded=JSON.stringify(value).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll("'",'&#39;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const next=html.replace(/\bdata-react-props=(["'])([\s\S]*?)\1/,()=>`data-react-props="${encoded}"`)
 assert.notEqual(next,html);return next
}
function replay(change=()=>{},options={}){
 const calls=[],visits=new Map()
 return{calls,run:()=>createCatalogScraper(provider()).run({now:()=>fixture.capturedAt,...options,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.body,undefined)
  const original=packets.find(p=>p.url===url);assert.ok(original,'Only actual public response URLs: '+url)
  const count=(visits.get(url)??0)+1;visits.set(url,count);calls.push(url)
  const packet={...original};await change(packet,url,count)
  return Object.defineProperty(new Response(packet.html,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
 }})}
}

test('current public cohort retains all ten UK criteria with complete declared-board scope',async()=>{
 assert.equal(fixture.synthetic,false);assert.equal(packets.length,17)
 for(const p of packets)assert.equal(createHash('sha256').update(p.html).digest('hex'),p.sha256)
 const r=replay(),jobs=await r.run(),audit=jobs.nativeCollectionEvidence,evidence=readInventoryEvidence(jobs)
 assert.equal(r.calls.length,35);assert.equal(r.calls.at(-1),BOARD);assert.equal(jobs.length,0)
 assert.equal(audit.corporateStylingDeployment,'current-20261218');assert.equal(audit.sourceCompanyWideScopeComplete,false)
 assert.equal(audit.observedDetails.length,10);assert.deepEqual(audit.failures,[])
 assert.equal(evidence.reportedTotal,10);assert.equal(evidence.listingComplete,true);assert.equal(evidence.indiaFacetCount,0)
 for(const job of audit.observedDetails){assert.equal(job.country,'United Kingdom');assert.equal(job.jobDescription,props(packets.find(p=>p.url===job.sourceUrl).html).jobPostHtmlString);assert.ok(job.postingDate)}
})

test('zero job cap preserves this source documented unbounded collection convention',async()=>{
 const r=replay(()=>{}, {maxJobs:0}),jobs=await r.run()
 assert.equal(jobs.length,0);assert.equal(r.calls.length,35)
 assert.equal(jobs.nativeCollectionEvidence.observedDetails.length,10)
 assert.equal(readInventoryEvidence(jobs)?.listingComplete,true)
})

for(const value of [-1,1.2,'1',NaN,Infinity])test('invalid job cap rejects before acquisition: '+String(value),async()=>{
 const r=replay(()=>{}, {maxJobs:value})
 await assert.rejects(r.run(),/maxJobs|job limit/);assert.equal(r.calls.length,0)
})

for(const [name,edit]of[
 ['internal board',value=>{value.internal=true}],
 ['secure board',value=>{value.secureId='unreviewed-secure-id'}],
 ['signed posting path',value=>{value.jobPosts[0].signedId='unreviewed-signed-id'}],
])test('does not substitute numeric public paths for '+name,async()=>{
 const r=replay((p,url)=>{if(url===BOARD)p.html=editModel(p.html,edit)})
 await assert.rejects(r.run(),/public|signed|internal/)
 assert.equal(r.calls.some(url=>url.includes('/job_posts/')),false)
})

test('current corporate CSS must remain paired with its reviewed current native client',async()=>{
 const r=replay((p,url)=>{if(url===BOARD)p.html=p.html.replace(/application-[a-f0-9]+\.js/g,'application-31e8c7d274f8aa2d9ad0ce49a8014d6ead647777b830824f168ab0d732cda995.js')})
 await assert.rejects(r.run(),/script declarations/)
})

test('changed current client bytes fail before detail acquisition',async()=>{
 const r=replay((p,url)=>{if(/\/application-/.test(url))p.html+='\nwindow.unreviewedClient=true;'})
 await assert.rejects(r.run(),/client bytes/);assert.equal(r.calls.some(url=>url.includes('/job_posts/')),false)
})

test('closing corporate styling drift cannot reuse opening visibility authority',async()=>{
 const r=replay((p,url,count)=>{if(url===CAREERS&&count===2)p.html=p.html.replace('id="explore-vacancies"','id="explore-vacancies" hidden')})
 await assert.rejects(r.run(),/handoff|visibility/)
})

test('current detail script drift is held and prevents cleanup',async()=>{
 const r=replay((p,url)=>{if(url.includes('/job_posts/9279?'))p.html=p.html.replace('</body>','<script>window.changedRole=true;</script></body>')})
 const jobs=await r.run(),audit=jobs.nativeCollectionEvidence
 assert.equal(audit.observedDetails.length,9);assert.ok(audit.failures.some(f=>f.id===9279&&/script declarations/.test(f.reason)))
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

for(const fragment of ['<img src="https://other.example/mandatory-criteria.png" alt="Additional mandatory eligibility">','<p class="unreviewed-criteria-class">Additional mandatory requirements</p>'])test('unread authored criteria carrier prevents full-description authority: '+fragment.slice(0,10),async()=>{
 const r=replay((p,url)=>{if(url.includes('/job_posts/9279?')){
  const original=props(p.html).jobPostHtmlString,next=original+fragment
  const structured=readNativeDocument(p.html).nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')[0]
  const value=JSON.parse(structured.raw);value.description=next
  p.html=p.html.replace(structured.raw,JSON.stringify(value))
  p.html=editModel(p.html,model=>{model.jobPostHtmlString=next})
 }})
 const jobs=await r.run(),audit=jobs.nativeCollectionEvidence
 assert.equal(audit.observedDetails.length,9);assert.ok(audit.failures.some(f=>f.id===9279&&/full visible authored/.test(f.reason)))
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
