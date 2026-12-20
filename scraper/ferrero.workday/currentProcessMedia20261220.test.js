import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {readCountryForm,readIndiaListing,readFerreroRole,JOBS} from './nativeModels.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261220/current-http.json.gz',import.meta.url))))
const page=p=>({status:p.status,url:p.finalURL,contentType:p.headers['content-type'],html:Buffer.from(p.bodyBase64,'base64').toString('utf8')})
const form=readCountryForm(page(fixture.packets.find(p=>p.url===JOBS)))
const row=readIndiaListing(page(fixture.packets.find(p=>p.url===form.indiaURL)),form).rows[0]
const original=page(fixture.packets.find(p=>p.url===row.url)),parsed=document(original.html)
const processes=parsed.nodes(n=>n.attrs.id==='block-ferrerocareers-theme-ourapplicationprocess')
assert.equal(processes.length,1)
const processHTML=parsed.outer(processes[0])
assert.equal(original.html.split(processHTML).length,2)
const model=html=>readFerreroRole({...original,html},row,fixture.observedAt)
const insert=addition=>original.html.replace(processHTML,processHTML.replace('>','>'+addition))
test('complete genuine process preserves all original criteria, identity and authentic expiry',()=>{
 const result=model(original.html)
 assert.equal(result.modelComplete,true);assert.equal(result.id,'79010')
 assert.equal(result.country,'India');assert.equal(result.nativeCountry,'IN')
 assert.equal(result.originalRawHTML,original.html)
 assert.equal(result.criteriaText,result.schema.description)
 assert.deepEqual(result.issues,['native-validThrough-is-past'])
 assert.equal(result.applicationProcess.applicationVisited,false)
})
for(const[name,addition]of[
 ['mandatory image','<img src="/int/en/files/mandatory-role-requirements.png" alt="Additional mandatory role requirements">'],
 ['unlabelled image','<img src="/int/en/files/requirements.png" alt="">'],
 ['responsive media','<picture><source srcset="/int/en/files/requirements.webp"><img src="/int/en/files/requirements.png"></picture>'],
 ['video instructions','<video controls poster="/int/en/files/requirements.png"><source src="/int/en/files/requirements.mp4"></video>'],
 ['audio instructions','<audio controls src="/int/en/files/requirements.mp3"></audio>'],
 ['SVG external image','<svg><image href="/int/en/files/requirements.png"></image></svg>'],
 ['embedded attachment','<embed src="/int/en/files/requirements.pdf">'],
 ['object attachment','<object data="/int/en/files/requirements.pdf"></object>'],
 ['canvas instructions','<canvas aria-label="Additional mandatory role requirements"></canvas>'],
 ['background media','<div style="background-image:url(/int/en/files/requirements.png)"></div>'],
 ['attachment context attribute','<div data-required-document="/int/en/files/requirements.pdf"></div>'],
 ['linked attachment','<a href="/int/en/files/requirements.pdf">Mandatory instructions</a>'],
 ['additional prose','<p>Additional mandatory role requirements apply.</p>'],
])test('holds unread or changed application-process context: '+name,()=>{
 const html=insert(addition);assert.notEqual(html,original.html);assert(html.includes(addition))
 assert.throws(()=>model(html),/application-process/)
})
test('ordinary decorative media outside the role main and process does not grant or deny role authority',()=>{
 const html=original.html.replace('</body>','<aside><img src="/int/en/files/decorative-banner.png" alt="Decorative artwork"></aside></body>')
 assert.notEqual(html,original.html)
 const result=model(html),genuine=model(original.html)
 assert.equal(result.modelComplete,true);assert.equal(result.originalRawHTML,html)
 assert.equal(result.criteriaText,genuine.criteriaText);assert.deepEqual(result.applicationProcess,genuine.applicationProcess)
 assert.deepEqual(result.issues,genuine.issues);assert.equal(result.externalClientRuntimeReviewed,false)
})
test('ordinary text-layout wrapper preserves the same complete native process instructions',()=>{
 const html=insert('<div class="container"><span></span></div>'),result=model(html)
 assert.equal(result.modelComplete,true);assert.deepEqual(result.issues,['native-validThrough-is-past'])
 assert.equal(result.applicationProcess.text,model(original.html).applicationProcess.text)
})
test('registered captured-input collection holds only the affected media role and preserves sibling lifecycle evidence',async()=>{
 const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
 const {readInventoryEvidence}=await import('../../scraper-support/utils/inventoryEvidence.js')
 const {readSourceObservationEvidence}=await import('../../scraper-support/utils/sourceObservationEvidence.js')
 const addition='<img src="/int/en/files/mandatory-role-requirements.png" alt="Additional mandatory role requirements">'
 let calls=0,mutations=0
 const fetchImpl=async(url,init)=>{
  const packet=fixture.packets[calls++];assert(packet,'No uncaptured request');assert.equal(url,packet.url)
  assert.equal(init.method,'GET');assert.equal(init.credentials,'omit')
  let html=Buffer.from(packet.bodyBase64,'base64').toString('utf8')
  if(url===row.url){assert.equal(html,original.html);html=insert(addition);mutations++}
  return Object.defineProperties(new Response(html,{status:packet.status,headers:packet.headers}),{url:{value:packet.finalURL},redirected:{value:packet.redirected}})
 }
 const jobs=await createCatalogScraper(getScraperCatalog().find(p=>p.source==='ferrero')).run({fetchImpl,now:()=>fixture.observedAt})
 const audit=jobs.nativeCollectionEvidence,held=audit.heldRoles.find(r=>r.id===row.id),genuine=model(original.html)
 assert.equal(calls,28);assert.equal(mutations,2);assert.equal(jobs.length,0)
 assert.match(held.reason,/application-process/)
 for(const record of [held.opening,held.closing]){
  assert.equal(record.modelComplete,false);assert.equal(record.id,row.id);assert.deepEqual(record.originalListingRow,row)
  assert.equal(record.originalRawHTML,insert(addition));assert(record.originalRawHTML.includes(genuine.schema.validThrough))
 }
 for(const phase of [audit.openingRoles,audit.closingRoles]){
  const siblings=phase.filter(r=>r.id!==row.id);assert.equal(siblings.length,9)
  for(const sibling of siblings){assert.equal(sibling.modelComplete,true);assert.deepEqual(sibling.issues,['native-validThrough-is-past'])}
 }
 assert.equal(audit.heldRoles.length,11);assert.equal(audit.completeServerPublishedModels,9)
 assert.equal(audit.heldRoles.filter(r=>r.reason==='native-detail-unread-budget').length,1)
 assert.equal(readSourceObservationEvidence(jobs,'ferrero').observedVacancyCount,11)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(audit.companyIndiaZeroProven,false);assert.equal(audit.companyIndiaTotal,null)
})
