import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createAxisEnergyScraper,extractListings,pageIndicatesJobs,CAREER_PAGE_URL} from './script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
const packet=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261129.json.gz',import.meta.url)))),bytes=Buffer.from(packet.bodyBase64,'base64'),html=bytes.toString('utf8'),sha=b=>createHash('sha256').update(b).digest('hex')
assert.equal(sha(bytes),packet.bodySHA256)
const document=readNativeDocument(html,{sourceRanges:true}),blocks=document.nodes(n=>document.hasClass(n,'job-listing'))
assert.equal(blocks.length,3)
function replaceRange(node,replacement){return html.slice(0,node.sourceStart)+replacement+html.slice(node.sourceEnd)}
function locationNode(block){return document.nodes(n=>['p','div'].includes(n.tag)&&n.sourceStart>block.sourceStart&&n.sourceEnd<block.sourceEnd&&/^Location\s*:/i.test(document.text(n)))[0]}
function headers(){let result=new Headers();for(const line of Buffer.from(packet.rawHeadersBase64,'base64').toString('latin1').split(/\r?\n/)){if(line.startsWith('HTTP/'))result=new Headers();else{const at=line.indexOf(':');if(at>0)result.append(line.slice(0,at),line.slice(at+1).trim())}}return result}
function response(changes={}){const r=new Response(bytes,{status:changes.status??packet.status,headers:headers()});Object.defineProperty(r,'url',{value:changes.url??packet.finalUrl});return r}
test('the three genuine current vacancy blocks retain raw facts without inferred country, legal employer, full criteria or application identity',()=>{
 const rows=extractListings(html);assert.equal(rows.length,3);assert.deepEqual(rows.map(r=>r.location),['Hyderabad','Adoni, Andhra Pradesh','Hyderabad'])
 for(const row of rows){assert.equal(row.country,null);assert.equal(row.jobDescription,null);assert.equal(row.sourceDetailComplete,false);assert.equal(row.sourceCountryScopeUnresolved,true);assert.equal(row.sourceCompanyScopeUnresolved,true);assert.equal(row.sourceStableVacancyIdentityUnresolved,true);assert.equal(row.requisitionId,null);assert.equal(row.applyUrl,null);assert.equal(row.lifecycleCleanupAllowed,false);assert.equal(row.sourceScopeComplete,false);assert.ok(row.sourceNativeDetailsText.length>300);assert.ok(row.sourceNativeBlockHtml.startsWith('<div class="job-listing">'));assert.equal(row.sourceNativeApplyTargets.length,1);assert.ok(row.sourceNativeApplyTargets[0].startsWith('#elementor-action'))}
 assert.ok(rows[0].sourceNativeDetailsText.includes('ETAP, PSCAD'));assert.ok(rows[1].sourceNativeDetailsText.includes('Handing over the land'));assert.ok(rows[2].sourceNativeDetailsText.includes('procurement plan'))
 assert.ok(rows.every(r=>!r.sourceNativeDetailsText.includes('Apply via the Axis Energy careers page.')))
})
test('the real one-page response through registered dispatch remains three observations with unknown company totals',async()=>{
 let calls=0,audit
 const scraper=createCatalogScraper(getScraperCatalog().find(p=>p.source==='axisenergy'))
 const jobs=await scraper.run({onAudit:a=>{audit=a},requestIntervalMs:0,fetchImpl:async(url,init)=>{calls++;assert.equal(url,CAREER_PAGE_URL);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return response()}})
 assert.equal(calls,1);assert.equal(jobs.length,3);assert.ok(jobs.every(j=>j.country===null&&j.sourceDetailComplete===false&&j.applyUrl===null&&j.requisitionId===null&&j.jobDescription===null))
 const inventory=readInventoryEvidence(jobs);assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.listingComplete,false);assert.equal(inventory.lifecycleCleanupAllowed,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.indiaFacetCount,null)
 const observed=readSourceObservationEvidence(jobs,'axisenergy');assert.equal(observed.observedRecordCount,3);assert.equal(observed.companyIndiaTotal,null);assert.equal(observed.companyGlobalTotal,null);assert.equal(observed.sourceScopeComplete,false);assert.equal(audit.qualifiedIndiaJobs,0);assert.equal(audit.lifecycleCleanupAllowed,false)
})
test('metadata-free callbacks and a result cap cannot create publisher or inventory completeness',async()=>{
 const jobs=await createAxisEnergyScraper({maxJobs:1}).run({fetchText:async()=>html});assert.equal(jobs.length,1);assert.equal(jobs[0].country,null)
 const inventory=readInventoryEvidence(jobs);assert.equal(inventory.firstParty,false);assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null);assert.equal(readSourceObservationEvidence(jobs,'axisenergy').observedRecordCount,3)
})
test('missing native workplace remains null without an India fallback',()=>{
 const node=locationNode(blocks[0]);assert.ok(node);const row=extractListings(replaceRange(node,''))[0];assert.equal(row.location,null);assert.equal(row.country,null);assert.equal(row.jobDescription,null)
})
test('foreign native workplace remains its exact raw text without an India suffix',()=>{
 const node=locationNode(blocks[0]);const row=extractListings(replaceRange(node,'<p><strong>Location:</strong> London, United Kingdom</p>'))[0];assert.equal(row.location,'London, United Kingdom');assert.equal(row.country,null);assert.equal(row.sourceDetailComplete,false)
})
test('inactive ancestors cannot supply current vacancy blocks or a positive jobs signal',()=>{
 let changed=html;for(const block of [...blocks].reverse())changed=changed.slice(0,block.sourceStart)+'<template>'+changed.slice(block.sourceStart,block.sourceEnd)+'</template>'+changed.slice(block.sourceEnd)
 assert.equal(extractListings(changed).length,0);assert.equal(pageIndicatesJobs(changed),false)
})
test('a hidden native location field cannot supply an active workplace fact',()=>{
 const node=locationNode(blocks[0]);const row=extractListings(replaceRange(node,'<div hidden>'+html.slice(node.sourceStart,node.sourceEnd)+'</div>'))[0];assert.equal(row.location,null);assert.equal(row.country,null)
})
test('missing whole detail content has no synthesized job description or apply instruction',()=>{
 const node=document.nodes(n=>document.hasClass(n,'job-details')&&n.sourceStart>blocks[0].sourceStart&&n.sourceEnd<blocks[0].sourceEnd)[0];const row=extractListings(replaceRange(node,''))[0];assert.equal(row.jobDescription,null);assert.equal(row.sourceNativeDetailsText,null);assert.equal(row.sourceDetailComplete,false)
})
test('duplicate title-derived observation identities fail instead of silently inventing distinct native vacancies',()=>{
 assert.throws(()=>extractListings(html+html.slice(blocks[0].sourceStart,blocks[0].sourceEnd)),/duplicate.*identity/i)
})
test('successful HTTP200 at another final URL cannot establish this publisher',async()=>{
 let calls=0;await assert.rejects(createAxisEnergyScraper().run({requestIntervalMs:0,fetchImpl:async()=>{calls++;return response({url:'https://other.example/career/'})}}),/final URL|outside|identity/i);assert.equal(calls,1)
})
