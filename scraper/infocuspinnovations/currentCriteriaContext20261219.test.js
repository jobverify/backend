import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readCurrentPublisher,readCurrentBoard,reconcileCurrentModels} from './currentModels20261219.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url)))),decode=p=>Buffer.from(p.bodyBase64,'base64').toString(),html=decode(fixture.originals[1]),native=readCurrentBoard(decode(fixture.originals[2])),doc=readNativeDocument(html,{sourceRanges:true})
const all=n=>[n,...n.children.filter(c=>typeof c!=='string').flatMap(all)],has=(n,c)=>(n.attrs.class??'').split(/\s+/).includes(c),card=doc.nodes(n=>has(n,'job-card'))[0],panel=all(card).find(n=>has(n,'job-details')),desc=all(panel).find(n=>has(n,'job-desc')),application=all(panel).find(n=>n.tag==='a'),target=panel.attrs.id.slice('job-details-'.length)
const replace=(start,end,value)=>html.slice(0,start)+value+html.slice(end),insert=(at,value)=>replace(at,at,value),style=css=>html.replace('</head>','<style>'+css+'</style></head>')
const run=body=>reconcileCurrentModels(readCurrentPublisher(body,'careers'),native)
test('InfoCusp original declared panel activation retains six full India roles and the foreign observation',()=>{
 const result=run(html);assert.equal(result.qualified.length,6);assert.equal(result.heldRecords.length,0);assert.equal(result.foreignRecords.length,1);assert.ok(result.qualified.every(r=>r.card.criteria.sourceDetailComplete))
})
for(const [name,markup]of[
 ['image','<p><img src="https://www.infocusp.com/mandatory-full-requirements.png" alt=""></p>'],
 ['SVG image','<svg><image href="https://www.infocusp.com/mandatory-full-requirements.svg"></image></svg>'],
 ['picture source','<picture><source srcset="/mandatory-full-requirements.png"></picture>'],
 ['video criteria','<video src="/full-requirements.mp4"></video>'],
 ['audio criteria','<audio src="/full-requirements.mp3"></audio>'],
 ['canvas criteria','<canvas aria-label="Additional mandatory requirements"></canvas>'],
 ['background image','<span style="background-image:url(/requirements.png)"></span>'],
 ['object criteria','<object data="/requirements.pdf"></object>'],
])test('InfoCusp holds unread '+name+' in the complete criteria tree and preserves healthy siblings',()=>{
 const body=insert(desc.sourceCloseStart,markup),result=run(body);assert.equal(result.qualified.length,5);assert.ok(!result.qualified.some(r=>r.card.jobId===target));assert.equal(result.heldRecords.length,1);assert.equal(result.heldRecords[0].jobId,target);assert.ok(result.heldRecords[0].card.raw.includes(markup));assert.equal(result.foreignRecords.length,1)
})
for(const attributes of['hidden','inert','aria-hidden="true"','style="display:none"','style="opacity:0"'])test('InfoCusp holds an application with ancestor '+attributes,()=>{
 const original=html.slice(application.sourceStart,application.sourceEnd),body=replace(application.sourceStart,application.sourceEnd,'<div '+attributes+'>'+original+'</div>'),result=run(body);assert.equal(result.qualified.length,5);assert.equal(result.heldRecords[0]?.jobId,target);assert.ok(result.heldRecords[0].card.raw.includes('<div '+attributes+'>'));assert.equal(result.foreignRecords.length,1)
})
for(const [name,css,qualified]of[
 ['global hidden criteria','.job-desc{display:none!important}',0],
 ['global hidden application','.job-details a{display:none!important}',0],
 ['one hidden criteria','#'+panel.attrs.id+' .job-desc{visibility:hidden}',5],
 ['one hidden application','#'+panel.attrs.id+' a{opacity:0}',5],
 ['one hidden list item','#'+panel.attrs.id+' .job-desc li:nth-child(2){display:none}',5],
])test('InfoCusp retains document CSS context for '+name,()=>{
 const result=run(style(css));assert.equal(result.qualified.length,qualified);assert.ok(result.heldRecords.some(r=>r.jobId===target));assert.ok(result.heldRecords.every(r=>r.card.raw&&r.nativeRecord))
})
test('InfoCusp does not discard healthy criteria for unrelated decorative hiding',()=>{
 const result=run(style('.unrelated-footer-note{display:none}'));assert.equal(result.qualified.length,6);assert.equal(result.heldRecords.length,0)
})
test('InfoCusp holds unread criteria media adjacent to the owned description',()=>{
 const markup='<img src="/additional-role-criteria.png" alt="">',result=run(insert(desc.sourceEnd,markup));assert.equal(result.qualified.length,5);assert.equal(result.heldRecords[0]?.jobId,target);assert.ok(result.heldRecords[0].card.raw.includes(markup))
})
for(const [name,css]of[
 ['generated criteria image','#'+panel.attrs.id+'::after{content:url(/additional-criteria.png)}'],
 ['CSS criteria background','#'+panel.attrs.id+'{background-image:url(/additional-criteria.png)}'],
 ['imported stylesheet','@import url(/additional-criteria.css);'],
 ['conditional stylesheet','@media(max-width:800px){.job-desc{display:none}}'],
 ['escaped stylesheet property','.job-desc{d\\69splay:none}'],
 ['unmodelled geometry','.job-desc{max-height:0;overflow:hidden}'],
])test('InfoCusp holds scope for unreviewed '+name+' without asserting browser rendering',()=>{
 const result=run(style(css));assert.equal(result.qualified.length,0);assert.equal(result.heldRecords.length,7);assert.ok(result.heldRecords.every(r=>r.holds.some(h=>h.includes('stylesheet context'))));assert.equal(result.foreignRecords.length,0)
})
test('InfoCusp holds a new external stylesheet declaration without fetching it',()=>{
 const result=run(html.replace('</head>','<link rel="stylesheet" href="/additional-criteria.css"></head>'));assert.equal(result.qualified.length,0);assert.equal(result.heldRecords.length,7)
})
test('InfoCusp holds a changed original stylesheet declaration',()=>{
 const result=run(html.replace('/_astro/about-us.D_eRX9xF.css','/_astro/about-us.changed.css'));assert.equal(result.qualified.length,0);assert.equal(result.heldRecords.length,7)
})
test('InfoCusp retains mandatory text outside the description as a role hold',()=>{
 const markup='<p>Mandatory: five additional years of experience.</p>',result=run(insert(desc.sourceEnd,markup));assert.equal(result.qualified.length,5);assert.equal(result.heldRecords[0]?.jobId,target);assert.ok(result.heldRecords[0].card.raw.includes(markup))
})
test('InfoCusp permits only the exact empty decorative separators, not hidden requirements',()=>{
 const separator=all(panel).find(n=>n!==panel&&n.attrs['aria-hidden']==='true'),markup='Mandatory additional qualification',result=run(insert(separator.sourceCloseStart,markup));assert.equal(result.qualified.length,5);assert.equal(result.heldRecords[0]?.jobId,target);assert.ok(result.heldRecords[0].card.raw.includes(markup))
})
