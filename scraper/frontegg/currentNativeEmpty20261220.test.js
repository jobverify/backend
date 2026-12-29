import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {run} from './script.js'
import {readCurrentFronteggProgram} from './currentNativeEmpty.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-native-empty-20261220.json.gz',import.meta.url))))
const page=fixture.responses[0],sdk=fixture.responses.at(-1)
const replay=async(transform=body=>body)=>{
  const calls=[],counts=new Map()
  const jobs=await run({now:()=>new Date(fixture.observedAt),requestIntervalMs:0,fetchText:async url=>{
    const response=fixture.responses.find(row=>row.url===url)
    assert.ok(response,'Only current literal public resources: '+url)
    calls.push(url);const count=(counts.get(url)??0)+1;counts.set(url,count)
    return transform(response.body,url,count)
  }})
  return {jobs,calls}
}

test('current Comeet SDK qualifies the stable authored Frontegg empty inventory',async t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date(fixture.observedAt)})
  const {jobs,calls}=await replay(),inventory=readInventoryEvidence(jobs)
  assert.deepEqual(calls,[...fixture.responses,...fixture.responses].map(row=>row.url))
  assert.equal(jobs.length,0)
  assert.equal(inventory.status,'verified-empty')
  assert.equal(inventory.listingComplete,true)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
  assert.equal(jobs.nativeCollectionEvidence.declaration.sdkActivationNodes,0)
  verifyCurrentRegisteredCompletion(jobs,'frontegg',fixture.observedAt,0)
})

test('current SDK still activates only the four explicitly declared widget types',()=>{
  const model=readCurrentFronteggProgram(sdk.body,sdk.url)
  assert.deepEqual(model.activation.types,['comeet-applyform','comeet-social','comeet-socialform','comeet-careers'])
  assert.equal(model.activation.implicitInventoryRequest,false)
})

test('the reviewed December 28 Comeet release preserves the configured empty proof when both reads match', async () => {
  const captured = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-sdk-20261228.json.gz', import.meta.url))))
  assert.equal(captured.url, sdk.url)
  const body = Buffer.from(captured.bodyBase64, 'base64').toString('utf8')
  const result = await replay((original, url) => url === sdk.url ? body : original)
  assert.deepEqual(result.calls, [...fixture.responses, ...fixture.responses].map(response => response.url))
  assert.equal(readInventoryEvidence(result.jobs).status, 'verified-empty')
  assert.equal(result.jobs.nativeCollectionEvidence.declaration.sdkActivationNodes, 0)
  assert.equal(result.jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.equal(result.jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  await assert.rejects(replay((original, url, count) => url === sdk.url && count === 2 ? body : original),
    /current public inventory changed during closing reads/)
})

test('unreviewed code appended to the current SDK cannot inherit an empty proof',async()=>{
  await assert.rejects(replay((body,url)=>url===sdk.url?body+';fetch("/positions");':body),/reviewed current program contract changed/)
})

test('current SDK widget under a hidden ancestor invalidates the SSR zero',async()=>{
  await assert.rejects(replay((body,url)=>url===page.url?body.replace('</body>','<div hidden><script type="comeet-careers"></script></div></body>'):body),/SDK activation/)
})

test('current page with a new native role cannot retain the empty classification',async()=>{
  await assert.rejects(replay((body,url)=>url===page.url?body.replace('</main>','<a href="/careers/co/india/AA.123/engineer/all">Engineer, India</a></main>'):body),/additional current recruitment channel|current vacancy/)
})

test('closing page must retain the complete empty state',async()=>{
  await assert.rejects(replay((body,url,count)=>url===page.url&&count===2?body.replace("We don't have any open positions at this time. Please visit again soon.",'Loading positions...'):body),/active unconditional empty/)
})

test('the new SDK cannot qualify another employer with the same empty phrase',async()=>{
  await assert.rejects(replay((body,url)=>url===page.url?body.replace('property="og:site_name" content="Frontegg"','property="og:site_name" content="Another employer"'):body),/publisher identity/)
})
