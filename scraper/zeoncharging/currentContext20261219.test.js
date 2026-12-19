import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {homepageAuthority} from './homepageAuthority20261206.js'
import {currentNativeAuthority,currentDetailedVacancies,qualifyCurrentDetails} from './currentDetails20261206.js'
import {wholeHeldModel} from './currentModels20261117.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'

const ROOT='https://zeoncharging.com/',BDE=ROOT+'careers/business-development-executive-bde-186007'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-registered-20261219.json.gz',import.meta.url))))
const page=url=>{const packet=capture.packets.find(p=>p.url===url);assert.ok(packet);return{url,text:Buffer.from(packet.bodyBase64,'base64').toString()}}
const body=payload=>html=>html.replace('</body>',payload+'</body>')
const head=payload=>html=>html.replace(/<head\b[^>]*>/,match=>match+payload)
const contexts=[
 ['open declarative shadow',body('<div><template shadowrootmode="open"><img src="x" onerror="window.location=\'/other-jobs\'"></template></div>')],
 ['closed declarative shadow',body('<div><template shadowrootmode="closed"><a href="https://other.invalid/team">Open roles</a></template></div>')],
 ['declarative shadow without a handler',body('<div><template shadowrootmode="open"><slot></slot></template></div>')],
 ['template element handler',body('<template onclick="window.extra=true"><p>Inert children</p></template>')],
 ['valid head script policy',head('<meta http-equiv="Content-Security-Policy" content="script-src \'none\'">')],
 ['valid head refresh policy',head('<meta http-equiv="refresh" content="0;url=https://other.invalid/team">')],
 ['hidden image handler',body('<img hidden src="x" onerror="window.extraHiring=true">')],
 ['hidden classic programme',body('<script hidden>window.extraHiring=true</script>')],
 ['non-recruitment executable URL',body('<a href="javascript:window.extraHiring=true">More</a>')],
 ['new inline CSS media',body('<p style="background-image:url(https://other.invalid/criteria.png)">Details</p>')],
 ['foreign animation context',body('<svg><animate attributeName="href" to="https://other.invalid/team" begin="0s"></animate></svg>')],
 ['new HTML render attribute',html=>html.replace('<main','<main inert')],
 ['data HTML delegate',body('<a href="data:text/html,%3Cscript%3Ewindow.extra=true%3C/script%3E">More</a>')],
 ['template element name context',body('<template id="recruiting"><p>Inert children</p></template>')],
]
for(const [label,change]of contexts)for(const [url,read]of[[ROOT,homepageAuthority],[ROOT+'careers',currentNativeAuthority]])
 test('original active context holds '+label+' on '+url,()=>{const original=page(url),text=change(original.text);assert.notEqual(text,original.text);assert.throws(()=>read({...original,text}),/authority|context|carrier|policy/)})

test('ordinary HTML template content remains inert, including nested declarative-looking content',()=>{
 const payload='<template><meta http-equiv="Content-Security-Policy" content="script-src none"><div><template shadowrootmode="open"><img onerror="window.extra=true" src="x"></template></div><script>window.extra=true</script></template>'
 for(const[url,read]of[[ROOT,homepageAuthority],[ROOT+'careers',currentNativeAuthority]]){
  const original=page(url);assert.deepEqual(read({...original,text:body(payload)(original.text)}),read(original))
 }
})

