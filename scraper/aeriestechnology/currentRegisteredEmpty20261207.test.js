import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {analyzePublishableJobs} from '../../scraper-support/utils/publishableJobMetrics.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-empty-registered-20261207.json.gz',import.meta.url))))
const normalize=value=>JSON.parse(JSON.stringify(value))
test('registered source exactly replays both genuinely observed authority rounds and every serialized output field',async()=>{
 const RealDate=globalThis.Date,originalFetch=globalThis.fetch
 let index=0
 globalThis.Date=class SourceDate extends RealDate{constructor(...args){super(...(args.length?args:[fixture.sourceClock]))}}
 globalThis.fetch=async(url,init)=>{
  const row=fixture.responses[index++];assert.ok(row,'No requests beyond the complete captured public flow')
  assert.equal(String(url),row.requestedUrl);assert.equal(init.method,row.method)
  assert.equal(init.body??null,row.requestBody);assert.equal(init.redirect,row.redirect);assert.equal(init.credentials,row.credentials)
  assert.deepEqual(Object.fromEntries([...new Headers(init.headers)].sort(([a],[b])=>a.localeCompare(b))),row.requestHeaders)
  const bytes=Buffer.from(row.bodyBase64,'base64')
  assert.equal(bytes.length,row.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha256)
  return Object.defineProperty(new Response(bytes,{status:row.status,headers:row.headers}),'url',{value:row.url})
 }
 try{
  const jobs=await createCatalogScraper(getScraperCatalog().find(row=>row.source==='aeriestechnology')).run()
  const outcome=normalize({jobs,inventory:readInventoryEvidence(jobs),sourceObservation:readSourceObservationEvidence(jobs,'aeriestechnology'),
   nativeCollectionEvidence:jobs.nativeCollectionEvidence,lifecycleCleanupForbidden:sourceLifecycleCleanupForbidden(jobs),assessment:analyzePublishableJobs(jobs,{now:fixture.sourceClock})})
  assert.equal(index,12);assert.deepEqual(outcome,fixture.outcome)
  assert.equal(outcome.nativeCollectionEvidence.closingWholeAuthorityTextMatches.board,false)
 }finally{globalThis.Date=RealDate;globalThis.fetch=originalFetch}
})
