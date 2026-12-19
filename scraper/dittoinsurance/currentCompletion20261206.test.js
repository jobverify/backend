import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-publisher-20261206.json.gz',import.meta.url))))
const home='https://joinditto.in/',careers='https://careers.joinditto.in/'
const role=careers+'jobs/youtube-marketing-executive-z7xf72'
function replay(edit=(_url,body)=>body){
 const reads=[],counts=new Map()
 return{reads,fetchPage:async(url,{signal}={})=>{
  signal?.throwIfAborted();const index=counts.get(url)||0;counts.set(url,index+1);reads.push(url)
  const packet=fixture.responses.filter(row=>row.requestedUrl===url)[index]
  assert.ok(packet,'Only retained current response '+url+' #'+index)
  return{status:packet.status,url:packet.url,headers:packet.headers,html:edit(url,Buffer.from(packet.bodyBase64,'base64').toString('utf8'),index)}
 }}
}
test('current Ditto fixture retains fifteen independent original responses',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.responses.length,15)
 for(const packet of fixture.responses){const bytes=Buffer.from(packet.bodyBase64,'base64');assert.equal(bytes.length,packet.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.sha256)}
})
test('all three current native roles qualify registered public inventory completion without submitting applications',async()=>{
 const io=replay(),jobs=await run({fetchPage:io.fetchPage})
 assert.equal(jobs.length,3);assert.equal(io.reads.length,15)
 assert.ok(jobs.every(job=>job.country==='India'&&job.sourceDetailComplete===true&&job.sourceListingComplete===true))
 assert.ok(jobs.every(job=>job.nativeCriteriaTextComplete===true&&job.sourceApplicationQualificationComplete===false))
 assert.equal(jobs.nativeCollectionEvidence.applicationsSubmitted,false)
 assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null)
 assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
 const evidence=readInventoryEvidence(jobs)
 assert.equal(evidence.status,'complete-inventory');assert.equal(evidence.reportedTotal,3);assert.equal(evidence.indiaFacetCount,3)
 verifyCurrentRegisteredCompletion(jobs,'dittoinsurance',new Date().toISOString(),3)
})
for(const [name,addition]of[
 ['additional openings anchor','<a href="https://other.invalid/openings">View positions</a>'],
 ['active recruitment button','<button onclick="window.open(\'https://other.invalid/openings\')">View jobs</button>'],
 ['embedded job board','<iframe srcdoc="&lt;p&gt;More jobs&lt;/p&gt;"></iframe>'],
])test('current Ditto refuses completion for '+name,async()=>{
 for(const target of[home,careers]){
  const io=replay((url,body)=>url===target?body.replace('</body>',addition+'</body>'):body)
  await assert.rejects(run({fetchPage:io.fetchPage}),/handoff|frame|executable|inventory/)
 }
})
test('a native vacancy outside counted job rows cannot silently disappear',async()=>{
 const io=replay((url,body)=>url===careers?body.replace('</body>','<a href="'+careers+'jobs/unlisted-role-a1b2c3">Unlisted job</a></body>'):body)
 await assert.rejects(run({fetchPage:io.fetchPage}),/inventory|role|handoff/)
})
test('an additional native form filter cannot qualify the unfiltered inventory',async()=>{
 const io=replay((url,body)=>url===careers?body.replace('</form>','<input name="query" value="engineer"></form>'):body)
 await assert.rejects(run({fetchPage:io.fetchPage}),/filter|inventory/)
})
test('a changed current role description retains partial inventory and forbids cleanup',async()=>{
 const io=replay((url,body,index)=>url===role&&index===1?body.replace('class="rich-text job-description"','class="rich-text job-description" hidden'):body)
 const jobs=await run({fetchPage:io.fetchPage})
 assert.equal(jobs.length,2);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,false)
 assert.ok(jobs.nativeCollectionEvidence.failures.length>0)
})
test('caller cap preserves all evidence and keeps inventory incomplete',async()=>{
 const io=replay(),jobs=await run({fetchPage:io.fetchPage,maxJobs:1})
 assert.equal(jobs.length,1);assert.equal(io.reads.length,15)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,false)
})
test('an access denial stops the current source after its first response',async()=>{
 const reads=[]
 await assert.rejects(run({fetchPage:async url=>{reads.push(url);return{url,status:429,html:'Rate limited'}}}),/unavailable/)
 assert.deepEqual(reads,[home])
})
