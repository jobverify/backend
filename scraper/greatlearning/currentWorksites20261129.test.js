import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
import {HOME,CAREERS,readPublisher,reconcilePublisher,readIndex,verifyCSS} from './currentDeclarations.js'
import {readRole} from './currentModels.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261129/current-native.json.gz',import.meta.url))))
const sha=b=>createHash('sha256').update(b).digest('hex'),at='2026-11-29T00:00:00.000Z'
const packet=(url,phase='opening')=>{const row=fixture.packets.find(p=>p.url===url&&p.phase===phase);assert.ok(row,url);const bytes=Buffer.from(row.bodyBase64,'base64');assert.equal(sha(bytes),row.storedBodySHA256);return{...row,bytes,text:bytes.toString()}}
const html=packet(CAREERS).text
const nativeNode=(text,predicate)=>{const doc=readNativeDocument(text,{sourceRanges:true});const nodes=doc.nodes(predicate);assert.ok(nodes.length>0);return nodes[0]}
const hasClass=(node,name)=>(node.attrs.class||'').split(/\s+/).includes(name)
const insertInCard=fragment=>{const node=nativeNode(html,n=>hasClass(n,'career-openings__item'));return html.slice(0,node.sourceOpenEnd)+fragment+html.slice(node.sourceOpenEnd)}
const mutatePosting=(text,change)=>{const node=nativeNode(text,n=>n.tag==='script'&&n.attrs.type==='application/ld+json'&&JSON.parse(n.raw)['@type']==='JobPosting'),model=JSON.parse(node.raw);change(model);return text.slice(0,node.sourceOpenEnd)+JSON.stringify(model)+text.slice(node.sourceCloseStart)}

test('current whole Archivo font profiles retain publisher identity and unchanged declared stylesheet',()=>{
 const home=readPublisher(packet(HOME).text,HOME),careers=readPublisher(html,CAREERS);reconcilePublisher(home,careers)
 assert.equal(home.model.name,'Great Learning');assert.equal(careers.model.name,'Great Learning')
 const css=fixture.packets.find(p=>p.phase==='opening'&&p.contentType.startsWith('text/css'));verifyCSS(Buffer.from(css.bodyBase64,'base64'))
})

test('three current cards bind four distinct native per-worksite role URLs without manufacturing an ID',()=>{
 const index=readIndex(html);assert.equal(index.nativeCardCount,3);assert.equal(index.cards.length,4)
 assert.deepEqual(index.cards.slice(0,2).map(c=>c.nativeLocation),['Bangalore','Gurgaon'])
 assert.equal(index.cards[0].title,index.cards[1].title);assert.notEqual(index.cards[0].url,index.cards[1].url)
 assert.deepEqual(index.cards[0].tree,index.cards[1].tree);assert.equal(new Set(index.cards.map(c=>c.url)).size,4)
})

test('complete current opening and closing native models retain four observations and every existing semantic hold',async()=>{
 const used=new Map(),calls=[]
 const jobs=await run({now:at,fetchResponse:async url=>{const count=used.get(url)||0;assert.ok(count<2);used.set(url,count+1);const p=packet(url,count===0?'opening':'closing');calls.push(url);return{status:p.status,finalURL:p.finalURL,contentType:p.contentType,headers:{'content-type':p.contentType},bytes:p.bytes}}})
 assert.equal(calls.length,14);assert.equal(jobs.length,4)
 for(const job of jobs){assert.equal(job.country,'India');assert.equal(job.nativeHiringOrganization.name,'Great Learning');assert.ok(job.jobDescription.length>100)
  assert.equal(job.jobId,null);assert.equal(job.requisitionId,null);assert.equal(job.canonicalRoleURL,null);assert.equal(job.legalEmployer,null)
  assert.equal(job.applicationUrlIsGeneric,true);assert.equal(job.applicationVisited,false);assert.equal(job.activeApplyVerified,false)
  assert.equal(job.sourceScopeComplete,false);assert.equal(job.sourceListingComplete,false);assert.equal(job.lifecycleCleanupAllowed,false)
  assert.deepEqual(job.nativeSourceRecord.roleModel,job.nativeClosingRecord.roleModel)
 }
 assert.equal(jobs.nativeCollectionEvidence.nativeObservedRecords,4);assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false)
})

