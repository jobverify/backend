import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-declarations-20261206.json.gz',import.meta.url))))
const CLIENT='https://jobs.kbr.com/jobs-data.js?v=20261124a',WIDGET='https://apply.workable.com/api/v1/widget/accounts/kbr-16',BOARD='https://jobs.kbr.com/jobs.html'
const provider=getScraperCatalog().find(row=>row.source==='kbr')
async function replay(change=()=>{}){
 const calls=[],counts=new Map();let harnessError
 const fetchImpl=async(url,init)=>{
  try{
   const n=counts.get(url)??0;counts.set(url,n+1);assert.ok(n<2,'No request retry or extra acquisition')
   const receipt=fixture.responses.find(row=>row.url===url);assert.ok(receipt,'Uncaptured request '+url)
   assert.equal(init?.method??'GET','GET')
   const bytes=Buffer.from(receipt.rawBodyBase64,'base64');assert.equal(createHash('sha256').update(bytes).digest('hex'),receipt.sha256)
   const packet={url,n,body:bytes.toString('utf8')};change(packet);calls.push(url)
   return Object.defineProperties(new Response(packet.body,{status:receipt.status,headers:receipt.headers}),{url:{value:receipt.finalUrl},redirected:{value:receipt.redirected}})
  }catch(error){harnessError=error;throw error}
 }
 try{
  const jobs=await createCatalogScraper(provider).run({fetchImpl,now:()=>fixture.capturedAt})
  if(harnessError)throw harnessError
  return{jobs,calls}
 }catch(error){if(harnessError)throw harnessError;throw error}
}

test('registered KBR follows the currently declared own client and kbr-16 account while retaining native criteria and scope holds',async()=>{
 const {jobs,calls}=await replay()
 assert.ok(jobs.length>0);assert.equal(calls.length,16)
 assert.equal(calls.filter(url=>url===CLIENT).length,2);assert.equal(calls.filter(url=>url===WIDGET).length,2)
 assert.equal(calls.includes('https://apply.workable.com/api/v1/widget/accounts/kbr'),false)
 assert.ok(jobs.every(job=>job.country==='India'&&job.sourceClosingReconciled&&job.sourceDetailComplete===false&&job.sourceScopeComplete===false))
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(jobs.nativeCollectionEvidence.observations[0].companion.name,'KBR')
})

for(const [name,change,expected]of [
 ['foreign client authority',p=>{if(p.url===BOARD)p.body=p.body.replace('jobs-data.js?v=20261124a','https://other.example/jobs-data.js?v=20261124a')},/client|declares/i],
 ['changed current companion account',p=>{if(p.url===CLIENT)p.body=p.body.replace('accounts/kbr-16','accounts/other')},/client|program/i],
 ['changed closing client programme',p=>{if(p.url===CLIENT&&p.n===1)p.body+='\nwindow.unreviewed=true;'},/client|program/i],
 ['foreign snapshot declaration',p=>{if(p.url===BOARD)p.body=p.body.replace("const JOBS_DATA_URL = 'data/kbr-jobs.json'","const JOBS_DATA_URL = 'https://other.example/jobs.json'")},/feed|declares/i],
 ['conflicting reviewed inline and external companion declarations',p=>{if(p.url===BOARD)p.body=p.body.replace("const JOBS_DATA_URL = 'data/kbr-jobs.json';","const JOBS_DATA_URL = 'data/kbr-jobs.json';\nconst WORKABLE_WIDGET_URL = 'https://apply.workable.com/api/v1/widget/accounts/kbr';")},/ambiguous|companion/i],
 ['mismatched native employer',p=>{if(p.url===WIDGET)p.body=p.body.replace('"name":"KBR"','"name":"Unrelated"').replace('"name": "KBR"','"name": "Unrelated"')},/employer/i],
])test('KBR current declaration retains a hold for '+name,async()=>{
 let changed=false
 await assert.rejects(replay(packet=>{const before=packet.body;change(packet);if(before!==packet.body)changed=true}),expected)
 assert.equal(changed,true,'Mutation reaches the genuine current declaration')
})
