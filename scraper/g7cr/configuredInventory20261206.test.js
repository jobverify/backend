import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {fetchCurrentG7CrDeployment} from './currentDeployment20261206.js'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const capture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-deployment-20261206.json.gz',import.meta.url))))
const home='https://noventiqai.com/'
const host='https://vapt-production-fbewe3c2f5axg3fu.centralindia-01.azurewebsites.net'
const board=host+'/job-listings/',sitemap=host+'/careers-sitemap.xml',policy=host+'/data-protection-and-privacy-policy/'
const mumbai=host+'/job-details/azure-cloud-administrator-level-3/'
const now=()=> '2026-12-06T02:30:00.000Z'
function replay(edit=(body)=>body){
 const calls=[],counts=new Map()
 const text=async(url)=>{
  const ordinal=counts.get(url)||0;counts.set(url,ordinal+1);calls.push(url)
  const packets=capture.responses.filter(packet=>packet.requestedURL===url&&packet.status===200)
  // Only the unit replay reuses the retained closing listing/sitemap for the
  // new final census. Mutated countries model hypothetical publisher changes;
  // neither reuse nor mutations are reported as fresh live evidence.
  const packet=packets[ordinal]||(ordinal===2&&[board,sitemap].includes(url)?packets.at(-1):null)
  assert.ok(packet,'Captured current publisher route: '+url)
  return edit(Buffer.from(packet.bodyBase64,'base64').toString('utf8'),url,ordinal)
 }
 return {calls,text,fetchImpl:async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual')
  const body=await text(url)
  return Object.defineProperty(new Response(body,{status:200,headers:{'content-type':url===sitemap?'application/xml':'text/html'}}),'url',{value:url})
 }}
}
async function collect(io,options={}){
 return fetchCurrentG7CrDeployment(await io.text(home),io.text,{now,...options})
}

test('G7 CR qualifies native Mumbai geography without claiming an employer-supplied country or Mumbai office',async()=>{
 const io=replay(),jobs=await collect(io),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,3)
 assert.deepEqual(jobs.map(job=>job.jobId),['microsoft-net-developer','mern-stack-developer','azure-cloud-administrator-level-3'])
 assert.ok(jobs.every(job=>job.sourceDetailComplete&&job.country==='India'&&job.sourceNativeCountry===null))
 assert.ok(jobs.slice(0,2).every(job=>job.sourceCountryInferredFromOffice===true&&job.sourceCountryInferredFromCity===false))
 assert.ok(jobs.slice(0,2).every(job=>job.sourceCountryEvidence.kind==='native-workplace-matched-employer-office'&&job.sourceCountryEvidence.office.sourceUrl===policy))
 const role=jobs[2]
 assert.equal(role.location,'Mumbai');assert.equal(role.city,'Mumbai')
 assert.equal(role.sourceCountryInferredFromCity,true);assert.equal(role.sourceCountryInferredFromOffice,false)
 assert.equal(role.sourceCountryEvidence.kind,'reviewed-native-workplace-geography')
 assert.equal(role.sourceCountryEvidence.office,undefined)
 assert.equal(role.sourceCountryEvidence.geography.country,'India')
 assert.equal(role.sourceCountryEvidence.geography.sourceUrl,'https://mumbaicity.gov.in/en/tourism/how-to-reach/')
 assert.equal(audit.observedListingCount,3);assert.equal(audit.candidateDetails,3)
 assert.deepEqual(audit.failures,[])
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(audit.nativeOpeningInventory.length,3)
})

test('G7 CR only qualifies a complete configured inventory after every native country is established',async()=>{
 const io=replay((body,url)=>url===mumbai?body.replace('Location: Mumbai','Location: Mumbai, India'):body)
 const jobs=await collect(io),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,3);assert.deepEqual(audit.failures,[])
 assert.equal(jobs.at(-1).sourceNativeCountry,'India')
 assert.equal(jobs.at(-1).sourceCountryInferredFromOffice,false)
 assert.equal(jobs.at(-1).sourceCountryInferredFromCity,false)
 assert.equal(audit.sourceScopeComplete,true);assert.equal(audit.finalCensusAfterClosingDetails,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.applicationValidationQualified,false)
})

for(const location of ['Mumbai, United Kingdom','Mumbai, Remote','Remote','Unrecognized city'])
 test('G7 CR geography inference does not override a different or qualified native workplace: '+location,async()=>{
  const io=replay((body,url)=>url===mumbai?body.replace('Location: Mumbai','Location: '+location):body)
  await assert.rejects(collect(io),/native role workplace|country qualifier/)
 })

