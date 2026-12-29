import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {runBotmindsPublicApi} from './currentPublicApi.js'

const {packets}=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-prefix-20261220.json.gz',import.meta.url))))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const originals=packets.map(packet=>{
 const bytes=Buffer.from(packet.bodyBase64,'base64')
 assert.equal(sha(bytes),packet.sha256)
 return{...packet,body:bytes.toString('utf8')}
})
const hub=originals[0],originalFeed=JSON.parse(originals[4].body)
assert.equal(originalFeed.items.length,6)
assert.equal(originalFeed.items[0].slug,'sales-engineer')

async function prefix(change=()=>{}){
 const feed=structuredClone(originalFeed);change(feed)
 const controller=new AbortController(),boundary=Object.freeze({label:'Deliberate offline stop after feed acceptance; no scope or detail acquisition'})
 const calls=[]
 let error
 try{await runBotmindsPublicApi(hub.body,{signal:controller.signal,fetchImpl:async(url,init)=>{
  calls.push(url)
  assert.equal(init.method??'GET','GET');assert.equal(init.redirect,'manual')
  if(url==='https://www.botminds.ai/'){
   assert.equal(calls.length,5)
   controller.abort(boundary);throw boundary
  }
  const packet=originals[calls.length]
  assert.ok(packet,'No uncaptured read')
  assert.equal(url,packet.url)
  const body=url.endsWith('/api/jobs')?JSON.stringify(feed):packet.body
  return Object.defineProperty(new Response(body,{status:packet.status,headers:packet.headers}),'url',{value:packet.responseURL})
 }})}catch(caught){error=caught}
 return{calls,error,boundary,feed}
}

test('all six genuine current records pass feed validation including the renderer-supported colon headings',async()=>{
 const result=await prefix()
 assert.equal(result.error,result.boundary)
 assert.equal(result.calls.length,5)
 assert.deepEqual(result.feed,originalFeed)
 assert.match(result.feed.items[0].body,/Candidates must be authorized to work in the US/)
 assert.match(result.feed.items[2].body,/We ask for your marks and read them closely/)
})

test('a colon label in a continuing paragraph is not a rendered section heading',async()=>{
 const result=await prefix(feed=>{feed.items[0].body=feed.items[0].body.replace("\n\nWhat you'll do:","\nStill the preceding paragraph.\nWhat you'll do:")})
 assert.match(result.error?.message??'',/full native responsibilities and criteria unavailable/)
 assert.equal(result.calls.length,4)
})

test('a colon label without a following native list is not a rendered section heading',async()=>{
 const result=await prefix(feed=>{feed.items[0].body=feed.items[0].body.replace("What you'll do:\n\n- Work","What you'll do:\n\nWork")})
 assert.match(result.error?.message??'',/full native responsibilities and criteria unavailable/)
 assert.equal(result.calls.length,4)
})

test('missing qualification section remains a contract failure',async()=>{
 const result=await prefix(feed=>{feed.items[0].body=feed.items[0].body.replace('What you bring:','Additional information:')})
 assert.match(result.error?.message??'',/full native responsibilities and criteria unavailable/)
 assert.equal(result.calls.length,4)
})

test('a short heading-only placeholder still fails the full body guard',async()=>{
 const result=await prefix(feed=>{feed.items[0].body="What you'll do:\n- Work\n\nWhat you bring:\n- Experience"})
 assert.match(result.error?.message??'',/full native responsibilities and criteria unavailable/)
 assert.equal(result.calls.length,4)
})

test('the genuine remaining India records continue to accept their Markdown headings',async()=>{
 const result=await prefix(feed=>{feed.items=feed.items.slice(1)})
 assert.equal(result.error,result.boundary)
 assert.equal(result.calls.length,5)
 assert.equal(result.feed.items.length,5)
})

test('duplicate role identity still fails before scope or details',async()=>{
 const result=await prefix(feed=>{feed.items=feed.items.slice(1);feed.items.push(structuredClone(feed.items[0]))})
 assert.match(result.error?.message??'',/missing or duplicate role identity/)
 assert.equal(result.calls.length,4)
})

test('an additional unreviewed eligibility field is not omitted by heading support',async()=>{
 const result=await prefix(feed=>{feed.items=feed.items.slice(1);feed.items[0].mandatoryLicence='Required native certification'})
 assert.match(result.error?.message??'',/missing or duplicate role identity/)
 assert.equal(result.calls.length,4)
})
