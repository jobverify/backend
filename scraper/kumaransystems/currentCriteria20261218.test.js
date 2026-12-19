import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/configured-current-20261206.json.gz',import.meta.url))))
const target='31840000021820136',at='2026-12-18T23:00:00.000Z'
async function replay(suffix=''){
 const visits=new Map()
 return run({requestIntervalMs:0,now:()=>at,fetchImpl:async(url,options)=>{
  assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit')
  const index=visits.get(url)??0;visits.set(url,index+1)
  const packet=structuredClone(fixture.responses.filter(p=>p.requestedUrl===url)[index]);assert.ok(packet,'Only retained original request: '+url)
  if(url.includes('/Job_Openings/'+target+'?')){const data=JSON.parse(packet.body);data.data[0].Job_Description+=suffix;packet.body=JSON.stringify(data)}
  return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
 }})
}

test('Kumaran retains all49 complete original criteria and the supplied collection clock',async()=>{
 const jobs=await replay();assert.equal(jobs.length,49);assert.ok(jobs.every(j=>j.sourceDetailComplete))
 assert.equal(readInventoryEvidence(jobs).verifiedAt,at)
})

for(const[name,suffix]of[
 ['mandatory image','<img src="https://foreign.invalid/requirements.png" alt="Additional mandatory qualifications">'],
 ['SVG criteria','<svg><image href="https://foreign.invalid/requirements.svg" /></svg>'],
 ['CSS background criteria','<p style="background-image:url(https://foreign.invalid/requirements.png);height:600px"></p>'],
 ['escaped CSS image','<p style="background:\\75 rl(https://foreign.invalid/requirements.png)"></p>'],
 ['mandatory PDF','<a href="https://foreign.invalid/mandatory-requirements.pdf">Additional mandatory requirements in attached PDF</a>'],
 ['encoded mandatory PDF','<a href="https://foreign.invalid/mandatory-requirements%2Epdf">Additional mandatory requirements in attached PDF</a>'],
 ['extensionless criteria link','<a href="https://foreign.invalid/mandatory-requirements">Additional mandatory requirements</a>'],
 ['unreviewed criterion attribute','<p data-mandatory-criteria="Additional mandatory certification"></p>'],
 ['hidden frame','<iframe hidden src="https://foreign.invalid/mandatory-requirements"></iframe>'],
])test('Kumaran holds '+name+' and preserves48 healthy siblings and both original details',async()=>{
 const jobs=await replay(suffix),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,48);assert.ok(!jobs.some(j=>j.jobId===target));assert.ok(jobs.every(j=>j.sourceDetailComplete))
 const hold=audit.heldRecords.find(row=>row.jobId===target);assert.ok(hold)
 assert.ok(hold.opening.data[0].Job_Description.endsWith(suffix));assert.ok(hold.closing.data[0].Job_Description.endsWith(suffix))
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