test('G7 CR country inference requires the visible role workplace rather than text elsewhere in the page',async()=>{
 const io=replay((body,url)=>url===mumbai?body.replace('Location: Mumbai','Location: Remote').replace('</body>','<p>Mumbai client offices</p></body>'):body)
 await assert.rejects(collect(io),/native role workplace|country qualifier/)
})

test('G7 CR final listing and sitemap census follows all closing role reads',async()=>{
 const io=replay();await collect(io)
 assert.deepEqual(io.calls.slice(-2),[board,sitemap])
 assert.equal(io.calls.length,18)
 assert.equal(io.calls.filter(url=>url===board).length,3)
 assert.ok(io.calls.findLastIndex(url=>url.includes('/job-details/'))<io.calls.lastIndexOf(board))
})

test('G7 CR final census changes do not produce a complete or partial success',async()=>{
 const io=replay((body,url,ordinal)=>url===board&&ordinal===2?body.replace('Microsoft .NET Developer','Changed role title'):body)
 await assert.rejects(collect(io),/final.*census|final.*inventory/i)
})

test('G7 CR result caps retain an explicit unresolved row instead of reporting complete inventory',async()=>{
 const jobs=await collect(replay(),{maxJobs:1})
 assert.equal(jobs.length,1);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(jobs.nativeCollectionEvidence.failures.some(row=>row.id==='mern-stack-developer'&&row.reason==='caller-result-cap'))
})

for(const [name,edit]of[
 ['missing native registered office country',body=>body.replace('Bangalore, Karnataka, India, PIN- 560001','Bangalore, Karnataka, PIN- 560001')],
 ['conflicting country beside the registered city',body=>body.replace('Bangalore, Karnataka, India, PIN- 560001','Bangalore, Karnataka, United Kingdom, PIN- 560001')],
 ['hidden registered office proof',body=>body.replace('<p class="wp-block-paragraph">Registered Address:','<p hidden class="wp-block-paragraph">Registered Address:')],
])test('G7 CR rejects '+name,async()=>{
 const io=replay((body,url)=>url===policy?edit(body):body)
 await assert.rejects(collect(io),/registered.*office|office.*country/i)
})

for(const addition of ['<a href="'+board+'page/2/" rel="next">Next jobs</a>','<button onclick="loadOtherJobs()">Load more jobs</button>'])
 test('G7 CR does not silently ignore new listing navigation '+addition,async()=>{
  const io=replay((body,url)=>url===board?body.replace('</body>',addition+'</body>'):body)
  await assert.rejects(collect(io),/navigation|pagination/i)
 })

test('G7 CR production transport starts at the current declared homepage and never probes the retired denied deployment',async(t)=>{
 const io=replay();t.mock.method(globalThis,'fetch',io.fetchImpl)
 const jobs=await run({fetchImpl:io.fetchImpl,now,requestIntervalMs:0})
 assert.equal(jobs.length,3);assert.equal(io.calls[0],home)
 assert.equal(io.calls.length,18)
 assert.ok(!io.calls.some(url=>url.includes('g7cr-site-dev-update')))
 assert.equal(jobs.nativeCollectionEvidence.retainedResponses.length,18)
})

test('G7 CR production HTTP denial is preserved and stops without a fallback request',async(t)=>{
 const calls=[]
 const fetchImpl=async(url)=>{
  calls.push(url)
  return Object.defineProperty(new Response('Too many requests',{status:429}),'url',{value:url})
 };t.mock.method(globalThis,'fetch',fetchImpl)
 await assert.rejects(run({requestIntervalMs:0,fetchImpl}),error=>error.httpStatus===429&&error.failureKind==='blocked_or_access_denied')
 assert.deepEqual(calls,[home])
})

test('G7 CR production transport rejects a redirected foreign response identity',async(t)=>{
 const calls=[]
 const fetchImpl=async(url)=>{
  calls.push(url)
  return Object.defineProperty(new Response('Unrelated page',{status:200}),'url',{value:'https://unrelated.invalid/'})
 };t.mock.method(globalThis,'fetch',fetchImpl)
 await assert.rejects(run({requestIntervalMs:0,fetchImpl}),/response URL/)
 assert.deepEqual(calls,[home])
})

test('G7 CR honors caller cancellation before any network read',async(t)=>{
 const controller=new AbortController();controller.abort(Error('Caller stopped work'))
 let calls=0
 const fetchImpl=async()=>{calls++;throw Error('Must not request')};t.mock.method(globalThis,'fetch',fetchImpl)
 await assert.rejects(run({signal:controller.signal,fetchImpl}),/Caller stopped work/)
 assert.equal(calls,0)
})
