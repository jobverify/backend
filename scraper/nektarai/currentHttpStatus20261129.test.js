import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run,CAREERS_URL,OPEN_ROLES_URL,APPLY_FORM_URL,hasOfficialCareersLandingSignal,hasOfficialOpenRolesSignal} from './script.js'

const {packets:[packet]}=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-careers-http404-20261129.json.gz',import.meta.url))))
const bytes=Buffer.from(packet.bodyBase64,'base64')
const original=()=>({status:packet.status,url:packet.finalUrl,html:bytes.toString('utf8'),headers:new Headers(packet.selectedNoncredentialHeaders)})
// These small positive controls are synthetic historical contract examples.
// They never replace the complete current404 original above.
const landing='<title>Careers | Nektar - Close Revenue Faster with Better CRM Data</title><h1>Come solve challenging problems with an exceptional team</h1><p>Explore a career at Nektar</p><a href="'+OPEN_ROLES_URL+'">See open roles</a><a href="'+APPLY_FORM_URL+'">Apply online</a><p>Questions about joining Nektar careers@nektar.ai</p>'
const roles='<title>Open Roles @ Nektar.ai</title><p>JavaScript required</p><h1>Open Roles</h1><h2>What\u2019s it like to work at Nektar?</h2><p>Need to get in touch? careers@nektar.ai</p>'
const http=(error,status,requested,response=requested)=>error.status===status&&error.httpStatus===status&&error.requestedUrl===requested&&error.responseUrl===response&&error.sourceScopeComplete===false&&error.lifecycleCleanupAllowed===false

test('the current configured Nektar careers original is complete HTTP404',()=>{
 assert.equal(packet.status,404);assert.equal(packet.bodyComplete,true)
 assert.equal(packet.url,CAREERS_URL);assert.equal(packet.finalUrl,CAREERS_URL)
 assert.equal(bytes.length,packet.bodyBytes)
 assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.bodySHA256)
})

test('the genuine current careers404 retains typed HTTP metadata before publisher predicates',async()=>{
 const calls=[]
 await assert.rejects(run({fetchPage:async url=>{calls.push(url);return original()}}),error=>http(error,404,CAREERS_URL)&&error.abortRetries===true)
 assert.deepEqual(calls,[CAREERS_URL])
})

test('the default reader preserves the current original404 status and exact response URL',async()=>{
 const saved=globalThis.fetch,calls=[]
 globalThis.fetch=async url=>{calls.push(url);return Object.defineProperty(new Response(bytes,{status:packet.status,headers:packet.selectedNoncredentialHeaders}),'url',{value:packet.finalUrl})}
 try{await assert.rejects(run(),error=>http(error,404,CAREERS_URL)&&error.abortRetries===true)}finally{globalThis.fetch=saved}
 assert.deepEqual(calls,[CAREERS_URL])
})

for(const status of [302,403,429,503])test(`HTTP${status} cannot be relabeled as careers publisher drift`,async()=>{
 let calls=0
 await assert.rejects(run({fetchPage:async()=>{calls++;return{status,url:CAREERS_URL,html:landing,headers:new Headers({'retry-after':'7'})}}}),error=>http(error,status,CAREERS_URL)&&(![429,503].includes(status)||error.retryDelayMs===7000))
 assert.equal(calls,1)
})

test('the default reader retains Retry-After with an unavailable native response',async()=>{
 const saved=globalThis.fetch
 globalThis.fetch=async url=>Object.defineProperty(new Response('Unavailable',{status:503,headers:{'retry-after':'9'}}),'url',{value:url})
 try{await assert.rejects(run(),error=>http(error,503,CAREERS_URL)&&error.retryDelayMs===9000)}finally{globalThis.fetch=saved}
})

test('a non200 redirected final URL retains its original HTTP identity without creating employer authority',async()=>{
 const final='https://unrelated.example/careers';let calls=0
 await assert.rejects(run({fetchPage:async()=>{calls++;return{...original(),url:final}}}),error=>http(error,404,CAREERS_URL,final))
 assert.equal(calls,1)
})

test('a later declared open-roles404 remains an HTTP failure at its own request URL',async()=>{
 assert.equal(hasOfficialCareersLandingSignal(landing),true)
 const calls=[]
 await assert.rejects(run({fetchPage:async url=>{calls.push(url);return url===CAREERS_URL?{status:200,url,html:landing}:{...original(),url}}}),error=>http(error,404,OPEN_ROLES_URL))
 assert.deepEqual(calls,[CAREERS_URL,OPEN_ROLES_URL])
})

test('a later declared application-handoff404 remains an HTTP failure without a form submission',async()=>{
 assert.equal(hasOfficialCareersLandingSignal(landing),true);assert.equal(hasOfficialOpenRolesSignal(roles),true)
 const calls=[]
 await assert.rejects(run({fetchPage:async url=>{calls.push(url);return url===CAREERS_URL?{status:200,url,html:landing}:url===OPEN_ROLES_URL?{status:200,url,html:roles}:{...original(),url}}}),error=>http(error,404,APPLY_FORM_URL))
 assert.deepEqual(calls,[CAREERS_URL,OPEN_ROLES_URL,APPLY_FORM_URL])
})

test('HTTP200 still requires the unchanged native publisher contract',async()=>{
 await assert.rejects(run({fetchPage:async()=>({status:200,url:CAREERS_URL,html:'<title>Unreviewed employer</title>'})}),error=>/careers surface/.test(error.message)&&error.status===undefined)
})

test('original injected acquisition failures retain their exact identity',async()=>{
 const failure=Object.freeze({transport:'original opaque failure'})
 await assert.rejects(run({fetchPage:async()=>{throw failure}}),error=>error===failure)
})
