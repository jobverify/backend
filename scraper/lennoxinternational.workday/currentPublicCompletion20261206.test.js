import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {profile} from './nativeContract20261111.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const retained=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-full-20261206.json.gz',import.meta.url))))
const replay=async mutate=>{
 let cursor=0
 const jobs=await run({fetchImpl:async url=>{
  const packet=retained.responses[cursor++]
  assert.ok(packet,'unexpected request')
  assert.equal(url,packet.url)
  let text=Buffer.from(packet.rawBodyBase64,'base64').toString('utf8')
  text=mutate?.(text,url,cursor)??text
  const response=new Response(text,{status:packet.status,headers:packet.headers})
  Object.defineProperty(response,'url',{value:packet.finalUrl})
  return response
 }})
 return{jobs,reads:cursor}
}

test('current declared sole India facet and every native role close a complete public India inventory',async()=>{
 const{jobs,reads}=await replay()
 assert.equal(reads,66)
 assert.equal(jobs.length,25)
 const evidence=readInventoryEvidence(jobs)
 assert.equal(evidence.status,'complete-inventory')
 assert.equal(evidence.listingComplete,true)
 assert.equal(evidence.lifecycleCleanupAllowed,true)
 assert.equal(evidence.reportedTotal,25)
 assert.equal(evidence.indiaFacetCount,25)
 assert.equal(jobs.sourceAudit.sourceScopeComplete,true)
 assert.equal(jobs.sourceAudit.unknownCountryCount,0)
 assert.deepEqual(jobs.sourceAudit.listing.publicScope.indiaLocations,[{value:'13228--Chennai',label:'India-Chennai'}])
 assert.equal(jobs.every(job=>job.sourceListingComplete&&job.sourceScopeComplete&&job.fullSourceDetailQualified),true)
 assert.equal(jobs.every(job=>job.legalEmployer===null),true)
 assert.equal(jobs.sourceAudit.legalEmployerVerified,false)
 assert.deepEqual(jobs.sourceAudit.remainingProofs,[])
})

const changeLocation=(text,extra)=>text.replace(/(<select\b[^>]*name="searchLocation"[^>]*>)/,(_,open)=>open+extra)
test('a newly declared second India location cannot qualify the old Chennai-only collection as complete',async()=>{
 await assert.rejects(replay((text,url)=>url===profile.frameURL?changeLocation(text,'<option value="13228--Bengaluru">India-Bengaluru</option>'):text),/India.*(?:facet|location)|(?:facet|location).*India/i)
})
test('an additional selected category filter cannot qualify the complete public India inventory',async()=>{
 await assert.rejects(replay((text,url)=>url===profile.frameURL?text.replace(/(name="searchKeyword"[^>]*value=")"/,'$1security"'):text),/filter|keyword|scope/i)
})
test('closing India location declarations must match the full opening scope',async()=>{
 let seen=0
 await assert.rejects(replay((text,url)=>url===profile.frameURL&&++seen===2?changeLocation(text,'<option value="13228--Bengaluru">India-Bengaluru</option>'):text),/India.*(?:facet|location)|(?:facet|location).*India/i)
})
for(const [label,markup] of [
 ['anchor','<a href="https://www.lennox.com/jobs/other">Other openings</a>'],
 ['onclick','<button onclick="window.open(\'https://example.com/jobs\')">View jobs</button>'],
 ['active iframe','<iframe src="https://example.com/jobs"></iframe>'],
 ['srcdoc iframe','<iframe srcdoc="&lt;a href=&quot;https://example.com/jobs&quot;&gt;View jobs&lt;/a&gt;"></iframe>'],
])test('new corporate recruitment '+label+' prevents completeness',async()=>{
 await assert.rejects(replay((text,url)=>url===profile.corporateURLs[0]?text.replace('</body>',markup+'</body>'):text),/handoff|navigation|frame|inventory/i)
})

for(const [label,markup] of [
 ['onclick','<button onclick="window.open(\'https://example.com/jobs\')">View jobs</button>'],
 ['active iframe','<iframe src="https://example.com/jobs"></iframe>'],
 ['srcdoc iframe','<iframe srcdoc="&lt;a href=&quot;https://example.com/jobs&quot;&gt;View jobs&lt;/a&gt;"></iframe>'],
])test('new native listing recruitment '+label+' prevents completeness',async()=>{
 await assert.rejects(replay((text,url)=>url===profile.frameURL?text.replace('</body>',markup+'</body>'):text),/handoff|navigation|frame|inventory/i)
})
