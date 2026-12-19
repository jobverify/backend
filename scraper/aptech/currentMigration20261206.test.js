import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {extractionDetailHealth} from '../../scraper-support/utils/extractionDetailHealth.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/native-20261206.json.gz',import.meta.url))))
const packets=new Map(fixture.packets.map(p=>[p.url,p]))
const NOW='2026-12-06T09:00:00.000Z'
globalThis.fetch=()=>assert.fail('Offline Aptech test attempted network access')
async function replay(change=()=>{},extra={}){
 const calls=[],visits=new Map();let audit
 const fetchPage=async(url,options={})=>{
  if(options.signal!==undefined)assert.ok(options.signal instanceof AbortSignal)
  const packet=structuredClone(packets.get(url));assert.ok(packet,'Missing genuine response '+url)
  const visit=(visits.get(url)??0)+1;visits.set(url,visit);calls.push(url)
  const page={status:packet.status,url:packet.responseURL,html:Buffer.from(packet.bodyBase64,'base64').toString('utf8'),headers:packet.headers}
  change(page,{url,visit,calls});return page
 }
 const jobs=await run({fetchPage,fetchJson:async(url,options)=>{const p=await fetchPage(url,options);return{...p,json:JSON.parse(p.html)}},now:()=>NOW,onAudit:value=>{audit=value},...extra})
 return {jobs,audit,calls}
}
test('Aptech current rendered publisher and declared client recover all eight complete native roles',async()=>{
 const {jobs,audit}=await replay()
 assert.equal(jobs.length,8,JSON.stringify(audit?.failures?.map(f=>({id:f.id,reason:f.reason}))));assert.deepEqual(jobs.map(j=>j.jobId),['7','2','1','10','22','24','23','20'])
 assert.ok(jobs.every(j=>j.country==='India'&&j.sourceDetailComplete&&j.sourceDescription===j.jobDescription))
 assert.equal(jobs[0].location,'Mumbai, Noida, Bengaluru, Kolkata');assert.equal(jobs[0].locations.length,4)
 assert.match(jobs[0].jobDescription,/12 plus years/);assert.match(jobs.at(-1).jobDescription,/Model Fine-Tuning/)
 assert.equal(jobs[0].postingDate,'2026-03-30');assert.equal(jobs[5].postingDate,'2026-12-02')
 assert.equal(jobs[0].applyUrl,'mailto:careers@aptech.co.in?subject=Ref%3A%20Application%20for%20Zonal%20Sales%20Head')
 assert.ok(audit.sourceScopeComplete&&audit.closingInventoryMatches&&audit.finalInventoryReadAfterDetails)
 assert.equal(audit.sourceCompanyWideScopeComplete,false);assert.equal(readInventoryEvidence(jobs).listingComplete,true)
 assert.doesNotThrow(()=>JSON.stringify(audit));assert.equal(extractionDetailHealth(jobs).complete,true)
})
const mutateApi=(change,atVisit=null)=>(page,{url,visit})=>{if(url.endsWith('/careers/getlist')&&(atVisit===null||atVisit===visit)){const data=JSON.parse(page.html);change(data);page.html=JSON.stringify(data)}}
test('unknown native cities are held while independently qualified roles are retained',async()=>{
 const {jobs,audit}=await replay(mutateApi(p=>{p.Careers[0].location='Mumbai, Unresolvedland'}))
 assert.equal(jobs.length,7);assert.equal(audit.failures.length,1);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.match(audit.failures[0].reason,/country unresolved/)
})
test('an explicit contradictory country overrides city-name inference',async()=>{
 const {jobs,audit}=await replay(mutateApi(p=>{p.Careers[0].location='Mumbai, Canada'}))
 assert.equal(jobs.length,7);assert.match(audit.failures[0].reason,/country conflict/)
})
test('a qualified foreign-country role is retained in the audit and excluded from India results',async()=>{
 const {jobs,audit}=await replay(mutateApi(p=>{p.Careers[0].location='London, United Kingdom'}))
 assert.equal(jobs.length,7);assert.equal(audit.exclusions.length,1);assert.equal(audit.exclusions[0].country,'United Kingdom')
 assert.equal(readInventoryEvidence(jobs).listingComplete,true);assert.equal(extractionDetailHealth(jobs).complete,true)
})
test('unknown criteria attributes cannot silently remove qualifications',async()=>{
 const {jobs,audit}=await replay(mutateApi(p=>{p.Careers[0].desired_candidate_profile='<p hidden>Extra qualification</p>'}))
 assert.equal(jobs.length,7);assert.match(audit.failures[0].reason,/markup/);assert.match(audit.failures[0].nativeRole.desired_candidate_profile,/Extra qualification/)
})
test('all published criteria are compared during closing reads',async()=>{
 const {jobs,audit}=await replay(mutateApi(p=>{p.Careers[0].soft_skills='<p>Changed closing requirement</p>'},2))
 assert.equal(jobs.length,7);assert.equal(audit.closingInventoryMatches,false);assert.match(audit.failures[0].reason,/closing role/)
})
test('the final native inventory follows closing full role criteria and can remove a role',async()=>{
 const {jobs,audit,calls}=await replay(mutateApi(p=>{p.Careers.shift()},3))
 assert.equal(jobs.length,7);assert.equal(audit.finalInventory.Careers.length,7);assert.equal(calls.at(-1),'https://api.aptech-worldwide.com/careers/getlist')
 assert.equal(audit.finalInventoryReadAfterDetails,true);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('duplicate IDs cannot qualify the complete API array',async()=>{
 await assert.rejects(replay(mutateApi(p=>{p.Careers[1].careerId=p.Careers[0].careerId})),/duplicate/)
})
test('missing API array is a failure rather than an empty inventory',async()=>{
 await assert.rejects(replay(mutateApi(p=>{delete p.Careers})),/inventory envelope/)
})
test('a genuine parsed empty API array can reconcile across all current declarations',async()=>{
 const {jobs,audit}=await replay(mutateApi(p=>{p.Careers=[]}))
 assert.equal(jobs.length,0);assert.equal(audit.sourceScopeComplete,true);assert.equal(readInventoryEvidence(jobs).reportedTotal,0)
})
test('unknown API constraints and changed publication states remain held',async()=>{
 for(const change of [p=>{p.Careers[0].remoteCountry='US'},p=>{p.Careers[0].status=0},p=>{p.Careers[0].brand_id=2},p=>{p.Careers[0].publish_date='2026-02-30T00:00:00.000Z'},p=>{p.Careers[0].apply_to='other@example.com'}]){
  const {jobs,audit}=await replay(mutateApi(change));assert.equal(jobs.length,7);assert.equal(audit.sourceScopeComplete,false)
 }
})
test('unreviewed client bytes stop before reading vacancy data',async()=>{
 let sawApi=false
 await assert.rejects(replay((page,{url})=>{if(url.endsWith('.js'))page.html+='\nvoid 0';if(url.endsWith('/getlist'))sawApi=true}),/publisher asset changed/)
 assert.equal(sawApi,false)
})
test('unreviewed stylesheet bytes stop before reading vacancy data',async()=>{
 await assert.rejects(replay((page,{url})=>{if(url.endsWith('main.5a0c05c0.css'))page.html+='\n.modal-body{display:none}'}),/publisher asset changed/)
})
test('publisher identity present only in comments cannot qualify',async()=>{
 await assert.rejects(replay((page,{url})=>{if(url==='https://www.aptech-worldwide.com/')page.html='<!--'+page.html+'--><p>Unrelated site</p>'}),/homepage shell|publisher/)
})
test('marketing title changes do not break a verified employer and careers handoff',async()=>{
 const {jobs,audit}=await replay((page,{url})=>{
  if(url==='https://www.aptech-worldwide.com/'||url==='https://www.aptech-worldwide.com/careers-with-aptech/')
   page.html=page.html.replace(/<title>[^<]+<\/title>/,'<title>Aptech | Updated education and career information</title>')
 })
 assert.equal(jobs.length,8);assert.equal(audit.sourceScopeComplete,true)
})
test('a redirect to a different publisher stops at the declared route',async()=>{
 let reads=0
 await assert.rejects(replay((page,{url,calls})=>{reads=calls.length;if(url==='https://www.aptech-worldwide.com/careers-with-aptech')page.headers.location='https://example.com/jobs'}),/HTTP 301/)
 assert.equal(reads,2)
})
test('HTTP denial is propagated once with the original status',async()=>{
 let denied=0
 await assert.rejects(replay((page,{url})=>{if(url.endsWith('/careers/getlist')){denied++;page.status=429;page.html='{}'}}),error=>error.status===429&&error.abortRetries===true)
 assert.equal(denied,1)
})
test('sampling remains incomplete and maxJobs zero keeps its unbounded convention',async()=>{
 const limited=await replay(()=>{},{maxJobs:2});assert.equal(limited.jobs.length,2);assert.equal(limited.audit.limited,true);assert.equal(readInventoryEvidence(limited.jobs).listingComplete,false)
 const full=await replay(()=>{},{maxJobs:0});assert.equal(full.jobs.length,8);assert.equal(full.audit.sourceScopeComplete,true)
})
test('pre-aborted and ignoring first readers preserve the exact caller reason',async()=>{
 const first=new AbortController(),reason={stop:'aptech'};first.abort(reason);let calls=0
 await assert.rejects(run({signal:first.signal,fetchPage:()=>{calls++;throw Error('unreachable')}}),error=>error===reason);assert.equal(calls,0)
 const controller=new AbortController();const task=run({signal:controller.signal,fetchPage:()=>new Promise(()=>{})})
 setTimeout(()=>controller.abort(reason),10);await assert.rejects(task,error=>error===reason)
})
test('registered authoritative provider preserves the current complete evidence',async()=>{
 const provider=getScraperCatalog().find(p=>p.source==='aptech');assert.equal(provider.authoritativeCurrentPublication,true)
 const fetchPage=async url=>{const p=packets.get(url);assert.ok(p,url);return{status:p.status,url:p.responseURL,html:Buffer.from(p.bodyBase64,'base64').toString('utf8'),headers:p.headers}}
 const jobs=await createCatalogScraper(provider).run({fetchPage,now:()=>NOW})
 assert.equal(jobs.length,8);assert.equal(readInventoryEvidence(jobs).listingComplete,true);assert.equal(extractionDetailHealth(jobs).complete,true)
})
test('registered default transport uses credential-free manual GETs and stops at an access denial',async()=>{
 const previous=globalThis.fetch,calls=[]
 globalThis.fetch=async(url,options)=>{
  calls.push(url);assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'manual');assert.ok(options.signal instanceof AbortSignal)
  const p=packets.get(url);assert.ok(p,url)
  const response=new Response(url.endsWith('/careers-with-aptech')?'Denied':Buffer.from(p.bodyBase64,'base64'),{status:url.endsWith('/careers-with-aptech')?403:p.status,headers:p.headers})
  Object.defineProperty(response,'url',{value:url});return response
 }
 try{const provider=getScraperCatalog().find(p=>p.source==='aptech');await assert.rejects(createCatalogScraper(provider).run(),error=>error.status===403&&error.abortRetries===true)}
 finally{globalThis.fetch=previous}
 assert.deepEqual(calls,['https://www.aptech-worldwide.com/','https://www.aptech-worldwide.com/careers-with-aptech'])
})
