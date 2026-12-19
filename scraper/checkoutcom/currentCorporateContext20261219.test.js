import fs from 'node:fs'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {currentCareerHandoff} from './currentPublisher20261121.js'
import {HOME,LISTING} from './currentConstraints20261121.js'
import {createCheckoutComScraper} from './script.js'

const read=name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/'+name,import.meta.url))))
const capture=read('current-acquisition-20261219.json.gz'),at=capture.at
const body=p=>{const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(bytes.length,p.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256??p.bodySha256);return bytes.toString('utf8')}
const home=body(capture.packets.find(p=>p.url===HOME))
const tail=(html,content)=>{assert.equal(html.split('</body>').length,2);return html.replace('</body>',()=>content+'</body>')}
const held=operation=>assert.throws(operation,error=>error.nativeContradiction===true&&error.failureKind==='parser_or_contract_error')
const navigation='window.location="https://foreign.invalid/jobs";'

for(const [name,content]of[
 ['classic navigation','<script>'+navigation+'</script>'],
 ['hidden classic navigation','<script hidden>'+navigation+'</script>'],
 ['inert ancestor navigation','<div inert><script>'+navigation+'</script></div>'],
 ['module navigation','<script type="module">'+navigation+'</script>'],
 ['external navigation','<script hidden src="https://foreign.invalid/changed-careers.js"></script>'],
 ['inline link withdrawal','<style>a[href="/jobs"] {display:none}</style>'],
 ['stylesheet declaration','<link rel="alternate stylesheet" href="https://foreign.invalid/changed-careers.css">'],
 ['module preload declaration','<link rel="modulepreload" href="https://foreign.invalid/changed-careers.js">'],
 ['import-map declaration','<script type="importmap">{"imports":{"jobs":"https://foreign.invalid/jobs.js"}}</script>'],
 ['speculative navigation declaration','<script type="speculationrules">{"prerender":[{"source":"list","urls":["/unreviewed"]}]}</script>'],
])test('Corporate whole programme context holds '+name,()=>held(()=>currentCareerHandoff(tail(home,content),at)))

for(const [name,change]of[
 ['existing programme rewrite',html=>html.replaceAll('var journeyScriptEl = document.currentScript;','var journeyScriptEl = document.currentScript; '+navigation)],
 ['existing external asset target',html=>html.replace('https://cdn-ukwest.onetrust.com/scripttemplates/otSDKStub.js','https://foreign.invalid/replaced.js')],
 ['existing CSS scope',html=>html.replace('[dept-hero-rt] strong{','a[href="/jobs"]{display:none} [dept-hero-rt] strong{')],
 ['jobs link acquiring a video click handler',html=>html.replace('href="/jobs"','yt-video-trigger yt-video-url="https://youtu.be/abcdefghijk" href="/jobs"')],
])test('Corporate original context holds '+name,()=>{const changed=change(home);assert.notEqual(changed,home);held(()=>currentCareerHandoff(changed,at))})

for(const [name,content]of[
 ['ordinary template','<template><script>'+navigation+'</script><style>a{display:none}</style><link rel="stylesheet" href="https://foreign.invalid/x.css"><img src="/missing" onerror="'+navigation.replaceAll('"','&quot;')+'"></template>'],
 ['ordinary noscript','<noscript><script>'+navigation+'</script><img src="/missing" onerror="'+navigation.replaceAll('"','&quot;')+'"></noscript>'],
 ['ordinary textarea','<textarea><img src="/missing" onerror="'+navigation.replaceAll('"','&quot;')+'"></textarea>'],
])test('Corporate original context preserves '+name,()=>assert.equal(currentCareerHandoff(tail(home,content),at).listingURL,LISTING))

test('Corporate programme comments do not alter the reviewed parsed programme',()=>{
 const changed=home.replaceAll('var journeyScriptEl = document.currentScript;','/* reviewed source comment */ var journeyScriptEl = document.currentScript;')
 assert.notEqual(changed,home);assert.equal(currentCareerHandoff(changed,at).listingURL,LISTING)
})

const historical=read('current-configured-originals-20261121.json.gz'),accessible=read('current-careers-20261127.json.gz'),paired=read('current-native-contradiction-20261127.json.gz')
for(const [name,html]of[
 ...historical.responses.filter(p=>p.url===HOME).map((p,i)=>['November 21 '+i,body(p)]),
 ['November 27 accessible',accessible.body],
 ...paired.responses.filter(p=>p.url===HOME).map((p,i)=>['November 27 paired '+i,body(p)]),
 ...capture.packets.filter(p=>p.url===HOME).map((p,i)=>['December 19 '+i,body(p)]),
])test('Genuine corporate programme/declaration cohort preserves '+name,()=>assert.equal(currentCareerHandoff(html,at).listingURL,LISTING))

for(const [name,content]of[
 ['classic navigation','<script>'+navigation+'</script>'],
 ['hidden external programme','<script hidden src="https://foreign.invalid/changed-careers.js"></script>'],
])test('Registered scraper stops at first corporate response for '+name,async()=>{
 let reads=0
 await assert.rejects(createCheckoutComScraper().run({now:at,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const p=capture.packets[reads++];assert.ok(p);assert.equal(url,p.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  return Object.defineProperty(new Response(url===HOME?tail(body(p),content):body(p),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }}),error=>error.nativeContradiction===true&&error.failureKind==='parser_or_contract_error')
 assert.equal(reads,1)
})
