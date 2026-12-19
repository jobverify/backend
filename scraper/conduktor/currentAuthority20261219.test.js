import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import test from 'node:test'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-authority-20261219.json.gz',import.meta.url))))
const provider=getScraperCatalog().find(p=>p.source==='conduktor')
async function replay(t,mutate=()=>{},options={}){
 const calls=[],seen=new Map(),fetchImpl=async url=>{const index=seen.get(url)??0;seen.set(url,index+1);calls.push(url);const choices=fixture.packets.filter(p=>p.requestedUrl===url),packet=structuredClone(choices[index]??choices[0]);assert.ok(packet,'Only authored declared URLs '+url);mutate(packet,url,index);const response=new Response(Buffer.from(packet.bodyBase64??'','base64'),{status:packet.status,headers:packet.headers});Object.defineProperty(response,'url',{value:packet.url});return response}
 t.mock.method(globalThis,'fetch',fetchImpl)
 const jobs=await createCatalogScraper(provider).run({...options,fetchImpl,now:()=>fixture.capturedAt})
 return{jobs,calls}
}
test('current authored careers heading and open-roles empty state reconcile without claiming a company zero',async t=>{
 const {jobs,calls}=await replay(t)
 assert.equal(jobs.length,0);assert.equal(calls.length,4)
 assert.equal(jobs.nativeCollectionEvidence.observedRecruitingState,'explicit-no-open-roles')
 assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null)
 assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
})
const edit=(packet,fn)=>{const before=Buffer.from(packet.bodyBase64??'','base64').toString(),after=fn(before);assert.notEqual(after,before);packet.bodyBase64=Buffer.from(after).toString('base64')}
for(const status of[401,403,429])test('current native denial '+status+' is not converted into an empty inventory',async t=>{
 await assert.rejects(replay(t,(packet,url)=>{if(url.endsWith('/open-roles'))packet.status=status}),error=>error.httpStatus===status&&error.abortRetries===true&&error.nativeCollectionEvidence.transport.requests===2)
})
test('hidden authored open-roles navigation cannot supply current employer binding',async t=>{
 await assert.rejects(replay(t,(packet,url)=>{if(url.endsWith('/careers'))edit(packet,html=>html.replace('</head>','<style>a[href="./careers/open-roles"]{display:none!important}</style></head>'))}),/handoff/)
})
test('hidden current empty-state evidence cannot supply an observed recruiting state',async t=>{
 await assert.rejects(replay(t,(packet,url)=>{if(url.endsWith('/open-roles'))edit(packet,html=>html.replace('</head>','<style>h1{display:none!important}</style></head>'))}),/heading/)
})
test('closing publisher drift cannot return the opening observation',async t=>{
 await assert.rejects(replay(t,(packet,url,index)=>{if(index===1&&url.endsWith('/open-roles'))edit(packet,html=>html.replaceAll('No Open Roles Right Now','New positions available'))}),/heading/)
})
test('a current native role contradicting the visible empty state stays unqualified',async t=>{
 await assert.rejects(replay(t,(packet,url)=>{if(url.endsWith('/open-roles'))edit(packet,html=>html.replace('</body>','<a href="https://jobs.lever.co/conduktor/role">Apply</a></body>'))}),/contradict/)
})
test('an opaque frozen caller reason wins against a noncooperative current transport',async()=>{
 const controller=new AbortController(),reason=Object.freeze({caller:'conduktor-native'});let calls=0
 const pending=createCatalogScraper(provider).run({signal:controller.signal,fetchImpl:()=>{calls++;return new Promise(()=>{})}})
 setTimeout(()=>controller.abort(reason),10);await assert.rejects(pending,error=>error===reason);assert.equal(calls,1)
})
