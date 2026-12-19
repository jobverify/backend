import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-inventory-20261206.json.gz',import.meta.url))))
const [careers,contact,referral]=fixture.responses
const replay=async(transform=body=>body)=>{
 const calls=[],counts=new Map()
 const jobs=await run({now:()=>fixture.observedAt,fetchText:async url=>{
  calls.push(url);const count=(counts.get(url)||0)+1;counts.set(url,count)
  const row=fixture.responses.find(r=>r.requestedUrl===url);assert.ok(row,'Only retained declared pages may be read: '+url)
  return transform(row.body,url,count)
 }})
 return {jobs,calls}
}
test('CIMCON reconciles its one US vacancy against the current role address, contact country and referral declaration',async()=>{
 const {jobs,calls}=await replay()
 assert.deepEqual(calls,[careers,contact,referral,careers,contact,referral].map(r=>r.requestedUrl))
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).status,'verified-empty')
 assert.equal(jobs.nativeCollectionEvidence.nativePublicRecordCount,1)
 assert.equal(jobs.nativeCollectionEvidence.countryCounts.US,1)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 verifyCurrentRegisteredCompletion(jobs,'cimcon',fixture.observedAt,0)
})
test('CIMCON does not guess a country from a city name without the matching current contact address',async()=>{
 await assert.rejects(replay((body,url)=>url===contact.requestedUrl?body.replace('01886, USA','01886'):body),/country|address/)
})
test('CIMCON requires the vacancy-owned address to match the publisher office evidence',async()=>{
 await assert.rejects(replay((body,url)=>url===careers.requestedUrl?body.replace('Westford, MA 01886','Another Place, XX 12345'):body),/address/)
})
test('CIMCON cannot certify zero when a second opening appears',async()=>{
 await assert.rejects(replay((body,url)=>url===careers.requestedUrl?body.replace('<p>Send resume to:', '<p><strong>Engineer</strong> (work in Westford, MA)</p><p>Send resume to:'):body),/opening|inventory/)
})
test('CIMCON requires the complete current role requirements',async()=>{
 await assert.rejects(replay((body,url)=>url===careers.requestedUrl?body.replace('Requires Bachelor+12 months relevant experience.',''):body),/criteria/)
})
test('CIMCON requires the declared referral channel to reconcile to the same vacancy',async()=>{
 await assert.rejects(replay((body,url)=>url===referral.requestedUrl?body.replace('Software Developer, Systems Software','Another Role'):body),/referral/)
})
test('CIMCON refuses completeness when the closing opening changes',async()=>{
 await assert.rejects(replay((body,url,count)=>url===careers.requestedUrl&&count===2?body.replace('12 months using Oracle','24 months using Oracle'):body),/closing/)
})
test('CIMCON refuses an additional public recruitment channel',async()=>{
 await assert.rejects(replay((body,url)=>url===careers.requestedUrl?body.replace('</body>','<a href="https://cimcon.com/jobs/">More jobs</a></body>'):body),/channel/)
})
test('CIMCON stops on a denied proof page without a closing read',async()=>{
 const calls=[]
 await assert.rejects(run({fetchText:async url=>{
  calls.push(url);if(url===contact.requestedUrl)throw Object.assign(Error('HTTP 403'),{status:403,abortRetries:true})
  return careers.body
 }}),error=>error.status===403)
 assert.deepEqual(calls,[careers.requestedUrl,contact.requestedUrl])
})
