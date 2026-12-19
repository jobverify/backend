import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=()=>{throw Error('InfoCusp activation controls forbid uncaptured network')}
const {readNativeDocument}=await import('../../scraper-support/utils/activeNativeHtml.js')
const {readCurrentPublisher,readCurrentBoard,reconcileCurrentModels}=await import('./currentModels20261219.js')
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
const {readInventoryEvidence}=await import('../../scraper-support/utils/inventoryEvidence.js')
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url)))),texts=fixture.originals.map(p=>Buffer.from(p.bodyBase64,'base64').toString()),html=texts[1],native=readCurrentBoard(texts[2]),doc=readNativeDocument(html,{sourceRanges:true}),has=(n,c)=>(n.attrs.class??'').split(/\s+/).includes(c),card=doc.nodes(n=>has(n,'job-card'))[0],button=doc.nodes(n=>n.tag==='button',card)[0],target=button.attrs['aria-controls'].slice('job-details-'.length),buttonHTML=html.slice(button.sourceStart,button.sourceEnd)
assert.equal(doc.nodes(n=>has(n,'job-toggle-label'),button).length,1,'actual activation label selector must bind')
const style=css=>html.replace('</head>','<style>'+css+'</style></head>'),replace=(start,end,value)=>html.slice(0,start)+value+html.slice(end),attribute=attrs=>replace(button.sourceStart,button.sourceOpenEnd,html.slice(button.sourceStart,button.sourceOpenEnd).replace('<button','<button '+attrs)),run=body=>reconcileCurrentModels(readCurrentPublisher(body,'careers'),native)
const held=(body,{qualified=5,count=1}={})=>{const r=run(body);assert.equal(r.qualified.length,qualified);assert.equal(r.heldRecords.length,count);assert.ok(r.heldRecords.some(v=>v.jobId===target));assert.ok(!r.qualified.some(v=>v.card.jobId===target));assert.ok(r.heldRecords.every(v=>v.card.raw&&v.nativeRecord));assert.equal(r.foreignRecords.length,count===7?0:1);return r}

for(const [name,body]of[
 ['genuine',html],
 ['unrelated decorative hiding',style('.unrelated-activation-decoration{display:none!important}')],
 ['unrelated separate button',replace(card.sourceEnd,card.sourceEnd,'<button type="button" aria-controls="newsletter-panel">Newsletter</button>')],
])test('original activation retains six full India roles: '+name,()=>{const r=run(body);assert.equal(r.qualified.length,6);assert.equal(r.foreignRecords.length,1);assert.equal(r.heldRecords.length,0);assert.ok(r.qualified.every(v=>v.card.criteria.sourceDetailComplete))})

for(const [name,css,qualified,count]of[
 ['exact reviewed per-role selector','[aria-controls="job-details-'+target+'"]{display:none!important}',5,1],
 ['all controller buttons','.job-toggle{display:none!important}',0,7],
 ['button visibility','[aria-controls="job-details-'+target+'"]{visibility:hidden}',5,1],
 ['button opacity','[aria-controls="job-details-'+target+'"]{opacity:0}',5,1],
 ['owned button ancestor','.activation-owner{display:none!important}',5,1],
 ['hidden activation label','[aria-controls="job-details-'+target+'"] .job-toggle-label{display:none!important}',5,1],
])test('holds original-context '+name+' before temporary panel activation',()=>{
 const body=name==='owned button ancestor'?style(css).replace(html.slice(card.sourceStart,card.sourceOpenEnd),html.slice(card.sourceStart,card.sourceOpenEnd).replace('job-card','job-card activation-owner')):style(css)
 held(body,{qualified,count})
})
for(const attrs of['hidden','inert','aria-hidden="true"','disabled','aria-disabled="true"','style="display:none"'])test('holds one raw activation '+attrs+' while preserving native identity and siblings',()=>held(attribute(attrs)))
for(const attrs of['hidden','inert'])test('holds changed activation ancestry '+attrs+' without losing the native role identity',()=>held(replace(button.sourceStart,button.sourceEnd,'<div '+attrs+'>'+buttonHTML+'</div>')))
for(const [name,at]of[['inside owned card',button.sourceEnd],['outside owned card',card.sourceEnd]])test('holds duplicate activation identity '+name,()=>held(replace(at,at,buttonHTML)))
test('a submit button is not the reviewed standalone activation',()=>held(replace(button.sourceStart,button.sourceOpenEnd,html.slice(button.sourceStart,button.sourceOpenEnd).replace('type="button"','type="submit"'))))

for(const [name,css,qualified,holdCount]of[
 ['genuine',null,6,0],
 ['one hidden button','[aria-controls="job-details-'+target+'"]{display:none!important}',5,1],
 ['all hidden buttons','.job-toggle{display:none!important}',0,7],
 ['unrelated decoration','.unrelated-activation-decoration{display:none!important}',6,0],
])test('registered saved-response closing preserves scope and raw evidence: '+name,async()=>{
 const body=css?style(css):html;let reads=0
 const jobs=await createCatalogScraper(getScraperCatalog().find(p=>p.source==='infocuspinnovations')).run({requestIntervalMs:0,fetchImpl:async(url,init)=>{const i=reads++%4,p=fixture.originals[i];assert.equal(url,p.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return Object.defineProperty(new Response(i===1?body:texts[i],{status:200,headers:p.headers}),'url',{value:p.finalUrl})}})
 assert.equal(reads,8);assert.equal(jobs.length,qualified);assert.ok(jobs.every(v=>v.sourceDetailComplete));const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.heldRecords.length,holdCount);assert.equal(audit.fullNativeModelClosingEqual,true);assert.equal(audit.opening.originals[1].body,body);assert.equal(audit.closing.originals[1].body,body);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
})
