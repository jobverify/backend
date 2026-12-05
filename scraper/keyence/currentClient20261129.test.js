import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {selectReviewedCandidateClient} from '../darwinbox/reviewedCandidateClient.js'
import {run} from './script.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-client-20261129.json.gz',import.meta.url))))
const review=JSON.parse(readFileSync(new URL('./reviewedNativeScope.json',import.meta.url),'utf8'))
const origin='https://keyence.darwinbox.in',seed=origin+'/ms/candidatev2/main/careers/allJobs'
const main=fixture.packets.find(row=>row.url===origin+'/ms/candidatev2/main.ff6ebae425393f3c.js')
const shell=fixture.packets.find(row=>row.url===seed)
const hash=value=>createHash('sha256').update(value).digest('hex')
const text=packet=>Buffer.from(packet.bodyBase64,'base64').toString('utf8')
const selected=()=>selectReviewedCandidateClient({source:'keyence',origin,review},[main.url])
async function inspect(change=(_packet,value)=>value){
 const reads=[],boundary=Object.freeze({unobservedCurrentPublicSeed:true});let error
 try{await run({fetchImpl:async(url,init)=>{
  reads.push({url,method:init.method})
  assert.equal(init.method,'GET','No API, application or account mutation is authorized by this fixture')
  if(url===seed&&reads.some(row=>row.url===main.url))throw boundary
  const packet=fixture.packets.find(row=>row.url===url)
  assert.ok(packet,'Only current retained original opening resources may be read: '+url)
  const raw=Buffer.from(packet.rawHeadersBase64??packet.storedRedactedHeadersBase64,'base64').toString('latin1')
  const headers=new Headers()
  for(const line of raw.trim().split(/\r?\n\r?\n/).at(-1).split(/\r?\n/).slice(1)){
   const at=line.indexOf(':');if(at>0&&!/^set-cookie:/i.test(line))headers.append(line.slice(0,at),line.slice(at+1).trim())
  }
  const changed=change(packet,{body:text(packet),status:packet.status,finalUrl:packet.finalUrl})
  return Object.defineProperty(new Response(changed.body,{status:changed.status,headers}),'url',{value:changed.finalUrl})
 }})}catch(cause){error=cause}
 return {reads,boundary,error}
}

test('Keyence current admission fixture retains actual complete original bodies with explicit credential-header limitations',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.publisherJavaScriptExecuted,false)
 assert.equal(fixture.nativeInventoryRecovered,false);assert.equal(fixture.packets.length,36)
 for(const packet of fixture.packets){assert.equal(hash(Buffer.from(packet.bodyBase64,'base64')),packet.bodySHA256);assert.equal(packet.bodyComplete,true);assert.equal(packet.finalUrl,packet.url)}
 assert.equal(main.bodySHA256,'0f7764e2515faf0e7719a1cee1dda973885744a9b1fb6a2dd66bda364fe7d22b')
 assert.equal(main.bodyBytes,1291754);assert.equal(fixture.packets.some(row=>row.headerOriginalRetained===false),true)
})
test('Keyence selects only its exact new client and preserves the native read-only POST and unknown whole-shell hold',()=>{
 const release=selected();assert.ok(release);assert.equal(release.clientSha256,main.bodySHA256)
 assert.equal(release.apiContract,'candidate-v2-post-alljobs-v1')
 assert.equal(release.rendererSha256,review.rendererSha256);assert.notEqual(release.rendererSha256,shell.bodySHA256)
})
test('Keyence actual current default passes exact client bytes then stops at the first unobserved anonymous seed without inventing inventory',async()=>{
 const result=await inspect();assert.equal(result.error,result.boundary)
 assert.equal(result.reads.filter(row=>row.url===main.url).length,1)
 assert.equal(result.reads.some(row=>row.url.includes('/ms/candidateapi/')),false)
})
test('Keyence exact current client mutation remains rejected before another native seed or API',async()=>{
 const result=await inspect((packet,value)=>packet===main?{...value,body:value.body+';window.changedNativeRule=true'}:value)
 assert.match(result.error?.message??'',/reviewed public API client changed/);assert.notEqual(result.error,result.boundary)
})
test('Keyence current client HTTP403 remains a terminal failure without API or alternate recovery',async()=>{
 const result=await inspect((packet,value)=>packet===main?{...value,status:403,body:'Forbidden'}:value)
 assert.match(result.error?.message??'',/reviewed public API client changed/)
 assert.equal(result.reads.filter(row=>row.url===main.url).length,1)
 assert.equal(result.reads.some(row=>row.url.includes('/ms/candidateapi/')),false)
})
test('Keyence current client cannot cross final URL identity even when the original body matches',async()=>{
 const result=await inspect((packet,value)=>packet===main?{...value,finalUrl:'https://foreign.invalid/main.js'}:value)
 assert.match(result.error?.message??'',/HTTP response URL changed/);assert.notEqual(result.error,result.boundary)
})
test('Keyence future client declarations and foreign candidate bases stay rejected before client admission',async()=>{
 for(const edit of [body=>body.replaceAll('main.ff6ebae425393f3c.js','main.ffffffffffffffff.js'),body=>body.replace('href="/ms/candidatev2/"','href="https://foreign.invalid/ms/candidatev2/"')]){
  let changed=false
  const result=await inspect((packet,value)=>packet===shell?(changed=true,{...value,body:edit(value.body)}):value)
  assert.equal(changed,true);assert.match(result.error?.message??'',/active candidate client changed|candidate base identity changed/)
  assert.equal(result.reads.some(row=>row.url===main.url),false)
 }
})
test('Keyence current admission cannot select another tenant or an added query',()=>{
 for(const url of [main.url.replace('keyence.darwinbox.in','another.darwinbox.in'),main.url+'?newContext=true']){
  assert.equal(selectReviewedCandidateClient({source:'keyence',origin,review},[url]),undefined)
 }
})
test('Keyence caps and body-only overrides remain rejected before all current native reads',async()=>{
 for(const options of [{maxJobs:1},{maxPages:1},{fetchText:async()=>''}]){
  let calls=0;await assert.rejects(run({...options,fetchImpl:async()=>{calls++;throw Error('Unexpected read')}}),/inventory caps unsupported|native HTTP metadata required/)
  assert.equal(calls,0)
 }
})
