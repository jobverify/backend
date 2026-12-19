import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
const current=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-prefix-20261218.json.gz',import.meta.url)))).packets
const prior=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/native-20261206.json.gz',import.meta.url)))).packets
const home='https://www.aptech-worldwide.com/'
const font='https://fonts.googleapis.com/css2?family=Encode+Sans:wght@400;500;700&display=swap'
const earlier=[home,home+'careers-with-aptech',home+'careers-with-aptech/',home+'static/js/main.5ba03573.js'].map(url=>{
 const p=prior.find(p=>p.url===url);assert.ok(p)
 return{...p,requestedUrl:p.url,responseUrl:p.responseURL}
})
function prefix(packets,change=()=>{}){
 const controller=new AbortController(),reason=Error('Intentional end of corporate/client-only original capture'),calls=[]
 const options={signal:controller.signal,now:()=> '2026-12-18T22:00:00.000Z',fetchPage:async(url)=>{
  if(calls.length===packets.length){assert.equal(url,font);controller.abort(reason);throw reason}
  const packet=packets[calls.length];assert.ok(packet);assert.equal(url,packet.requestedUrl)
  const body=Buffer.from(packet.bodyBase64,'base64');if(packet.bodySha256)assert.equal(createHash('sha256').update(body).digest('hex'),packet.bodySha256)
  const page={url:packet.responseUrl,status:packet.status,headers:packet.headers,html:body.toString('utf8')}
  change(page);calls.push(url);return page
 }}
 return{calls,reason,options}
}
for(const[name,packets]of [['current',current],['previous',earlier]]){
 test(name+' original publisher/client prefix reaches only its declared stylesheet',async()=>{
  const io=prefix(packets);await assert.rejects(run(io.options),error=>error===io.reason);assert.equal(io.calls.length,4)
 })
 for(const ancestor of [false,true])test(name+' transparent '+(ancestor?'ancestor':'anchor')+' cannot authorize the employer handoff',async()=>{
  let changed=0
  const io=prefix(packets,page=>{if(page.url===home)page.html=page.html.replace(/<a\b[^>]*href="(?:https:\/\/www\.aptech-worldwide\.com)?\/careers-with-aptech"[^>]*>[\s\S]*?<\/a>/g,anchor=>{
   changed++;return ancestor?'<div style="opacity:0">'+anchor+'</div>':anchor.replace('<a ','<a style="opacity:0" ')
  })})
  await assert.rejects(run(io.options),/employer careers handoff/);assert.ok(changed>0);assert.equal(io.calls.length,1)
 })
 for(const[label,markup]of [
  ['hidden base','<base hidden href="https://foreign.invalid/">'],
  ['base under hidden parent','<div hidden><base href="https://foreign.invalid/"></div>'],
  ['hidden program','<script hidden src="https://foreign.invalid/extra.js"></script>'],
  ['hidden inline program','<script hidden>globalThis.newRule=true</script>'],
  ['additional inline style','<style>a[href="/careers-with-aptech"]{display:none}</style>'],
 ])test(name+' publisher rejects '+label+' before native facts',async()=>{
  const io=prefix(packets,page=>{if(page.url===home)page.html=page.html.replace('</head>',markup+'</head>')})
  await assert.rejects(run(io.options),/executable and style declarations/);assert.equal(io.calls.length,1)
 })
 for(const[label,alter]of [
  ['data type',tag=>tag.replace('<script ','<script type="application/json" ')],
  ['MathML context',tag=>'<math>'+tag+'</script></math><script>'],
  ['unknown event handler',tag=>tag.replace('<script ','<script onload="globalThis.newRule=true" ')],
 ])test(name+' client must retain its executable '+label+' declaration',async()=>{
  const io=prefix(packets,page=>{if(page.url===home){const match=page.html.match(/<script[^>]+src="\/static\/js\/main\.[^"]+"[^>]*>/);assert.ok(match);page.html=page.html.replace(match[0],alter(match[0]))}})
  await assert.rejects(run(io.options),/executable and style declarations/);assert.equal(io.calls.length,1)
 })
 test(name+' real template carriers remain inert',async()=>{
  const io=prefix(packets,page=>{if(page.url===home)page.html=page.html.replace('</head>','<template><base href="https://foreign.invalid/"><script>globalThis.newRule=true</script><style>a{display:none}</style></template></head>')})
  await assert.rejects(run(io.options),error=>error===io.reason);assert.equal(io.calls.length,4)
 })
}
