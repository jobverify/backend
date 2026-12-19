import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {corporateProgramme,nativeBoard,CORPORATE,BOARD,API} from './currentProgrammeData.js'
import {runCurrentHuntressProgramme} from './currentProgramme.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-discovery-20261219.json.gz',import.meta.url))))
const raw=packet=>Buffer.from(packet.bodyBase64,'base64').toString(),page2=BOARD+'?page=2',packets=new Map(fixture.packets.map(packet=>[packet.url,packet]))
const originalAPI=JSON.parse(raw(packets.get(API)))
function replay(change=()=>{}){
 const calls=[],visits=new Map()
 const fetchImpl=async(value,init)=>{
  const url=String(value),visit=(visits.get(url)??0)+1;visits.set(url,visit);calls.push(url)
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const original=packets.get(url);assert.ok(original,'Only exact retained declared current public URLs: '+url)
  const packet={...original,headers:{...original.headers},body:raw(original)};change(packet,url,visit,calls.length)
  return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.finalUrl})
 }
 return{calls,fetchImpl,options:{now:()=>fixture.capturedAt,requestIntervalMs:0,sourceTimeoutMs:30000,requestTimeoutMs:5000,fetchImpl}}
}
const registered=options=>createCatalogScraper(getScraperCatalog().find(provider=>provider.source==='huntress')).run(options)
test('Huntress genuine current whole corporate deployment retains exact FAQ/loader/programme authority',()=>{
 const result=corporateProgramme(raw(packets.get(CORPORATE)))
 assert.equal(result.canonicalSHA256,'f7d6a898910dc1bbb312da73cbf7c73121f1b343a59e634290fb216e5c05830f')
 assert.equal(result.unknownDifferencesIgnored,false)
})
test('Huntress genuine literal native pager reconciles both53-role pages without filters',()=>{
 const first=nativeBoard(raw(packets.get(BOARD)),fixture.capturedAt),last=nativeBoard(raw(packets.get(page2)),fixture.capturedAt,page2)
 assert.equal(first.posts.length,50);assert.equal(last.posts.length,3)
 assert.equal(first.reportedTotal,53);assert.equal(last.reportedTotal,53)
 assert.equal(new Set([...first.posts,...last.posts].map(post=>post.id)).size,53)
})
test('Huntress registered current two-page programme retains all native records and closes without company/cleanup promotion',async()=>{
 const r=replay(),jobs=await registered(r.options),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs)
 assert.equal(jobs.length,0);assert.equal(inventory.status,'complete-inventory');assert.equal(inventory.reportedTotal,53);assert.equal(inventory.indiaFacetCount,0)
 assert.equal(inventory.lifecycleCleanupAllowed,false);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyGlobalScopeQualified,false)
 assert.equal(audit.ownRolePagesAcquired,false);assert.equal(audit.applicationScreeningAcquired,false)
 assert.deepEqual(audit.nativePayload,originalAPI);assert.deepEqual(audit.priorNativeObservation.nativePayload,originalAPI)
 assert.equal(audit.priorNativePayloadReconciled,true);assert.equal(audit.nativeBoard.posts.length,53);assert.equal(audit.nativeProgrammeRequests,8)
 assert.deepEqual(r.calls,[CORPORATE,API,CORPORATE,API,CORPORATE,BOARD,page2,API,API,page2,BOARD,CORPORATE])
})
test('Huntress newly reviewed current programme does not qualify unseen India own-role criteria',async()=>{
 const r=replay((packet,url)=>{if(url===API){const value=JSON.parse(packet.body),role=value.jobs[0];role.location.name='India';role.offices=role.offices.map(office=>({...office,name:'India',location:'India'}));role.content+='&lt;img src="https://foreign.invalid/mandatory-requirements.png" alt="Additional mandatory requirements"&gt;';packet.body=JSON.stringify(value)}})
 await assert.rejects(registered(r.options),error=>{
  assert.match(error.message,/current deployment.*India.*criteria/i)
  assert.ok(error.recruitmentObservations.nativePayload.jobs[0].content.includes('mandatory-requirements.png'),'Complete raw observation survives the hold')
  return true
 })
 assert.equal(r.calls.length,2)
})
for(const [label,extra]of [['hidden style','<div hidden><style>a{display:none}</style></div>'],['hidden programme','<div hidden><script>window.location="https://foreign.invalid/jobs"</script></div>'],['hidden frame','<iframe hidden src="https://foreign.invalid/jobs"></iframe>'],['execution policy','<meta http-equiv="Content-Security-Policy" content="script-src \'none\'">']])test('Huntress current complete corporate context holds '+label,async()=>{
 const r=replay((packet,url)=>{if(url===CORPORATE)packet.body=packet.body.replace('</body>',extra+'</body>')})
 await assert.rejects(registered(r.options),/corporate|programme|authority/);assert.equal(r.calls.length,1)
})
for(const [label,change]of [['applied filter',body=>body.replace('"departmentIds":[]','"departmentIds":[4137182003]')],['wrong page',body=>body.replace('"page":2','"page":1')],['unknown country',body=>body.replace('"location":"United States of America"','"location":"Tokyo (Japan) / India"')],['hidden active style',body=>body.replace('</body>','<div hidden><style>.job-post{display:none}</style></div></body>')]])test('Huntress current native second page holds '+label,async()=>{
 const r=replay((packet,url)=>{if(url===page2){const old=packet.body;packet.body=change(old);assert.notEqual(packet.body,old)}})
 await assert.rejects(runCurrentHuntressProgramme(r.options));assert.equal(r.calls.at(-1),page2)
})
test('Huntress current page2 cannot be borrowed as the unfiltered first page',()=>assert.throws(()=>nativeBoard(raw(packets.get(page2)),fixture.capturedAt),/page|paging|model|scope/))
test('Huntress current paged deployment holds unreviewed CSP despite correct cards',async()=>{
 const r=replay((packet,url)=>{if(url===page2)packet.headers['content-security-policy']="default-src 'none'"})
 await assert.rejects(runCurrentHuntressProgramme(r.options),/security|profile|deployment/)
})
for(const url of [CORPORATE,page2])test('Huntress current deployment cannot mix recognized historical security for '+url,async()=>{
 const old=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-deployment-20261121.json.gz',import.meta.url))))
 const headers=old.packets.find(packet=>packet.requestedURL===(url===page2?BOARD:CORPORATE)).headers
 const r=replay((packet,request)=>{if(request===url)packet.headers['content-security-policy']=headers['content-security-policy']})
 await assert.rejects(runCurrentHuntressProgramme(r.options),/Incoherent.*security\/programme|Incoherent native second-page scope\/security\/deployment/)
})
test('Huntress current closing second-page criteria cannot disappear from inventory',async()=>{
 const r=replay((packet,url,visit)=>{if(url===page2&&visit===2)packet.body=packet.body.replace('</body>','<p>Additional required qualification.</p></body>')})
 await assert.rejects(runCurrentHuntressProgramme(r.options),/Closing whole native SSR/);assert.equal(r.calls.at(-1),page2)
})
test('Huntress current closing full native API criteria stay byte-reconciled',async()=>{
 const r=replay((packet,url,visit)=>{if(url===API&&visit===2){const value=JSON.parse(packet.body);value.jobs[0].content+='&lt;p&gt;Additional required certification.&lt;/p&gt;';packet.body=JSON.stringify(value)}})
 await assert.rejects(runCurrentHuntressProgramme(r.options),/Closing whole native API/)
})
test('Huntress finite paging cannot enlarge explicit six-read caller budget',async()=>{
 const r=replay();await assert.rejects(runCurrentHuntressProgramme({...r.options,maxRequests:6}),/reserve|budget|request/);assert.ok(r.calls.length<=2)
})
for(const limits of [{maxRequests:7},{maxPages:2},{maxJobs:52}])test('Huntress current paging holds insufficient caller reserve '+JSON.stringify(limits),async()=>{
 const r=replay();await assert.rejects(runCurrentHuntressProgramme({...r.options,...limits}),/reserve|budget/);assert.equal(r.calls.length,2)
})
test('Huntress current page2 HTTP403 stops reads and retains exact denial',async()=>{
 const r=replay((packet,url)=>{if(url===page2){packet.status=403;packet.body='Denied'}})
 await assert.rejects(runCurrentHuntressProgramme(r.options),error=>error.status===403&&error.nativeCollectionEvidence.rawResponses.at(-1).status===403)
 assert.deepEqual(r.calls,[CORPORATE,BOARD,page2])
})
test('Huntress caller cancellation during current pager read preserves exact opaque reason',async()=>{
 const controller=new AbortController(),reason=Object.freeze({caller:'current-pager'})
 const r=replay((_packet,url)=>{if(url===page2)controller.abort(reason)})
 await assert.rejects(runCurrentHuntressProgramme({...r.options,signal:controller.signal}),error=>error===reason);assert.equal(r.calls.at(-1),page2)
})
test('Huntress original monotonic source deadline bounds synchronous current first read',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock)
 const r=replay(()=>{clock=101})
 await assert.rejects(runCurrentHuntressProgramme({...r.options,sourceTimeoutMs:100}),error=>error.name==='TimeoutError');assert.equal(r.calls.length,1)
})
