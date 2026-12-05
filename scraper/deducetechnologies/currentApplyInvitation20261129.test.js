import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createDeduceTechnologiesScraper,hasOfficialHomepageSignal,extractBundleUrl,HOMEPAGE_URL} from './script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
const packets=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-apply-invitation-20261129.json.gz',import.meta.url)))),home=packets.find(p=>p.url===HOMEPAGE_URL),client=packets.find(p=>p.url.endsWith('/assets/index-CUpWknyj.js')),html=Buffer.from(home.bodyBase64,'base64').toString('utf8'),sha=b=>createHash('sha256').update(b).digest('hex'),doc=readNativeDocument(html,{sourceRanges:true})
for(const p of packets){assert.equal(p.status,200);assert.equal(sha(Buffer.from(p.bodyBase64,'base64')),p.bodySHA256)}
function replaceNode(node,value){assert.ok(node);return html.slice(0,node.sourceStart)+value+html.slice(node.sourceEnd??node.sourceOpenEnd)}
function headers(p){let h=new Headers();for(const line of Buffer.from(p.rawHeadersBase64,'base64').toString('latin1').split(/\r?\n/)){if(line.startsWith('HTTP/'))h=new Headers();else{const at=line.indexOf(':');if(at>0)h.append(line.slice(0,at),line.slice(at+1).trim())}}return h}
async function replay({homeHTML=html,clientText=Buffer.from(client.bodyBase64,'base64').toString('utf8'),finalURL,status}={}){
 const calls=[],prior=globalThis.fetch;let audit
 const serve=async(url,init={})=>{calls.push({url,init});const p=url===HOMEPAGE_URL?home:url===client.url?client:null;assert.ok(p,'Unexpected route');const response=new Response(url===HOMEPAGE_URL?homeHTML:clientText,{status:status??p.status,headers:headers(p)});Object.defineProperty(response,'url',{value:finalURL??p.finalUrl});return response}
 globalThis.fetch=serve
 try{const jobs=await createCatalogScraper(getScraperCatalog().find(p=>p.source==='deducetechnologies')).run({softFailureRecovery:false,onAudit:a=>{audit=a},fetchImpl:(...args)=>serve(...args),requestIntervalMs:0});return{jobs,calls,audit}}finally{globalThis.fetch=prior}
}
test('the genuine attributed title and active publisher metadata bind the exact current module',()=>{
 assert.equal(hasOfficialHomepageSignal(html),true);assert.equal(extractBundleUrl(html),client.url)
})
test('actual registered current source returns only an unqualified hiring-signal audit and unknown company inventory',async()=>{
 const{jobs,calls,audit}=await replay();assert.equal(jobs.length,0);assert.deepEqual(calls.map(c=>c.url),[HOMEPAGE_URL,client.url]);assert.ok(calls.every(c=>c.init.method==='GET'&&c.init.redirect==='manual'&&c.init.credentials==='omit'))
 const inventory=readInventoryEvidence(jobs);assert.equal(inventory.status,'discovery-only');assert.equal(inventory.surface,HOMEPAGE_URL);assert.equal(inventory.firstParty,true);assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.indiaFacetCount,null);assert.equal(inventory.lifecycleCleanupAllowed,false)
 const observed=readSourceObservationEvidence(jobs,'deducetechnologies');assert.equal(observed.recordKind,'hiring-signals');assert.equal(observed.observedRecordCount,1);assert.equal(observed.observedVacancyCount,0);assert.equal(observed.companyIndiaTotal,null);assert.equal(observed.companyGlobalTotal,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(audit.applicationInteractions,0);assert.equal(audit.applicationURLRead,false);assert.equal(audit.websiteJavaScriptExecuted,false)
})
test('an inert original title, canonical, metadata or module cannot supply active publisher identity',()=>{
 const nodes=[doc.nodes(n=>n.tag==='title')[0],doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical')[0],doc.nodes(n=>n.tag==='meta'&&n.attrs.name==='description')[0],doc.nodes(n=>n.tag==='meta'&&n.attrs.property==='og:description')[0],doc.nodes(n=>n.tag==='script'&&n.attrs.type==='module')[0]]
 for(const node of nodes){const raw=html.slice(node.sourceStart,node.sourceEnd??node.sourceOpenEnd);assert.equal(hasOfficialHomepageSignal(replaceNode(node,'<template>'+raw+'</template>')),false,node.tag)}
})
test('ambiguous or foreign canonical and module declarations remain unqualified',()=>{
 const module=doc.nodes(n=>n.tag==='script'&&n.attrs.type==='module')[0],canonical=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical')[0]
 for(const changed of[replaceNode(canonical,'<link rel="canonical" href="https://other.example/">'),html.replace('</head>','<link rel="canonical" href="https://www.deducetechnologies.com/"></head>'),replaceNode(module,'<script type="module" src="https://other.example/assets/index-CUpWknyj.js"></script>'),html.replace('</head>','<script type="module" src="/assets/index-other.js"></script></head>')])assert.equal(hasOfficialHomepageSignal(changed),false)
 for(const suffix of['?v=2','#main'])assert.equal(extractBundleUrl(replaceNode(module,'<script type="module" src="/assets/index-CUpWknyj.js'+suffix+'"></script>')),null)
})
test('the whole native programme must match even when apply-only keywords remain',async()=>{
 const original=Buffer.from(client.bodyBase64,'base64').toString('utf8');await assert.rejects(replay({clientText:original+'\n'}),/whole native apply-invitation programme changed/)
})
test('changed generic form identity cannot be admitted as a new native recruiting surface',async()=>{
 const original=Buffer.from(client.bodyBase64,'base64').toString('utf8');const changed=original.replace('1FAIpQLSdpIy90cZXf1CeK36yWfJ4GxcNCsnGa_6hWoQiLQcxOVBtcdg','OTHER_FORM');assert.notEqual(changed,original);await assert.rejects(replay({clientText:changed}),/whole native apply-invitation programme changed/)
})
test('metadata-free current callbacks retain unknown publisher authority and no company totals',async()=>{
 const jobs=await createDeduceTechnologiesScraper().run({fetchText:async url=>url===HOMEPAGE_URL?html:Buffer.from(client.bodyBase64,'base64').toString('utf8')});assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).firstParty,false);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readSourceObservationEvidence(jobs,'deducetechnologies').companyIndiaTotal,null)
})
test('metadata-free audit retains its actual observed form target without substituting the known current form',async()=>{
 const original=Buffer.from(client.bodyBase64,'base64').toString('utf8'),changed=original.replace('1FAIpQLSdpIy90cZXf1CeK36yWfJ4GxcNCsnGa_6hWoQiLQcxOVBtcdg','CONTROL_ONLY_FORM')
 const jobs=await createDeduceTechnologiesScraper().run({fetchText:async url=>url===HOMEPAGE_URL?html:changed});assert.equal(readInventoryEvidence(jobs).firstParty,false);assert.equal(jobs.nativeCollectionEvidence.currentWholeProgrammeVerified,false);assert.equal(jobs.nativeCollectionEvidence.sourceNativeRaw[0].declaredTarget,'https://docs.google.com/forms/d/e/CONTROL_ONLY_FORM/viewform')
})
test('injected foreign final URL and HTTP403 controls cannot become an empty inventory',async()=>{
 await assert.rejects(replay({finalURL:'https://other.example/'}),/final URL|outside/i)
 await assert.rejects(replay({status:403}),error=>error.status===403&&error.abortRetries===true)
})
