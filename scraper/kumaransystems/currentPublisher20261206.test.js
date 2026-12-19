import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const load=name=>JSON.parse(gunzipSync(readFileSync(new URL('./test-data/'+name,import.meta.url))))
const current=load('current-publisher-20261206.json.gz'),prior=load('current-publisher-20261129.json.gz')
const official='https://kumaran.com/careers/',board='https://careers.kumaran.com/jobs/Careers'
const component='https://kumaran.com/_astro/Careers.j26F8CzW.js'
const embed='https://static.zohocdn.com/recruit/embed_careers_site/javascript/v1.1/embed_jobs.js'
async function prefix(change=()=>{}){
 const calls=[],stop=Error('Uncaptured native portal boundary; no inventory synthesized')
 let error
 try{await run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  calls.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  if(url===board)throw stop
  const p=structuredClone(current.packets.find(row=>row.url===url));assert.ok(p,'only retained current publisher reads')
  change(p)
  return Object.defineProperty(new Response(p.body,{status:p.status,headers:p.headers}),'url',{value:p.responseURL})
 }})}catch(e){error=e}
 return{calls,error,stop}
}

test('current Kumaran original retains the complete Careers mount and widget programs across publisher marketing changes',()=>{
 for(const p of current.packets){assert.equal(createHash('sha256').update(p.body).digest('hex'),p.bodySHA256);assert.equal(Buffer.byteLength(p.body),p.bodyBytes)}
 const island=html=>readNativeDocument(html).nodes(n=>n.tag==='astro-island'&&n.attrs['component-url']==='/_astro/Careers.j26F8CzW.js')[0]
 assert.deepEqual(island(current.packets[0].body),island(prior.packets[0].body))
 assert.equal(current.packets.find(p=>p.url===component).bodySHA256,'cb2af185ceb139efa158d3a07dca9c7ac52eb1b9c4ce7a45cddd62af33f8d789')
 assert.equal(current.packets.find(p=>p.url===embed).bodySHA256,'854825e083f61b7d9e413473a57be237bc6d54b615b4317ac9f754e596696c5f')
 assert.match(current.packets[0].body,/k-portal-bot\.kumaran\.ai\/widget-loader\.js/)
})

test('current exact Kumaran publisher reaches the native portal with unchanged career contract',async()=>{
 const result=await prefix();assert.equal(result.error,result.stop)
 assert.deepEqual(result.calls,[official,component,embed,board])
})

for(const[name,edit]of[
 ['future stylesheet',p=>{if(p.url===official)p.body=p.body.replace('about-us.DUdkZ4SE.css','about-us.future.css')}],
 ['foreign chatbot script',p=>{if(p.url===official)p.body=p.body.replace('https://k-portal-bot.kumaran.ai/widget-loader.js','https://foreign.invalid/widget-loader.js')}],
 ['changed employer',p=>{if(p.url===official)p.body=p.body.replace('Jobs at Kumaran Systems Pvt Ltd','Jobs at Unreviewed Employer')}],
 ['changed Careers program',p=>{if(p.url===component)p.body+=';unreviewedProgram()'}],
 ['changed Zoho loader',p=>{if(p.url===embed)p.body+=';unreviewedProgram()'}],
])test('current Kumaran rejects '+name+' before native enumeration',async()=>{
 const result=await prefix(edit);assert.match(result.error.message,/tuple changed|widget program changed/)
 assert.ok(!result.calls.includes(board))
})

const full=load('current-native-20261206.json.gz')
const rss=load('declared-rss-current-20261206.json.gz')
async function currentInventory(change=()=>{}){
 const visits=new Map(),calls=[]
 const jobs=await run({requestIntervalMs:0,now:full.capturedAt,fetchImpl:async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const visit=visits.get(url)??0;visits.set(url,visit+1);calls.push(url)
  const p=structuredClone(url===rss.url?rss:full.packets.filter(row=>row.url===url)[visit]);assert.ok(p,'only complete captured current originals')
  change(p,visit)
  return Object.defineProperty(new Response(p.body,{status:p.status,headers:p.headers}),'url',{value:p.responseURL})
 }})
 return{jobs,calls}
}

test('current Kumaran originals and declared RSS reconcile49 full India roles and complete configured69-row census',async()=>{
 const{jobs,calls}=await currentInventory(),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,49);assert.equal(calls.length,128)
 assert.equal(audit.rawNativeOpeningInventory.data.length,69);assert.equal(audit.rawNativeClosingInventory.data.length,69)
 assert.deepEqual(audit.heldRecords,[])
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory');assert.equal(readInventoryEvidence(jobs).listingComplete,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(audit.companyInventoryComplete,false);assert.equal(audit.browserEquivalenceComplete,false)
 assert.ok(jobs.every(j=>j.country==='India'&&j.sourceDetailComplete&&j.sourceClosingQualified&&j.sourceScopeComplete===true&&j.lifecycleCleanupAllowed===true))
})

test('current Kumaran cannot substitute an older individually reviewed publisher at the closing boundary',async()=>{
 await assert.rejects(currentInventory((p,visit)=>{if(p.url===official&&visit===1)p.body=prior.packets[0].body}),/publisher tuple changed.*closing/)
})
