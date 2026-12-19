import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

// Three genuine discovery captures combined only for regression controls.
// They are not labelled a registered run or a live closing observation.
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/deployment-20261219/originals.json.gz',import.meta.url))))
const originals=[fixture.corporate,...fixture.assets,...fixture.native],byURL=new Map(originals.map(p=>[p.url,p]))
const corporate=fixture.corporate.url,root='https://signzy.keka.com/careers/',board=root+'api/jobs/default/active',embed=root+'api/embedjobs/default/active/54e30b3d-e138-4862-8055-8b2ce8c31009'
const both=url=>url===board||url===embed
const harness=(mutate=()=>{})=>{
 const calls=[],counts=new Map()
 return {calls,fetchImpl:async(url,init)=>{
  const p=byURL.get(url);assert.ok(p,'Only genuine current declared originals: '+url)
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
  const seen=(counts.get(url)??0)+1;counts.set(url,seen)
  const state={url,seen,status:p.status,headers:structuredClone(p.headers),body:Buffer.from(p.bodyBase64,'base64').toString(),calls}
  mutate(state);calls.push(url)
  return Object.defineProperty(new Response(state.body,{status:state.status,headers:state.headers}), 'url',{value:state.url})
 }}
}
const mutateRole=(body,id,change)=>{const rows=JSON.parse(body),role=rows.find(r=>r.id===id);assert.ok(role);change(role);return JSON.stringify(rows)}

