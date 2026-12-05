import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {CAREERS,faireAssets,faireBindings,runNativeFaire} from './native.js'
import {validateCurrentFaireSnapshot,validateFairePublicScope} from './currentNative20261129.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-http-20261129.json.gz',import.meta.url))))
const profile=fixture.profile,packets=new Map(fixture.packets.map(row=>[row.url,row]))
const sha=value=>createHash('sha256').update(value).digest('hex')
const packet=url=>{const row=packets.get(url);return {...row,body:Buffer.from(row.bodyBase64,'base64').toString('utf8')}}
const snapshot=()=>({career:packet(CAREERS),programmes:profile.programmes.map(row=>packet(row.url))})
const employee='https://boards-api.greenhouse.io/v1/boards/faire/jobs?content=true'
const departments='https://boards-api.greenhouse.io/v1/boards/faire/departments'
const nativeJobs=()=>JSON.parse(packet(employee).body),nativeDepartments=()=>JSON.parse(packet(departments).body)
const replay=mutate=>{
 const calls=[]
 return {calls,options:{transport:async(url,{signal})=>{
  signal.throwIfAborted();calls.push(url);assert.ok(packets.has(url),url)
  const row=packet(url);mutate?.(row,url)
  return {url:row.finalUrl,status:row.status,headers:row.headers,body:Buffer.from(row.body),bodyComplete:true}
 }}}
}
const changed=(body,before,after)=>{assert.ok(body.includes(before));return body.replaceAll(before,after)}
test.beforeEach(t=>t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected unmocked Faire boundary network')}))

test('whole current programme validation has a genuine positive control',()=>{
 const current=snapshot(),bodies=validateCurrentFaireSnapshot(current.career,current.programmes)
 assert.equal(bodies.page,packet(profile.pageURL).body);assert.equal(bodies.shared,packet(profile.sharedURL).body)
})
for(const spec of profile.programmes)test('complete original programme drift is held: '+new URL(spec.url).pathname,()=>{
 const current=snapshot(),target=current.programmes.find(row=>row.url===spec.url)
 target.body+='\n/* changed original programme */';target.sha256=sha(target.body)
 assert.throws(()=>validateCurrentFaireSnapshot(current.career,current.programmes),/complete declared programme bytes changed/)
})
for(const label of ['missing','duplicate','foreign','BOM'])test('finite current programme response set rejects '+label,()=>{
 const current=snapshot()
 if(label==='missing')current.programmes.pop()
 if(label==='duplicate')current.programmes[0]=current.programmes[1]
 if(label==='foreign')current.programmes[0].url='https://unqualified.example/native.js'
 if(label==='BOM')current.programmes[0].sha256=sha(Buffer.concat([Buffer.from([0xef,0xbb,0xbf]),Buffer.from(current.programmes[0].body)]))
 assert.throws(()=>validateCurrentFaireSnapshot(current.career,current.programmes),error=>error.code==='FAIRE_CURRENT_CONTRACT')
})
for(const [label,edit] of [
 ['missing programme',html=>html.replace('src="'+profile.sharedURL+'"','data-src="'+profile.sharedURL+'"')],
 ['mixed old generation',html=>html.replace(profile.sharedURL,'https://cdn.faire.com/visitor/_next/static/chunks/30770-0000000000000000.js')],
 ['foreign programme host',html=>html.replace(profile.sharedURL,profile.sharedURL.replace('cdn.faire.com','unqualified.example'))],
 ['dormant programme',html=>html.replace('src="'+profile.sharedURL+'"','type="application/json" src="'+profile.sharedURL+'"')],
 ['unexpected active programme',html=>html+'<script src="https://unqualified.example/extra.js"></script>'],
 ['missing consent programme',html=>html.replace(profile.unreadExternalConsentProgrammes[0],'https://unqualified.example/consent.js')],
 ['inert carrier',html=>'<template>'+html+'</template>'],
])test('current native declaration qualification rejects '+label,()=>{
 const html=edit(packet(CAREERS).body)
 assert.notEqual(html,packet(CAREERS).body)
 assert.throws(()=>faireAssets(html),error=>label==='inert carrier'?error.code==='NATIVE_HTML_SHAPE':error.code==='FAIRE_CURRENT_CONTRACT')
})
test('volatile CSP nonce changes do not change current programme identity or execution attributes',()=>{
 const html=changed(packet(CAREERS).body,'NWJkMjRhNzQtNjMwMS00MWNm','new-independent-csp-nonce')
 assert.deepEqual(faireAssets(html),{page:profile.pageURL,shared:profile.sharedURL})
})

for(const [label,before,after] of [
 ['credentialed producer','withCredentials:!1','withCredentials:!0'],
 ['unrelated endpoint','https://boards-api.greenhouse.io','https://unqualified.example'],
 ['missing consultant hook','n.CY.CONSULTANT','n.CY.EMPLOYMENT'],
])test('the static current binding proof rejects '+label,()=>{
 const body=changed(packet(profile.sharedURL).body,before,after)
 assert.throws(()=>faireBindings(packet(profile.pageURL).body,body,{page:profile.pageURL,shared:profile.sharedURL}),/GET data flow|inventory hook/)
})

test('all genuine department identities align with the complete native jobs DTOs',()=>{
 assert.deepEqual(validateFairePublicScope(nativeDepartments(),nativeJobs()),{observedRecordCount:71,observedVacancyCount:71,observedDepartmentCount:34,nativeIdentityAlignmentVerified:true})
})
test('native zero department grouping never permits a zero or fabricated role identity',()=>{
 const departments=nativeDepartments(),jobs=nativeJobs()
 assert.ok(departments.departments.some(row=>row.id===0&&row.name==='No Department'))
 assert.equal(validateFairePublicScope(departments,jobs).observedDepartmentCount,34)
 jobs.jobs[0].id=0
 assert.throws(()=>validateFairePublicScope(departments,jobs),/native role identity/)
 const fabricated=nativeDepartments();fabricated.departments.find(row=>row.id===0).name='Fabricated Department'
 assert.throws(()=>validateFairePublicScope(fabricated,nativeJobs()),/department identity/)
})
for(const [label,edit] of [
 ['truncated native total',(_departments,jobs)=>{jobs.meta.total+=1}],
 ['duplicate role identity',(_departments,jobs)=>{jobs.jobs.push(structuredClone(jobs.jobs[0]));jobs.meta.total+=1}],
 ['foreign employer',(_departments,jobs)=>{jobs.jobs[0].company_name='Different Employer'}],
 ['missing native department role',(departments)=>{departments.departments.find(row=>row.jobs.length).jobs.pop()}],
 ['duplicate advertised role',(departments)=>{const row=departments.departments.find(row=>row.jobs.length);row.jobs.push(structuredClone(row.jobs[0]))}],
 ['changed advertised title',(departments)=>{departments.departments.find(row=>row.jobs.length).jobs[0].title='Another role'}],
 ['duplicate department identity',(departments)=>{departments.departments.push(structuredClone(departments.departments[0]))}],
])test('native public scope reconciliation holds '+label,()=>{
 const departments=nativeDepartments(),jobs=nativeJobs();edit(departments,jobs)
 assert.throws(()=>validateFairePublicScope(departments,jobs),error=>error.code==='FAIRE_CURRENT_CONTRACT')
})
test('unknown native DTO fields are kept and do not become invented country or criteria proof',()=>{
 const departments=nativeDepartments(),jobs=nativeJobs()
 jobs.jobs[0].future_native_metadata={country:null,arbitrary:['original',1]}
 assert.equal(validateFairePublicScope(departments,jobs).observedRecordCount,71)
 assert.deepEqual(jobs.jobs[0].future_native_metadata,{country:null,arbitrary:['original',1]})
})

for(const [label,status,headers] of [
 ['403',403,{}],['429',429,{}],['503 maintenance',503,{}],
 ['200 explicit Cloudflare challenge',200,{'cf-mitigated':'challenge','server':'cloudflare'}],
 ['200 explicit AWS challenge',200,{'x-amzn-waf-action':'challenge'}],
])test('original HTTP '+label+' remains a typed hold before programme or inventory reads',async()=>{
 const transport=replay(row=>{row.status=status;row.headers={...row.headers,...headers};row.body='<html>Unavailable</html>'})
 await assert.rejects(runNativeFaire(transport.options),error=>error.status===status&&error.softFailure===true&&error.failureKind===(status===503?'network_or_timeout':'blocked_or_access_denied'))
 assert.equal(transport.calls.length,1)
})
test('original response URL drift remains a hard identity failure even on503',async()=>{
 const transport=replay(row=>{row.status=503;row.finalUrl='https://unqualified.example/careers'})
 await assert.rejects(runNativeFaire(transport.options),error=>error.softFailure===false&&error.failureKind==='parser_or_contract_error')
 assert.equal(transport.calls.length,1)
})
test('pending original transport cannot delay opaque caller cancellation',async()=>{
 const controller=new AbortController();let enter,release
 const entered=new Promise(resolve=>{enter=resolve}),waiting=new Promise(resolve=>{release=resolve})
 const operation=runNativeFaire({signal:controller.signal,transport:async()=>{enter();await waiting;const row=packet(CAREERS);return {url:row.url,status:row.status,headers:row.headers,body:Buffer.from(row.body),bodyComplete:true}}})
 const settled=operation.then(()=>({resolved:true}),reason=>({reason}))
 await entered;controller.abort(null)
 const result=await Promise.race([settled,delay(500).then(()=>({timeout:true}))])
 release();await settled
 assert.deepEqual(result,{reason:null})
})
test('source-owned deadline settles a non-cooperative pending original transport',async()=>{
 let release;const waiting=new Promise(resolve=>{release=resolve})
 const operation=runNativeFaire({sourceTimeoutMs:30,transport:async()=>{await waiting;const row=packet(CAREERS);return {url:row.url,status:row.status,headers:row.headers,body:Buffer.from(row.body),bodyComplete:true}}})
 const settled=operation.then(()=>({resolved:true}),reason=>({reason}))
 const result=await Promise.race([settled,delay(500).then(()=>({timeout:true}))])
 release();await settled
 assert.equal(result.reason?.name,'TimeoutError');assert.match(result.reason.message,/source deadline/)
})

test('a genuinely observed empty pair of accounts stays distinct from unobserved cap zero and cannot authorize cleanup',async()=>{
 const transport=replay((row,url)=>{
  if(url.endsWith('/departments')){const value=JSON.parse(row.body);for(const department of value.departments)department.jobs=[];row.body=JSON.stringify(value)}
  if(url.includes('/jobs?content=true'))row.body=JSON.stringify({jobs:[],meta:{total:0}})
 })
 const jobs=await runNativeFaire(transport.options)
 assert.equal(transport.calls.length,66);assert.equal(jobs.length,0)
 assert.equal(readSourceObservationEvidence(jobs,'faire').observedRecordCount,0)
 assert.equal(readSourceObservationEvidence(jobs,'faire').observedVacancyCount,0)
 assert.equal(readInventoryEvidence(jobs).reportedTotal,null);assert.equal(readInventoryEvidence(jobs).indiaFacetCount,null)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.notEqual(readInventoryEvidence(jobs).status,'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('explicit native India roles are capped only after complete observations while criteria,application,closing and company holds remain',async()=>{
 const original=nativeJobs().jobs[0],roles=nativeJobs().jobs.slice(0,2).map(row=>({...structuredClone(row),location:{name:'Bengaluru, India'},offices:[],future_native_metadata:{unknownField:['retained',null]}}))
 const role=roles[0]
 const transport=replay((row,url)=>{
  if(url===employee){const value=JSON.parse(row.body);value.jobs=structuredClone(roles);value.meta.total=roles.length;row.body=JSON.stringify(value)}
  if(url===departments){const value=JSON.parse(row.body);for(const department of value.departments)department.jobs=[]
   const native=JSON.parse(packet(departments).body).departments.flatMap(department=>department.jobs)
   value.departments[0].jobs=roles.map(role=>({...structuredClone(native.find(job=>job.id===role.id)),location:{name:'Bengaluru, India'}}));row.body=JSON.stringify(value)}
 })
 const jobs=await runNativeFaire({...transport.options,maxJobs:1})
 assert.equal(transport.calls.length,66);assert.equal(jobs.length,1)
 const job=jobs[0]
 assert.match(job.location,/Bengaluru/);assert.equal(job.country,'India')
 assert.equal(job.postingDate,original.first_published)
 assert.notEqual(new Date(job.postingDate).getTime(),new Date(original.updated_at).getTime())
 assert.deepEqual(job.nativeSourceRecord,role)
 for(const key of ['sourceDetailComplete','sourceScopeComplete','sourceListingComplete','sourceAvailabilityVerified','sourceRenderedCriteriaComplete','sourceApplicationQualificationComplete','lifecycleCleanupAllowed'])assert.equal(job[key],false,key)
 assert.equal(jobs.nativeCollectionEvidence.dynamicHTTPHandlerQualified,false)
 assert.equal(jobs.nativeCollectionEvidence.nativeClosingReconciled,false)
 assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null)
 assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
 assert.equal(readSourceObservationEvidence(jobs,'faire').observedRecordCount,2)
 assert.equal(jobs.nativeCollectionEvidence.capApplied,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
