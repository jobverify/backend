import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {runNativeInventory} from './native.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-20261206.json.gz',import.meta.url))))
const root='https://algoworks.keka.com/careers/',detail=root+'jobdetails/98905'
const active=root+'api/embedjobs/default/active/c1623220-7738-4bff-ba91-5a9f0bbe01fc'
async function replay(change=()=>{}){
 const visits=new Map(),calls=[]
 const jobs=await runNativeInventory({fetchImpl:async(url,init)=>{
  assert.equal(init.method??'GET','GET')
  const visit=visits.get(url)??0;visits.set(url,visit+1);calls.push(url)
  const packet=structuredClone(fixture.packets.filter(p=>p.url===url)[visit])
  assert.ok(packet,'only a captured URL and visit may be read: '+url+' #'+visit)
  change(packet,visit)
  return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.responseURL})
 }})
 return{jobs,calls}
}

test('current Algoworks original contains one vacancy title and a separate authored H1 within its complete criteria',()=>{
 assert.equal(fixture.failures.length,0);assert.equal(fixture.packets.length,41)
 for(const p of fixture.packets){assert.equal(p.status,200);assert.equal(createHash('sha256').update(p.body).digest('hex'),p.bodySHA256);assert.equal(Buffer.byteLength(p.body),p.bodyBytes)}
 const doc=readNativeDocument(fixture.packets.find(p=>p.url===detail).body)
 assert.deepEqual(doc.nodes(n=>n.tag==='h1').map(n=>doc.text(n)),['Data Engineer','Role: Data Engineer – Business Platforms (Salesforce & Snowflake)'])
 assert.equal(doc.nodes(n=>doc.hasClass(n,'job-description-container')).length,1)
})

test('current complete Algoworks inventory retains the authored H1 and all 33 India roles',async()=>{
 const {jobs,calls}=await replay(),job=jobs.find(j=>j.jobId==='98905')
 assert.equal(jobs.length,33);assert.equal(calls.length,41)
 assert.equal(job.title,'Data Engineer');assert.equal(job.country,'India');assert.equal(job.sourceDetailComplete,true)
 assert.match(job.jobDescription,/Role: Data Engineer – Business Platforms \(Salesforce & Snowflake\)/)
 assert.match(job.jobDescription,/Strong attention to detail when handling production data and bulk updates\. Good$/)
 assert.equal(readInventoryEvidence(jobs).reportedTotal,33)
 assert.equal(readInventoryEvidence(jobs).listingComplete,true)
})

for(const[name,change]of[
 ['different outer vacancy title',html=>html.replace(/(<h1\b[^>]*>)[\s\S]*?(<\/h1>)/i,'$1Different Engineer$2')],
 ['second outer vacancy heading',html=>html.replace('</body>','<h1>Another active vacancy</h1></body>')],
 ['conflicting scalar vacancy ID',html=>html.replace(/(selectedjobid\s*=\s*["'])98905/i,(_,prefix)=>prefix+'99999')],
 ['changed full criteria',html=>html.replace('Business Platforms','Unreconciled Platforms')],
])test('current Algoworks rejects '+name+' while allowing criteria headings',async()=>{
 await assert.rejects(replay(p=>{if(p.url===detail){const before=p.body;p.body=change(before);assert.notEqual(p.body,before)}}),/detail identity or description disagreement for 98905/)
})

test('current Algoworks still rejects changed complete inventory after the authored-heading role is hydrated',async()=>{
 await assert.rejects(replay((p,visit)=>{if(p.url===active&&visit===1){const rows=JSON.parse(p.body);rows.pop();p.body=JSON.stringify(rows)}}),/current full inventory changed/)
})
