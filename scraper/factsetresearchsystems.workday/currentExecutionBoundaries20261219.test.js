import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {performance} from 'node:perf_hooks'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFactSetPublisherDeclaration} from './currentPublisher.js'
import {run} from './script.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-publisher-20261219.json.gz',import.meta.url))))
async function declaration(t,change=()=>{},expectedReads=4){
  t.mock.method(globalThis,'fetch',()=>{throw Error('No network in execution-context controls')})
  const captures=structuredClone(fixture.captures),calls=[];change(captures)
  const read=async url=>{calls.push(url);const p=captures.find(p=>p.requestUrl===url);assert.ok(p);return{url:p.finalUrl,status:p.status,html:p.body}}
  const p=captures[0]
  try{return await readFactSetPublisherDeclaration({page:{url:p.finalUrl,status:p.status,html:p.body},readRenderer:read,readJson:async url=>JSON.parse((await read(url)).html),readDeclaredBoardPage:read})}
  finally{assert.equal(calls.length,expectedReads)}
}
const edit=(p,index,fn)=>{const old=p[index].body;p[index].body=fn(old);assert.notEqual(p[index].body,old,'Mutation must alter the genuine capture')}
const redirect=`onload="location.href='https://example.invalid/jobs'"`
for(const[name,fn]of[
  ['body event',s=>s.replace('<body>','<body '+redirect+'>')],
  ['stylesheet event',s=>s.replace('href="/assets/index-B2MK84ks.css"','href="/assets/index-B2MK84ks.css" '+redirect)],
  ['HTML event',s=>s.replace('<html lang="en">','<html lang="en" onbeforematch="location.href=\'/jobs\'">')],
  ['head event',s=>s.replace('<head>','<head onfocus="location.href=\'/jobs\'">')],
  ['title event',s=>s.replace('<title>','<title onmouseover="location.href=\'/jobs\'">')],
  ['meta refresh',s=>s.replace('</head>','<meta http-equiv="refresh" content="0;url=https://example.invalid/jobs"></head>')],
  ['new image event',s=>s.replace('</head>','<img src="/missing" onerror="location.href=\'/jobs\'"></head>')],
  ['new object fallback',s=>s.replace('</head>','<object data="https://example.invalid/jobs"></object></head>')],
  ['hidden event carrier',s=>s.replace('<body>','<body style="display:none" '+redirect+'>')],
  ['inherited head handler',s=>s.replace('<head>','<head style="display:contents" '+redirect+'>')],
  ['duplicate stylesheet href',s=>s.replace('href="/assets/index-B2MK84ks.css"','href="/assets/index-B2MK84ks.css" href="https://example.invalid/main.css"')],
  ['script preload',s=>s.replace('as="font"','as="script"')],
  ['disabled stylesheet',s=>s.replace('href="/assets/index-B2MK84ks.css"','href="/assets/index-B2MK84ks.css" disabled')],
])test('whole current shell rejects '+name+' before declared follow-up reads',async t=>{
  await assert.rejects(declaration(t,p=>edit(p,0,fn),0),/FactSet current publisher/)
})
const config=html=>{const match=[...html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/gi)].find(m=>m[0].includes('window.workday'));assert.ok(match);return match[0]}
for(const[name,wrap]of[
  ['MathML',s=>'<math>'+s+'</math>'],['SVG',s=>'<svg>'+s+'</svg>'],
  ['foreign integration',s=>'<svg><foreignObject>'+s+'</foreignObject></svg>'],
  ['template',s=>'<template>'+s+'</template>'],['hidden ancestor',s=>'<div hidden>'+s+'</div>'],
  ['unexpected HTML ancestor',s=>'<div>'+s+'</div>'],
  ['event attribute',s=>s.replace('<script ','<script '+redirect+' ')],
  ['duplicate type',s=>s.replace('type="text/javascript"','type="text/javascript" type="application/json"')],
  ['JSON type',s=>s.replace('type="text/javascript"','type="application/json"')],
  ['self-closing script declaration',s=>s.replace('type="text/javascript">','type="text/javascript"/>')],
])test('native configuration requires an active direct HTML head script: '+name,async t=>{
  await assert.rejects(declaration(t,p=>edit(p,4,html=>{const tag=config(html);return html.replace(tag,wrap(tag))})),/FactSet current publisher/)
})
test('whole current shell preserves its genuine five-entity declaration',async t=>{
  const value=await declaration(t);assert.equal(value.context.nativeConfig.tenant,'factset');assert.equal(value.context.publisherShell.nonceSlots,15)
})
test('whole current shell permits passive comments and equivalent non-script attribute order',async t=>{
  const value=await declaration(t,p=>edit(p,0,s=>s.replace('<head>','<head><!-- passive presentation comment -->').replace('rel="canonical" href="https://www.factset.com/careers"','href="https://www.factset.com/careers" rel="canonical"')))
  assert.equal(value.context.nativeConfig.siteId,'FactSetCareers')
})
test('native configuration preserves an active classic script without the optional JavaScript type',async t=>{
  const value=await declaration(t,p=>edit(p,4,html=>{const tag=config(html);return html.replace(tag,tag.replace(' type="text/javascript"',''))}))
  assert.equal(value.context.nativeConfig.tenant,'factset')
})
const burn=ms=>{const start=performance.now();while(performance.now()-start<ms){ /* A synchronous callback cannot be preempted. */ }}
test('entry lifetime includes the initial slow caller clock and starts no read',async()=>{
  let reads=0,clocks=0
  await assert.rejects(run({sourceTimeoutMs:10,requestIntervalMs:0,now:()=>{clocks++;burn(50);return fixture.capturedAt},fetchImpl:()=>{reads++;return new Promise(()=>{})}}),error=>error.name==='TimeoutError')
  assert.equal(clocks,1);assert.equal(reads,0)
})
test('entry lifetime preserves an exact frozen pre-abort before callbacks or reads',async()=>{
  const controller=new AbortController(),reason=Object.freeze({stop:'entry pre-abort'});controller.abort(reason)
  let callbacks=0,reads=0
  await assert.rejects(run({signal:controller.signal,sourceTimeoutMs:10,now:()=>{callbacks++;return fixture.capturedAt},fetchImpl:()=>{reads++}}),error=>error===reason)
  assert.equal(callbacks,0);assert.equal(reads,0)
})
test('caller cancellation during a slow initial clock wins over elapsed source lifetime exactly',async()=>{
  const controller=new AbortController(),reason=Object.freeze({stop:'clock caller abort'});let reads=0
  await assert.rejects(run({signal:controller.signal,sourceTimeoutMs:10,now:()=>{burn(50);controller.abort(reason);return fixture.capturedAt},fetchImpl:()=>{reads++}}),error=>error===reason)
  assert.equal(reads,0)
})
test('a healthy entry clock permits acquisition and retains exact later caller cancellation',async()=>{
  const controller=new AbortController(),reason=Object.freeze({stop:'healthy first read'});let reads=0,clocks=0
  await assert.rejects(run({signal:controller.signal,sourceTimeoutMs:5000,now:()=>{clocks++;return fixture.capturedAt},fetchImpl:()=>{reads++;controller.abort(reason);throw reason}}),error=>error===reason)
  assert.equal(reads,1);assert.equal(clocks,1)
})
test('entry wrapper disposes its owned timer if retrieving the caller clock throws',async t=>{
  const reason=Object.freeze({stop:'clock getter'}),timers=[],cleared=[]
  t.mock.method(globalThis,'setTimeout',()=>{const handle={};timers.push(handle);return handle})
  t.mock.method(globalThis,'clearTimeout',handle=>cleared.push(handle))
  const options=Object.defineProperty({},'now',{enumerable:true,get(){throw reason}})
  await assert.rejects(run(options),error=>error===reason)
  assert.equal(timers.length,1);assert.deepEqual(cleared,timers)
})