function replay(change){const calls=[],rounds=new Map();return{calls,fetchImpl:async(url,init)=>{
 assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
 calls.push(url);const round=rounds.get(url)??0;rounds.set(url,round+1);const packets=capture.packets.filter(p=>p.url===url),packet=packets[round];assert.ok(packet,'Only genuine captured request '+url)
 const original=Buffer.from(packet.bodyBase64,'base64').toString(),text=change?.(original,url)??original
 return Object.defineProperty(new Response(text,{status:packet.status,headers:packet.headers}),'url',{value:packet.finalUrl})
}}}
for(const[label,url,change,reads]of[
 ['declarative shadow before native followups',ROOT+'careers',contexts[0][1],5],
 ['native head policy before native followups',ROOT+'careers',contexts[4][1],5],
 ['hidden corporate handler before native acquisition',ROOT,contexts[6][1],2],
])test('registered acquisition holds '+label,async()=>{
 const io=replay((html,current)=>current===url?change(html):html),provider=getScraperCatalog().find(p=>p.source==='zeoncharging')
 await assert.rejects(createCatalogScraper(provider).run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/authority|context|carrier|policy/);assert.equal(io.calls.length,reads)
})

async function qualify(change){
 const collected=await currentDetailedVacancies({read:async url=>page(url)},page(ROOT+'careers'))
 const record=structuredClone(collected.records.find(r=>r.sourceUrl===BDE));change(record.originalSchema)
 const doc=readNativeDocument(page(record.applyUrl).text),form=doc.nodes(n=>n.tag==='form');assert.equal(form.length,1)
 const model={documents:[wholeHeldModel(page(ROOT+'about_us'))],records:[record],details:[wholeHeldModel(page(BDE))],applications:[{nativeId:record.nativeId,originalApplicationForm:form[0]}]}
 return qualifyCurrentDetails(model,structuredClone(model))
}
for(const value of['Tokyo (Japan)','Tokyo, Japan','Tokyo [Japan]','Tokyo / Japan','Tokyo — Japan','Tokyo - Japan','Tokyo: Japan','Toronto (Canada)','Paris; France','Sydney | Australia'])
 test('explicit foreign country contradicts typed IN: '+value,async()=>{
  const result=await qualify(schema=>{schema.jobLocation[0].address.addressLocality=value})
  assert.equal(result.jobs.length,0);assert.equal(result.heldRecords.length,1);assert.equal(result.heldRecords[0].originalSchema.jobLocation[0].address.addressLocality,value)
 })
for(const value of['Tokyo','Japan Nagar','New Zealand Road','Georgia Colony','Indianapolis','Tiruppur (India)'])
 test('country reconciliation does not infer a foreign country from an ordinary locality: '+value,async()=>{
  const result=await qualify(schema=>{schema.jobLocation[0].address.addressLocality=value})
  assert.equal(result.jobs.length,1);assert.equal(result.heldRecords.length,0)
 })
test('foreign country written in region also contradicts typed IN',async()=>{
 const result=await qualify(schema=>{schema.jobLocation[0].address.addressRegion='Province (Canada)'})
 assert.equal(result.jobs.length,0);assert.equal(result.heldRecords.length,1)
})
test('registered contradictory country retains all original evidence and three healthy siblings',async()=>{
 const io=replay((html,url)=>url!==BDE?html:html.replace(/(<script\b[^>]*type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g,(whole,start,json,end)=>{
  const value=JSON.parse(json);for(const row of[value].flat())if(row['@type']==='JobPosting')row.jobLocation[0].address.addressLocality='Tokyo (Japan)';return start+JSON.stringify(value)+end
 })),provider=getScraperCatalog().find(p=>p.source==='zeoncharging'),jobs=await createCatalogScraper(provider).run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
 assert.equal(io.calls.length,36);assert.deepEqual(jobs.map(j=>j.nativeId),['186005','186006','186003'])
 const audit=jobs.nativeCollectionEvidence;assert.equal(audit.observedOriginals.length,36);assert.equal(audit.heldRecords.length,1);assert.equal(audit.heldRecords[0].originalSchema.jobLocation[0].address.addressLocality,'Tokyo (Japan)')
 assert.equal(audit.publicInventoryComplete,false);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 for(const job of jobs){assert.equal(job.sourceDetailComplete,true);assert.equal(job.publicInventoryComplete,false);assert.equal(job.lifecycleCleanupAllowed,false)}
})
