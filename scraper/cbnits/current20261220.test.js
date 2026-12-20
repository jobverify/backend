import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,CAREERS_URL} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current20261220.json.gz',import.meta.url))))
const documents=fixture.packets.map(p=>Buffer.from(p.bodyBase64,'base64').toString('utf8'))
const urls=fixture.packets.map(p=>p.url),clock=()=> '2026-12-20T00:00:00.000Z'
const execute=async(change=()=>{},options={})=>{
 const requested=[]
 const fetchText=async url=>{
  const at=requested.length;requested.push(url)
  assert.equal(url,urls[at%4],'Only declared current route/helper/page1 requests')
  return change(documents[at%4],at)??documents[at%4]
 }
 return {jobs:await run({fetchText,now:clock,...options}),requested}
}

test('genuine current paginated publisher is discovery only, retaining all eight reconciled originals',async()=>{
 const {jobs,requested}=await execute()
 assert.deepEqual(requested,[...urls,...urls]);assert.equal(jobs.length,0)
 const inventory=readInventoryEvidence(jobs)
 assert.equal(inventory.status,'discovery-only');assert.equal(inventory.listingComplete,false)
 assert.equal(inventory.reportedTotal,null);assert.equal(inventory.indiaFacetCount,null)
 assert.equal(inventory.lifecycleCleanupAllowed,false)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.browserEquivalent,false)
 assert.equal(jobs.nativeCollectionEvidence.requests.length,8)
 for(const [at,row] of jobs.nativeCollectionEvidence.requests.entries())assert.equal(row.raw,documents[at%4])
})

for(const [name,index,mutation] of [
 ['changed active route data binding',1,s=>s.replace('t(c);','t([]);')],
 ['inert/comment-wrapped route',1,s=>'/*'+s+'*/'],
 ['changed anonymous API helper to authenticated read',2,s=>s.replace('a.Z.get("".concat(c,"/").concat(e),{timeout:3e3})','a.Z.get("".concat(c,"/").concat(e),{headers:{Authorization:"Bearer bad"},timeout:3e3})')],
 ['changed API account origin',2,s=>s.replace('https://api.cbnits.com/api/v1','https://foreign.invalid/api/v1')],
 ['hidden extra active route program',0,s=>s.replace('</body>','<script hidden>window.location="https://foreign.invalid"</script></body>')],
 ['new CSS hiding listings',0,s=>s.replace('</head>','<style>#open-positions{display:none}</style></head>')],
 ['changed inline next route state',0,s=>s.replace('"page":"/career"','"page":"/contact"')],
 ['new arbitrary native data properties',3,()=>'{"success":true,"data":[],"unreviewed":true}'],
 ['API error masked as empty',3,()=>'{"success":false,"data":[]}'],
 ['future real native records',3,()=>'{"success":true,"data":[{"_id":"future-role","careerTitle":"Engineer","careerLocation":"India"}]}'],
 ['changed closing API',7,()=>'{"success":false,"data":[]}'],
 ['changed closing HTML',4,s=>s.replace('Current Openings','Other Openings')],
 ['changed closing route',5,s=>s+';window.location="/other";'],
 ['changed closing helper',6,s=>s+';void 0;'],
])test(name+' holds current acquisition',async()=>{
 let changed=false
 await assert.rejects(execute((source,at)=>{if(at!==index)return;const value=mutation(source);assert.notEqual(value,source);changed=true;return value}),/CBNITS (?:current|verified first-party careers shell)/)
 assert.equal(changed,true)
})

for(const reason of [Object.freeze({kind:'opaque-caller'}),null,0])test('exact caller reason remains owned during current acquisition '+String(reason),async()=>{
 const controller=new AbortController();let reads=0
 await assert.rejects(run({signal:controller.signal,now:clock,fetchText:async()=>{const at=reads++;if(at===3)controller.abort(reason);return documents[at%4]}}),e=>Object.is(e,reason))
 assert.equal(reads,4)
})

test('legacy current-route helper stays separate from this publishing profile',async()=>{
 const shell='<title>CBNITS Agentic AI, Cybersecurity & Intelligent Enterprise Solutions</title><script type="module" src="/assets/index-legacy.js"></script><div id="root"></div>'
 const bundle='const a="https://api.cbnits.com";const b="getAllCareerPost Join The CBNITS Team Current career opportunities at CBNITS";const c={path:"/career"};'
 const requested=[]
 const jobs=await run({now:clock,fetchText:async url=>{requested.push(url);return url===CAREERS_URL?shell:bundle}})
 assert.equal(jobs.length,0);assert.equal(requested.length,2)
 assert.equal(readInventoryEvidence(jobs).reason,'verified-careers-view-does-not-publish-the-fetched-legacy-api-records')
})

test('an equivalent JSON formatting change retains empty first-page semantics without zero authority',async()=>{
 const {jobs}=await execute((source,at)=>at%4===3?' { "data" : [ ], "success" : true }\n':source)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})

test('changed closing program retains the exact failed raw originals',async()=>{
 let error
 try{await execute((source,at)=>at===5?source+';void 0;':source)}catch(value){error=value}
 assert.equal(error.nativeCollectionEvidence.requests.length,6)
 assert.equal(error.nativeCollectionEvidence.requests[5].raw,documents[1]+';void 0;')
 assert.equal(error.nativeCollectionEvidence.closingMatched,false)
})

for(const reason of [Object.freeze({final:true}),null,0])test('final owned signal cleanup preserves exact caller '+String(reason),async()=>{
 const controller=new AbortController();let count=0
 await assert.rejects(run({signal:controller.signal,now:clock,fetchText:async(url,signal)=>{
  const at=count++;if(at===7)signal.addEventListener('abort',()=>controller.abort(reason),{once:true})
  return documents[at%4]
 }}),error=>Object.is(error,reason))
 assert.equal(count,8)
})

test('monotonic source deadline holds synchronous source work before the next read',async t=>{
 let monotonic=0,count=0;t.mock.method(performance,'now',()=>monotonic)
 await assert.rejects(run({now:clock,fetchText:async()=>{count++;monotonic=180001;return documents[0]}}),{name:'TimeoutError'})
 assert.equal(count,1)
})

for(const status of [301,401,403,429])test('default reader stops HTTP '+status+' before acquiring denied body',async t=>{
 let count=0,bodyReads=0
 t.mock.method(globalThis,'fetch',async url=>{
  count++;const response=new Response('not-read',{status,headers:{'content-type':'text/html'}})
  Object.defineProperty(response,'url',{value:url})
  response.text=()=>{bodyReads++;throw Error('Denied body cannot be acquired')}
  return response
 })
 await assert.rejects(run(),error=>error.status===status||error.httpStatus===status)
 assert.equal(count,1);assert.equal(bodyReads,0)
})
