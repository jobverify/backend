import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createCurrentReader} from './currentRead20261120.js'
import {runCurrentKayak} from './currentNative20261120.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'

const capture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/sitecaptcha-20261206.json.gz',import.meta.url)))),packet=capture.responses[0],home='https://www.kayak.co.in/'
function originalResponse({location=packet.headers.location,url=packet.finalUrl}={}){
 const response=new Response(Buffer.from(packet.rawBodyBase64,'base64'),{status:packet.status,headers:{...packet.headers,location}})
 Object.defineProperty(response,'url',{value:url});return response
}
function assertCurrentDenial(error){
 assert.equal(error.status,302)
 assert.equal(error.httpStatus,302)
 assert.equal(error.requestedUrl,home)
 assert.equal(error.responseUrl,home)
 assert.equal(error.redirectLocation,packet.headers.location)
 assert.equal(error.responseHeaders.location,packet.headers.location)
 assert.equal(error.accessChallenge,true)
 assert.equal(error.abortRetries,true)
 assert.equal(error.lifecycleCleanupAllowed,false)
 assert.equal(error.sourceScopeComplete,false)
 assert.equal(classifyScraperError(error).failureKind,'blocked_or_access_denied')
 assert.equal(classifyScraperError(error).softFailure,true)
 return true
}

test('genuine empty KAYAK 302 CAPTCHA response retains original status and Location as an access denial',async()=>{
 assert.equal(capture.synthetic,false)
 assert.equal(capture.responses.length,1)
 assert.equal(packet.status,302)
 assert.equal(packet.bytes,0)
 assert.equal(createHash('sha256').update(Buffer.from(packet.rawBodyBase64,'base64')).digest('hex'),packet.sha256)
 const io=createCurrentReader({requestIntervalMs:0,fetchImpl:async()=>originalResponse()},url=>url===home)
 try{
  await assert.rejects(io.read(home),assertCurrentDenial)
  assert.equal(io.stats().requests,1)
  assert.equal(io.stats().originalResponses[0].headers.location,packet.headers.location)
  assert.equal(io.stats().originalResponses[0].status,302)
 }finally{io.close()}
})

test('collector stops after the captured CAPTCHA response without reading the challenge, another region or ATS',async()=>{
 const calls=[]
 await assert.rejects(runCurrentKayak({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  calls.push(url)
  assert.equal(url,home)
  assert.equal(init.method,'GET')
  assert.equal(init.redirect,'manual')
  assert.equal(init.credentials,'omit')
  return originalResponse()
 }}),assertCurrentDenial)
 assert.deepEqual(calls,[home])
})

test('an explicitly admitted redirect status cannot admit this access challenge as content',async()=>{
 const io=createCurrentReader({requestIntervalMs:0,fetchImpl:async()=>originalResponse()},url=>url===home)
 try{await assert.rejects(io.read(home,{allowedStatuses:[200,302]}),assertCurrentDenial)}finally{io.close()}
})

for(const location of ['/careers','https://foreign.example/sitecaptcha.html?out=%2F','/sitecaptcha.html.evil?out=%2F'])test('unreviewed or ordinary redirect remains a contract failure: '+location,async()=>{
 const io=createCurrentReader({requestIntervalMs:0,fetchImpl:async()=>originalResponse({location})},url=>url===home)
 try{await assert.rejects(io.read(home),error=>{
  assert.notEqual(classifyScraperError(error).failureKind,'blocked_or_access_denied')
  assert.equal(error.status,302)
  return true
 })}finally{io.close()}
})

test('foreign original response identity remains hard even with the captured CAPTCHA Location',async()=>{
 const io=createCurrentReader({requestIntervalMs:0,fetchImpl:async()=>originalResponse({url:'https://foreign.example/'})},url=>url===home)
 try{await assert.rejects(io.read(home),error=>{
  assert.match(error.message,/identity|redirect/)
  assert.notEqual(classifyScraperError(error).failureKind,'blocked_or_access_denied')
  return true
 })}finally{io.close()}
})
