import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run,PROVIDER_METADATA} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-native-empty-20261206.json.gz',import.meta.url))))
const [page,career,config,plugin,sdk]=fixture.responses
const replay=async(transform=body=>body)=>{
 const calls=[],counts=new Map()
 const jobs=await run({now:()=>new Date(fixture.observedAt),requestIntervalMs:0,maxRequests:10,fetchText:async url=>{
  calls.push(url);const count=(counts.get(url)||0)+1;counts.set(url,count)
  const row=fixture.responses.find(r=>r.requestedURL===url)
  assert.ok(row,'Only current declared public resources may be read: '+url)
  return transform(row.body,url,count)
 }})
 return {jobs,calls}
}
const pageChange=mutate=>(body,url,count)=>url===page.requestedURL?mutate(body,count):body

test('current Frontegg complete public empty contract requires page and declared clients twice',async()=>{
 const {jobs,calls}=await replay(),evidence=readInventoryEvidence(jobs)
 assert.deepEqual(calls,[page,career,config,plugin,sdk,page,career,config,plugin,sdk].map(r=>r.requestedURL))
 assert.equal(jobs.length,0);assert.equal(evidence.status,'verified-empty');assert.equal(evidence.reportedTotal,0)
 assert.equal(evidence.listingComplete,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.declaration.sdkActivationNodes,0)
 assert.equal(jobs.nativeCollectionEvidence.declaration.strayArrayText,'Array')
 assert.notEqual(PROVIDER_METADATA.countryFilter,'Israel')
})

test('Frontegg current zero survives registered metadata and actual runner completion diagnostics',async()=>{
 const {jobs}=await replay();verifyCurrentRegisteredCompletion(jobs,'frontegg',fixture.observedAt,0)
})

test('a different publisher cannot use Frontegg empty text',async()=>{
 await assert.rejects(replay(pageChange(body=>body.replace('property="og:site_name" content="Frontegg"','property="og:site_name" content="Another employer"'))),/publisher identity/)
})

test('an inactive openings section does not establish empty inventory',async()=>{
 await assert.rejects(replay(pageChange(body=>body.replace('id="positions"','id="positions" hidden'))),/active unconditional empty/)
})

test('an unresolved conditional openings section cannot qualify',async()=>{
 await assert.rejects(replay(pageChange(body=>body.replace('id="positions"','id="positions" v-if="loaded"'))),/active unconditional empty/)
})

test('a current India role invalidates the empty contract and cannot inherit Israel',async()=>{
 await assert.rejects(replay(pageChange(body=>body.replace('</main>','<a href="/careers/co/india/AA.123/engineer/all">Engineer, India</a></main>'))),/additional current recruitment channel|current vacancy/)
})

test('a declared Comeet careers widget requires its inventory rather than the SSR empty phrase',async()=>{
 await assert.rejects(replay(pageChange(body=>body.replace('</body>','<script type="comeet-careers" data-company-name="Frontegg"></script></body>'))),/SDK activation/)
})

test('a widget under a hidden ancestor still participates in document.scripts',async()=>{
 await assert.rejects(replay(pageChange(body=>body.replace('</body>','<div hidden><script type="comeet-careers" data-company-name="Frontegg"></script></div></body>'))),/SDK activation/)
})

test('an active iframe anywhere in the document cannot inherit the complete empty proof',async()=>{
 await assert.rejects(replay(pageChange(body=>body.replace('</body>','<iframe src="https://www.comeet.co/jobs/frontegg/77.009/"></iframe></body>'))),/additional current recruitment channel: iframe/)
})

test('new pagination or filtering inside current openings invalidates completeness',async()=>{
 await assert.rejects(replay(pageChange(body=>body.replace('Array<div class="comeet-outer-wrapper">','<a href="?page=2">Next</a>Array<div class="comeet-outer-wrapper">'))),/active unconditional empty|additional current recruitment channel/)
})

test('a changed current SDK loading program cannot inherit the no-lazy-inventory proof',async()=>{
 await assert.rejects(replay((body,url)=>url===sdk.requestedURL?body+'\nfetch("/positions");':body),/reviewed current program contract/)
})

test('an added inline inventory loader needs current review',async()=>{
 await assert.rejects(replay(pageChange(body=>body.replace('</body>','<script>fetch("/positions");</script></body>'))),/inline program contract/)
})

test('an additional declared inventory client cannot be ignored',async()=>{
 await assert.rejects(replay(pageChange(body=>body.replace('</body>','<script src="/jobs.js"></script></body>'))),/additional current program/)
})

test('a changed empty state during closing read refuses completion',async()=>{
 await assert.rejects(replay(pageChange((body,count)=>count===2?body.replace("We don't have any open positions at this time. Please visit again soon.",'Loading positions...'):body)),/active unconditional empty/)
})

test('a current client denial aborts without more public reads',async()=>{
 const calls=[]
 await assert.rejects(run({requestIntervalMs:0,fetchText:async url=>{
  calls.push(url)
  if(url===career.requestedURL)throw Object.assign(Error('HTTP429 retained denial'),{status:429})
  assert.equal(url,page.requestedURL);return page.body
 }}),error=>error.status===429)
 assert.deepEqual(calls,[page.requestedURL,career.requestedURL])
})
