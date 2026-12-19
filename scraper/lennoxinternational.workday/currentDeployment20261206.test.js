import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {profile,readShell} from './nativeContract20261111.js'
import {createLennoxTransport} from './transport20261111.js'

const capture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-opening-20261206.json.gz',import.meta.url))))
const text=record=>Buffer.from(record.rawBodyBase64,'base64').toString('utf8')
const shell=text(capture.responses.find(row=>row.url===profile.shellURL))
const assets=capture.responses.filter(row=>row.kind==='javascript')
const release='platform_190.1.0.261130-7a1b5bca3a7-11-pg-2'
const stopping=Error('Reached first declared role after validating current opening')
const replay=(mutate=packet=>packet)=>{
 const calls=[]
 return {calls,fetchImpl:async url=>{
  calls.push(url)
  const packet=capture.responses.find(row=>row.url===url)
  if(!packet) throw stopping
  const actual=mutate(packet)
  const response=new Response(Buffer.from(actual.rawBodyBase64,'base64'),{status:actual.status,headers:actual.headers})
  Object.defineProperty(response,'url',{value:actual.finalUrl})
  return response
 }}
}

test('current Lennox platform deployment preserves all reviewed program identities and active frame',()=>{
 const parsed=readShell(shell)
 assert.equal(parsed.declaredFrameURL,profile.frameURL)
 assert.equal(parsed.listingPageLimit,2)
 assert.deepEqual(parsed.reviewedShellAssets,assets.map(row=>({url:row.url,sha256:row.sha256})))
})

test('current 25-role two-page inventory reserves enough reads for every detail and full closing',async()=>{
 const transport=replay()
 await assert.rejects(run({fetchImpl:transport.fetchImpl}),error=>error===stopping)
 assert.equal(transport.calls.length,9)
 assert.match(transport.calls.at(-1),/^https:\/\/indiacareers-lennox\.icims\.com\/jobs\/\d+\/[^/]+\/job\?in_iframe=1$/)
})

test('all 25 current Lennox roles retain their full opening and closing evidence beyond the old64read cap',async()=>{
 const full=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-full-20261206.json.gz',import.meta.url))))
 let cursor=0
 const jobs=await run({fetchImpl:async url=>{
  const packet=full.responses[cursor++]
  assert.ok(packet,'unexpected additional request')
  assert.equal(url,packet.url)
  const response=new Response(Buffer.from(packet.rawBodyBase64,'base64'),{status:packet.status,headers:packet.headers})
  Object.defineProperty(response,'url',{value:packet.finalUrl})
  return response
 }})
 assert.equal(jobs.length,25)
 assert.equal(cursor,66)
 assert.equal(jobs.sourceAudit.closingInventoryMatches,true)
 assert.equal(jobs.sourceAudit.closingOwnModelsMatch,true)
 assert.equal(jobs.sourceAudit.sourceScopeComplete,true)
 assert.equal(jobs.sourceAudit.lifecycleCleanupAllowed,true)
 assert.equal(jobs.every(job=>job.country==='India'),true)
})

test('current Lennox program changes reject before reading any listing',async()=>{
 const transport=replay(packet=>packet.url===assets[0].url
  ? {...packet,rawBodyBase64:Buffer.from(text(packet)+'\nvoid 0;').toString('base64')} : packet)
 await assert.rejects(run({fetchImpl:transport.fetchImpl}),/reviewed current shell asset bytes changed/)
 assert.equal(transport.calls.includes(profile.frameURL),false)
})

test('mixed Lennox release assets cannot qualify a complete deployment',()=>{
 assert.throws(()=>readShell(shell.replace(release,'platform_190.0.1.261120-662648c29b2-11-pg-0')),/program/)
})

test('unreviewed Lennox executable code remains rejected with a valid deployment path',()=>{
 assert.throws(()=>readShell(shell.replace('</body>','<script>window.extraReader = true</script></body>')),/program/)
})

test('Lennox read budget covers the bounded 30-role two-page opening and closing, and stops at its limit',async()=>{
 let calls=0
 const receipts=[]
 const transport=createLennoxTransport({fetchImpl:async url=>{
  calls++
  const response=new Response('<p>bounded native document</p>',{headers:{'content-type':'text/html'}})
  Object.defineProperty(response,'url',{value:url})
  return response
 }},receipts)
 try {
  // Two corporate pages, shell, three assets, two listing pages and thirty
  // details, each read once at opening and once at closing: 2 * 38 = 76.
  for(let index=0;index<76;index++) await transport.read(profile.corporateURLs[0],'html')
  await assert.rejects(transport.read(profile.corporateURLs[0],'html'),/request budget/)
  assert.equal(calls,76)
  assert.equal(receipts.length,76)
 } finally {transport.close()}
})
