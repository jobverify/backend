import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import test from 'node:test'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const source='amararajaenergymobility',fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-programs-20261218.json.gz',import.meta.url)))),origin=source==='anthem'?'https://anthemhrcp.peoplestrong.com':'https://amararajacareers.peoplestrong.com'
const change=(p,fn)=>{const before=Buffer.from(p.bodyBase64,'base64').toString(),after=fn(before);assert.notEqual(after,before);p.bodyBase64=Buffer.from(after).toString('base64')}
async function prefix(mutate=()=>{}){const packets=structuredClone(fixture.packets),calls=[];mutate(packets);let error;try{await createCatalogScraper(getScraperCatalog().find(p=>p.source===source)).run({now:()=>fixture.startedAt,fetchPage:async(url,init)=>{calls.push(url);assert.equal(init.method,'GET');assert.equal(init.body,undefined);const p=packets.find(p=>p.url===url);if(!p)throw Error('CONTROLLED_UNCAPTURED '+url);return{status:p.status,url:p.finalUrl,headers:p.headers,body:Buffer.from(p.bodyBase64,'base64').toString()}}})}catch(e){error=e}assert.ok(error,'No unobserved inventory or zero');return{error,calls}}
test('genuine current amararajaenergymobility complete graph reaches only the uncaptured native tenant read',async()=>{const r=await prefix();assert.equal(r.error.message,'CONTROLLED_UNCAPTURED '+origin+'/api/cp/rest/altone/cp/urlinfo');for(const name of ['main-3KYWIY4D.js','chunk-BlAAqLda.js','chunk-BiypBapu.js'])assert.ok(r.calls.includes(origin+'/'+name),name)})
for(const kind of ['main','job','helper','filter','pagination','inert','data-only','namespace','final-identity'])test('current amararajaenergymobility holds changed '+kind+' before native API facts',async()=>{const r=await prefix(packets=>{const p=packets.find(p=>p.url===origin+'/'+(kind==='job'?'chunk-BlAAqLda.js':kind==='helper'?'chunk-BiypBapu.js':['main','filter','pagination'].includes(kind)?'main-3KYWIY4D.js':source==='anthem'?'':'home'));assert.ok(p);if(kind==='filter')change(p,s=>s.replace('var t=class{isFiltered(){','var t=class{constructor(){this.searchString=`India`}isFiltered(){'));else if(kind==='pagination')change(p,s=>s.replace('this.offset=0,this.limit=45','this.offset=0,this.limit=15'));else if(kind==='inert')change(p,s=>s.replace('<script src="main-3KYWIY4D.js" type="module"></script>','<template><script src="main-3KYWIY4D.js" type="module"></script></template>'));else if(kind==='data-only')change(p,s=>s.replace('<script src="main-3KYWIY4D.js" type="module"></script>','<script src="main-3KYWIY4D.js" type="application/json"></script>'));else if(kind==='namespace')change(p,s=>s.replace('<script src="main-3KYWIY4D.js" type="module"></script>','<svg><script src="main-3KYWIY4D.js" type="module"></script></svg>'));else if(kind==='final-identity')p.finalUrl='https://foreign.invalid/';else change(p,s=>s+';globalThis.changedNativeProtocol=true')});assert.equal(r.calls.some(url=>url.includes('/api/cp/')),false,r.error.message)})

const extraCarriers={
 'hidden base':'<base hidden href="https://foreign.invalid/">',
 'hidden ancestor base':'<div hidden><base href="https://foreign.invalid/"></div>',
 'hidden external program':'<script hidden src="https://foreign.invalid/extra.js"></script>',
 'hidden ancestor external program':'<div hidden><script src="https://foreign.invalid/extra.js"></script></div>',
 'hidden inline program':'<script hidden>globalThis.unreviewedNativeContext=true</script>',
 'hidden ancestor inline program':'<div hidden><script>globalThis.unreviewedNativeContext=true</script></div>',
 'visible inline program':'<script>globalThis.unreviewedNativeContext=true</script>'
}
for(const [name,markup] of Object.entries(extraCarriers))for(const position of ['head','app-root'])test('current '+source+' holds '+name+' in '+position+' before native facts',async()=>{
 const r=await prefix(packets=>change(packets.find(p=>p.url===origin+(source==='anthem'?'/':'/home')),s=>s.replace(position==='head'?'<head>':/<app-root\b[^>]*>/,m=>m+markup)))
 assert.equal(r.calls.some(url=>url.includes('/api/cp/')),false,r.error.message)
})
test('current '+source+' keeps real template carrier content inert',async()=>{
 const r=await prefix(packets=>change(packets.find(p=>p.url===origin+(source==='anthem'?'/':'/home')),s=>s.replace('<head>','<head><template>'+Object.values(extraCarriers).join('')+'</template>')))
 assert.equal(r.error.message,'CONTROLLED_UNCAPTURED '+origin+'/api/cp/rest/altone/cp/urlinfo')
})