test('the current declared deployment preserves seventeen full native records and fourteen complete India roles',async()=>{
 const io=harness(),jobs=await run(io),audit=jobs.nativeCollectionEvidence,e=readInventoryEvidence(jobs)
 assert.equal(jobs.length,14);assert.ok(jobs.every(j=>j.country==='India'&&j.sourceDetailComplete===true))
 assert.equal(audit.openingRecords.length,17);assert.deepEqual(audit.openingRecords,audit.closingRecords);assert.deepEqual(audit.openingRecords,audit.finalRecords)
 assert.equal(audit.details.length,17);assert.equal(audit.closingDetails.length,17);assert.equal(audit.finalCensusAfterClosingDetails,true)
 assert.deepEqual(audit.unresolvedCountryRoleIds,['149936','133484','60978'])
 assert.equal(e.listingComplete,false);assert.equal(e.reportedTotal,null);assert.equal(e.indiaFacetCount,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(audit.sourceScopeComplete,false);assert.ok(audit.scopeReasons.includes('current-corporate-browser-dependency-execution-remains-unqualified'))
 assert.ok(jobs.every(j=>j.sourceScopeComplete===false&&j.lifecycleCleanupAllowed===false))
})

test('the observed locationIdentifier schema retains its raw city and unknown country without dropping other records',async()=>{
 const jobs=await run(harness()),a=jobs.nativeCollectionEvidence,held=a.unresolvedNativeRoles.find(r=>r.id===60978)
 assert.ok(held);assert.ok(!jobs.some(j=>j.jobId==='60978'));assert.deepEqual(held.payload.jobLocations,[{id:15488,name:'Bangalore',city:'Bangalore',locationIdentifier:'acae476e-7f5c-446b-bb39-d42b4cc80ee9'}])
 assert.ok(held.paths.includes('jobLocations[0].countryCode:expected-string'));assert.ok(held.paths.includes('jobLocations[0].countryName:expected-string'))
 assert.ok(held.paths.includes('jobLocations[0].locationIdentifier'))
 assert.equal(jobs.length,14)
})

test('the US sales remit preserves the exact role-owned Bangalore India workplace and full criteria',async()=>{
 const jobs=await run(harness()),role=jobs.find(j=>j.jobId==='146387')
 assert.ok(role);assert.equal(role.country,'India');assert.equal(role.sourceNativeCountry,'India');assert.equal(role.sourceCountryInferredFromCity,false)
 assert.deepEqual(role.sourceNativePayload.jobLocations,[]);assert.match(role.jobDescription,/support our US Sales team/)
 assert.match(role.jobDescription,/Location: Bangalore, India/);assert.match(role.jobDescription,/reporting location/)
})

test('a current native location without either country field stays unresolved even when the other says India',async()=>{
 for(const field of ['countryCode','countryName']){
  const jobs=await run(harness(s=>{if(both(s.url))s.body=mutateRole(s.body,150279,r=>{delete r.jobLocations[0][field]})}))
  assert.equal(jobs.length,13);assert.ok(!jobs.some(j=>j.jobId==='150279'));assert.ok(jobs.nativeCollectionEvidence.unresolvedCountryRoleIds.includes('150279'));assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 }
})

test('new current criteria cannot reuse a full-description proof after an added country alternative',async()=>{
 const jobs=await run(harness(s=>{if(both(s.url))s.body=mutateRole(s.body,146387,r=>{r.description=r.description.replaceAll('Location: Bangalore, India','Location: Bangalore, India or anywhere worldwide')});else if(s.url.endsWith('/jobdetails/146387'))s.body=s.body.replaceAll('Location: Bangalore, India','Location: Bangalore, India or anywhere worldwide')}))
 assert.ok(!jobs.some(j=>j.jobId==='146387'));assert.ok(jobs.nativeCollectionEvidence.unresolvedCountryRoleIds.includes('146387'));assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

for(const [label,markup]of [
 ['hidden program','<script hidden>window.changed=true</script>'],
 ['event handler','<div hidden onclick="window.changed=true">Open positions</div>'],
 ['frame','<iframe hidden src="https://other.example/jobs"></iframe>'],
 ['base','<base href="https://other.example/">'],
 ['policy','<meta http-equiv="Content-Security-Policy" content="script-src none">'],
 ['additional recruitment link','<a href="https://jobs.example/">More opportunities</a>'],
])test('the finite corporate context rejects an added '+label+' before native acquisition',async()=>{
 const io=harness(s=>{if(s.url===corporate)s.body=s.body.replace('</body>',markup+'</body>')})
 await assert.rejects(run(io),/deployment|context/);assert.deepEqual(io.calls,[corporate])
})

test('a whole current career-route programme rewrite cannot reuse its structural handoff',async()=>{
 const io=harness(s=>{if(s.url.includes('/careers/page-'))s.body+='\nwindow.additionalHiringProgramme=true;'})
 await assert.rejects(run(io),/program|programme|route|binding/)
 assert.ok(!io.calls.includes(board))
})

for(const [label,match]of [
 ['layout programme',url=>url.includes('/app/layout-')],
 ['shared client programme',url=>url.includes('/4672-')],
 ['stylesheet',url=>url.includes('/_next/static/css/')],
])test('a changed current '+label+' cannot borrow the finite declared cohort',async()=>{
 const io=harness(s=>{if(match(s.url))s.body+='\n/* changed whole entity */'})
 await assert.rejects(run(io),/whole.*asset|programme|renderer|deployment/);assert.ok(io.calls.some(match));assert.ok(!io.calls.includes(board))
})

test('a current India country conflict is still fatal and cannot be reclassified as unknown absence',async()=>{
 const io=harness(s=>{if(both(s.url))s.body=mutateRole(s.body,150279,r=>{r.jobLocations[0].countryName='United States'})})
 await assert.rejects(run(io),/conflicting native country/)
})

test('the current final census cannot lose a held record after closing all full details',async()=>{
 let reached=false
 const io=harness(s=>{if(s.url===board&&s.seen===3){reached=true;assert.equal(s.calls.filter(u=>u.includes('/jobdetails/')).length,34);s.body=JSON.stringify(JSON.parse(s.body).filter(r=>r.id!==60978))}})
 await assert.rejects(run(io),/final native census/);assert.equal(reached,true)
})

test('a changed closing held detail is retained as a real reconciliation failure',async()=>{
 const io=harness(s=>{if(s.url.endsWith('/jobdetails/60978')&&s.seen===2)s.body=s.body.replace('Enterprise Account Manager','Different role')})
 await assert.rejects(run(io),/visible detail identity|criteria disagreement/)
})

test('a changed closing corporate program cannot retain a complete observed authority cohort',async()=>{
 const io=harness(s=>{if(s.url===corporate&&s.seen===2)s.body=s.body.replace('</body>','<script>window.newHiringProgram=true</script></body>')})
 await assert.rejects(run(io),/closing whole corporate context/)
 assert.equal(io.calls.filter(u=>u===corporate).length,2)
})

test('a closing shared-program change cannot retain the observed current cohort',async()=>{
 const io=harness(s=>{if(s.url.includes('/4672-')&&s.seen===2)s.body+='\nwindow.newHiringProgram=true;'})
 await assert.rejects(run(io),/whole current asset/)
 assert.equal(io.calls.filter(u=>u===board).length,1)
})

test('an absent country field cannot hide an object-valued remaining country field',async()=>{
 for(const [missing,present]of [['countryCode','countryName'],['countryName','countryCode']]){
  const io=harness(s=>{if(both(s.url))s.body=mutateRole(s.body,150279,r=>{delete r.jobLocations[0][missing];r.jobLocations[0][present]={mandatoryLicense:'Required'}})})
  await assert.rejects(run(io),/invalid typed country/)
 }
})

for(const status of [401,403,429])test('HTTP '+status+' stops before any body read or later request',async()=>{
 let calls=0,reads=0
 await assert.rejects(run({fetchImpl:async(url,init)=>{calls++;assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return{status,url,text:async()=>{reads++;throw Error('denied body must remain unread')}}}}),/HTTP/)
 assert.equal(calls,1);assert.equal(reads,0)
})

test('an already-followed response is rejected even when it returns to the original URL',async()=>{
 let reads=0
 await assert.rejects(run({fetchImpl:async url=>({url,status:200,redirected:true,text:async()=>{reads++;return ''}})}),/redirect/)
 assert.equal(reads,0)
})

test('a frozen caller abort reason remains exact and sends no request',async()=>{
 const reason=Object.freeze(Error('Caller stopped source')),controller=new AbortController();controller.abort(reason)
 let calls=0
 await assert.rejects(run({signal:controller.signal,fetchImpl:async()=>{calls++;throw Error('must not send')}}),e=>e===reason)
 assert.equal(calls,0)
})
