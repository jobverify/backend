import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run,JOBS_API_URL} from './script.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-structured-20261206.json.gz',import.meta.url))))
const packets=new Map(fixture.requests.map(packet=>[packet.url,packet]))
const detailUrl='https://ammachilabs.org/job/field-investigator/'
const timezoneUrl='https://ammachilabs.org/wp-json/'
const transport=(change=(_url,body)=>body)=>async url=>{
  const packet=packets.get(url)
  assert.ok(packet,'Uncaptured public URL '+url)
  const body=change(url,packet.body)
  return {status:packet.status,url:packet.responseUrl,headers:new Headers(packet.headers),text:async()=>body}
}

test('Ammachi reconciles its current local publication clock with the declared site timezone and retains the stale GMT evidence',async()=>{
  let audit
  const jobs=await run({fetchImpl:transport(),onAudit:value=>{audit=value}})
  assert.equal(jobs.length,22)
  assert.equal(audit.nativeApiTotal,23)
  assert.equal(audit.closingReconciled,true)
  const job=jobs.find(value=>value.jobId==='58601')
  assert.equal(job.postingDate,'2026-05-25T23:11:14.000Z')
  assert.equal(job.sourcePostingDateIsExact,false)
  assert.deepEqual(job.nativePublicationEvidence,{
    schemaDatePosted:'2026-05-26T04:41:14+05:30',apiLocalDate:'2026-05-26T04:41:14',apiGmtDate:'2026-05-26T04:41:14',
    gmtAgreement:false,reconciliation:'native-local-clock-and-declared-site-timezone',siteTimezone:{name:'Asia/Kolkata',gmtOffset:5.5},
  })
  assert.match(job.jobDescription,/20000/)
  assert.equal(job.sourceDetailComplete,true)
  assert.equal(job.country,'India')
  assert.equal(job.lifecycleCleanupAllowed,false)
})

for(const [name,change] of [
  ['a different native publication day',(url,body)=>url===detailUrl?body.replace('"datePosted":"2026-05-26T04:41:14+05:30"','"datePosted":"2026-05-27T04:41:14+05:30"'):body],
  ['an impossible local calendar date',(url,body)=>url===detailUrl?body.replace('"datePosted":"2026-05-26T04:41:14+05:30"','"datePosted":"2026-02-30T04:41:14+05:30"'):body],
  ['an offset inconsistent with the declared WordPress timezone',(url,body)=>url===detailUrl?body.replace('"datePosted":"2026-05-26T04:41:14+05:30"','"datePosted":"2026-05-26T04:41:14+07:00"'):body],
  ['an unrelated GMT discrepancy',(url,body)=>url===JOBS_API_URL?JSON.stringify(JSON.parse(body).map(row=>row.id===58601?{...row,date_gmt:'2026-05-25T20:00:00'}:row)):body],
  ['an unverified site timezone',(url,body)=>url===timezoneUrl?JSON.stringify({...JSON.parse(body),timezone_string:'Europe/London',gmt_offset:0}):body],
])test(`Ammachi rejects ${name}`,async()=>{
  await assert.rejects(run({fetchImpl:transport(change)}),/publication|timezone/)
})