test('an extra hiding rule cannot borrow the reviewed current font profile',()=>{
 assert.throws(()=>readPublisher(html.replace('</head>','<style>.career-openings__list{display:none}</style></head>'),CAREERS),/renderer style inputs/)
})

test('a current native worksite label outside the explicit role links remains unqualified',()=>{
 const changed=insertInCard('<span class="location-name">Delhi</span>');assert.notEqual(changed,html)
 assert.throws(()=>readIndex(changed),/worksite|location-name/)
})

test('duplicate native URLs across current worksite links remain refused',()=>{
 const link=nativeNode(html,n=>n.tag==='a'&&n.attrs.href==='/careers/gurgaon/assistant-manager-performance-marketing'),opening=html.slice(link.sourceStart,link.sourceOpenEnd)
 const changedOpening=opening.replace(/(\bhref\s*=\s*)(["'])([^"']*)\2/i,(_,prefix,quote)=>prefix+quote+'/careers/bangalore/assistant-manager-performance-marketing'+quote)
 assert.ok(changedOpening!==opening,'The actual current href must be mutated')
 const changed=html.slice(0,link.sourceStart)+changedOpening+html.slice(link.sourceOpenEnd)
 assert.throws(()=>readIndex(changed),/duplicate native publishing identity/)
})

test('an additional duplicate current card title is not confused with one card having two explicit worksites',()=>{
 const first=nativeNode(html,n=>hasClass(n,'career-openings__item')),list=nativeNode(html,n=>hasClass(n,'career-openings__list'))
 const changed=html.slice(0,list.sourceCloseStart)+html.slice(first.sourceStart,first.sourceEnd)+html.slice(list.sourceCloseStart);assert.notEqual(changed,html)
 assert.throws(()=>readIndex(changed),/duplicate native publishing identity/)
})

test('a role literal foreign employer cannot borrow the new worksite binding',()=>{
 const publisher=readPublisher(html,CAREERS),card=readIndex(html).cards[0],changed=mutatePosting(packet(card.url).text,m=>{m.hiringOrganization.name='Foreign employer'})
 assert.throws(()=>readRole(changed,card,publisher,at),/native hiring organization differs/)
})

test('conflicting native role country still produces a held role instead of India',()=>{
 const publisher=readPublisher(html,CAREERS),card=readIndex(html).cards[0],changed=mutatePosting(packet(card.url).text,m=>{m.jobLocation.address.addressCountry='United States'})
 const role=readRole(changed,card,publisher,at);assert.equal(role.eligible,false);assert.equal(role.geo.country,null);assert.equal(role.geo.proof.conflicting,true)
})

test('changed whole native criteria cannot borrow the unchanged visible role',()=>{
 const publisher=readPublisher(html,CAREERS),card=readIndex(html).cards[0],changed=mutatePosting(packet(card.url).text,m=>{m.description+='<p>Additional mandatory criteria.</p>'})
 assert.throws(()=>readRole(changed,card,publisher,at),/whole native listing, responsibilities or qualifications differ/)
})

test('a mismatched literal application declaration cannot borrow the current card',()=>{
 const publisher=readPublisher(html,CAREERS),card=readIndex(html).cards[0],native=packet(card.url).text
 const changed=native.replace(card.applyURL,'https://forms.gle/foreignApplicationDeclaration');assert.notEqual(changed,native)
 assert.throws(()=>readRole(changed,card,publisher,at),/application declaration and card differ/)
})

test('a native deadline before observation remains a held calendar regardless of fresh renderer proof',()=>{
 const publisher=readPublisher(html,CAREERS),card=readIndex(html).cards[0],changed=mutatePosting(packet(card.url).text,m=>{m.validThrough='11/28/2026'})
 const role=readRole(changed,card,publisher,at);assert.equal(role.eligible,false);assert.equal(role.dates.activityProved,false)
})
