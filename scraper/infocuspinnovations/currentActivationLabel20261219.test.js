import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=()=>{throw Error('InfoCusp label tests forbid uncaptured network')}
const {readNativeDocument}=await import('../../scraper-support/utils/activeNativeHtml.js')
const {readCurrentPublisher,readCurrentBoard,reconcileCurrentModels}=await import('./currentModels20261219.js')
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
const {readInventoryEvidence}=await import('../../scraper-support/utils/inventoryEvidence.js')
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url)))),texts=fixture.originals.map(p=>Buffer.from(p.bodyBase64,'base64').toString()),html=texts[1],native=readCurrentBoard(texts[2]),doc=readNativeDocument(html,{sourceRanges:true}),all=n=>[n,...n.children.filter(c=>typeof c!=='string').flatMap(all)],has=(n,c)=>(n.attrs.class??'').split(/\s+/).includes(c),labels=doc.nodes(n=>has(n,'job-toggle-label')),label=labels[0],button=doc.nodes(n=>n.tag==='button'&&n.attrs['aria-controls']==='job-details-218338000001408192')[0],icons=all(button).filter(n=>n.tag==='img'),target='218338000001408192'
assert.equal(label.tag,'span');assert.ok(all(button).includes(label));assert.equal(labels.length,7);assert.equal(icons.length,2)
const replace=(start,end,value)=>html.slice(0,start)+value+html.slice(end),attribute=(node,attrs)=>replace(node.sourceStart,node.sourceOpenEnd,html.slice(node.sourceStart,node.sourceOpenEnd).replace('<'+node.tag,'<'+node.tag+' '+attrs)),style=css=>html.replace('</head>','<style>'+css+'</style></head>'),model=body=>reconcileCurrentModels(readCurrentPublisher(body,'careers'),native)
const held=(body,global=false)=>{const r=model(body);assert.equal(r.qualified.length,global?0:5);assert.equal(r.heldRecords.length,global?7:1);assert.ok(r.heldRecords.some(v=>v.jobId===target));assert.ok(r.heldRecords.every(v=>v.card.raw&&v.nativeRecord));assert.equal(r.foreignRecords.length,global?0:1)}
const allLabels=attrs=>labels.toReversed().reduce((body,node)=>body.slice(0,node.sourceStart)+html.slice(node.sourceStart,node.sourceOpenEnd).replace('<span','<span '+attrs)+body.slice(node.sourceOpenEnd),html)
for(const attrs of['hidden','inert','aria-hidden="true"']){
 test('actual original label '+attrs+' retains authored text as a one-role hold',()=>held(attribute(label,attrs)))
 test('actual label ancestor '+attrs+' cannot erase its authored subtree',()=>held(replace(label.sourceStart,label.sourceEnd,'<span '+attrs+'>'+html.slice(label.sourceStart,label.sourceEnd)+'</span>')))
 test('all original labels '+attrs+' hold all seven without qualified zero scope',()=>held(allLabels(attrs),true))
}
for(const [name,body]of[['genuine',html],['unrelated decoration',style('.unrelated-activation-label-decoration{display:none}')]])test('complete original authored activation remains healthy: '+name,()=>{const r=model(body);assert.equal(r.qualified.length,6);assert.equal(r.foreignRecords.length,1);assert.equal(r.heldRecords.length,0);assert.ok(r.qualified.every(v=>v.card.criteria.sourceDetailComplete))})
for(const attrs of['hidden','inert','style="display:none"'])test('changed original visual icon '+attrs+' cannot disappear as empty content',()=>held(attribute(icons[1],attrs)))
test('changed original empty icon markup remains unqualified',()=>held(replace(icons[1].sourceStart,icons[1].sourceOpenEnd,html.slice(icons[1].sourceStart,icons[1].sourceOpenEnd).replace('icon-chevron-down-blue.svg','unreviewed-affordance.svg'))))
test('CSS hidden visual affordance is qualified in complete original context',()=>held(style('[aria-controls="job-details-'+target+'"] .job-toggle-icon{display:none}')))
test('global hidden visual affordances hold all seven',()=>held(style('.job-toggle-icon{display:none!important}'),true))
test('unreviewed hiding selector over decorative aria state is held, not removed with metadata',()=>held(style('img[aria-hidden="true"]{display:none}'),true))
for(const markup of['<img src="/unread-activation-requirements.png" alt="">','<svg><image href="/unread-activation.svg"></image></svg>','<video src="/unread-activation.mp4"></video>','<canvas aria-label="Unread activation content"></canvas>'])test('unrecognized activation descendant is held: '+markup,()=>held(replace(label.sourceEnd,label.sourceEnd,markup)))
test('hidden empty descendant is not equal to an absent authored visual node',()=>held(replace(label.sourceEnd,label.sourceEnd,'<span hidden></span>')))
for(const [name,body,qualified,count]of[
 ['label hidden',attribute(label,'hidden'),5,1],['label inert',attribute(label,'inert'),5,1],['label aria hidden',attribute(label,'aria-hidden="true"'),5,1],['all labels hidden',allLabels('hidden'),0,7],['genuine',html,6,0],['unrelated decoration',style('.unrelated-label-decoration{display:none}'),6,0],
])test('registered label boundary preserves raw opening/closing and holds: '+name,async()=>{
 let reads=0;const jobs=await createCatalogScraper(getScraperCatalog().find(p=>p.source==='infocuspinnovations')).run({requestIntervalMs:0,fetchImpl:async(url,init)=>{const i=reads++%4,p=fixture.originals[i];assert.equal(url,p.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return Object.defineProperty(new Response(i===1?body:texts[i],{status:200,headers:p.headers}),'url',{value:p.finalUrl})}}),audit=jobs.nativeCollectionEvidence
 assert.equal(reads,8);assert.equal(jobs.length,qualified);assert.equal(audit.heldRecords.length,count);assert.equal(audit.fullNativeModelClosingEqual,true);assert.equal(audit.opening.originals[1].body,body);assert.equal(audit.closing.originals[1].body,body);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
})
