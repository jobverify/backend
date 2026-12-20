import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {HOME,BOARD,FEED} from './currentConfiguredBoard20261120.js'
import {writtenPlaceCountries,nativeCountryName} from './currentFacts20261120.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-publication-20261220.json.gz',import.meta.url)))),provider=getScraperCatalog().find(row=>row.source==='contrastsecurity'),at=new Date(fixture.sourceClocks[0].epoch).toISOString(),text=p=>Buffer.from(p.bodyBase64,'base64').toString('utf8'),id='dce2776d-d233-4710-be27-6eddb003cccd'
function collect(change){
 const calls=[];let mutations=0,harnessError
 const promise=createCatalogScraper(provider).run({now:()=>at,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  try{
   const p=fixture.packets[calls.length];assert(p,'No extra read');assert.equal(url,p.url);assert.deepEqual(Object.keys(init).sort(),['credentials','headers','method','redirect','signal']);assert.deepEqual({method:init.method,redirect:init.redirect,credentials:init.credentials,headers:init.headers},p.request);assert.equal(init.body,undefined)
   let body=text(p);if(url===FEED&&change){const model=JSON.parse(body),row=model.jobs.find(row=>row.id===id);assert(row);change(row);body=JSON.stringify(model);mutations++}calls.push(url)
   return Object.defineProperties(new Response(body,{status:p.status,headers:p.headers}),{url:{value:p.finalURL},redirected:{value:p.redirected}})
  }catch(error){harnessError=error;throw error}
 }}).then(jobs=>{if(harnessError)throw harnessError;return jobs})
 return{promise,calls,get mutations(){return mutations}}
}
function append(row,line,{html=true,plain=true}={}){if(html)row.descriptionHtml+='<p>'+line+'</p>';if(plain)row.descriptionPlain+='\n'+line}
test('fresh current country capture preserves all six genuine responses and original Northern Ireland address',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.sourceClocks.length,7);assert.deepEqual(fixture.packets.map(p=>p.url),[HOME,BOARD,FEED,HOME,BOARD,FEED])
 for(const p of fixture.packets){const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(p.status,200);assert.equal(p.finalURL,p.url);assert.equal(bytes.length,p.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)}
 const row=JSON.parse(text(fixture.packets[2])).jobs.find(row=>row.id===id);assert.equal(row.address.postalAddress.addressRegion,'Northern Ireland');assert.equal(row.address.postalAddress.addressCountry,'United Kingdom')
})
test('registered genuine two-role foreign projection preserves company scope and cleanup holds',async()=>{
 const io=collect(),jobs=await io.promise,audit=jobs.nativeCollectionEvidence
 assert.equal(io.calls.length,6);assert.equal(io.mutations,0);assert.equal(jobs.length,0);assert.equal(audit.configuredBoardClosingQualified,true);assert.equal(audit.configuredBoardCurrentIndiaJobs,0);assert.equal(audit.nativeOpeningInventory.length,2);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null);assert.equal(readInventoryEvidence(jobs).listingComplete,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const [label,expected]of[['Northern Ireland',['United Kingdom']],['Belfast, Northern Ireland',['United Kingdom']],['Belfast, NORTHERN   IRELAND',['United Kingdom']],['Northern Ireland / Ireland',['United Kingdom','Ireland']],['Northern Ireland / Bengaluru, India',['United Kingdom','India']]])test('current country extraction preserves whole-place meaning: '+label,()=>{assert.deepEqual(writtenPlaceCountries(label),expected)})
test('Northern Ireland remains a region rather than a typed country',()=>{assert.equal(nativeCountryName('Northern Ireland'),null)})
for(const line of[
 'Applicants based in India are also eligible for this role.',
 'Candidates living in India are welcome to apply.',
 'Applications from India are accepted.',
 'We welcome applications from India.',
 'This role can be based in India.',
 'You may work remotely from India.',
 'Eligible applicant locations: India.',
 'Remote: India.',
 'Applicants based anywhere are eligible.',
])test('ordinary applicant eligibility cannot establish a false foreign-only zero: '+line,async()=>{
 const io=collect(row=>append(row,line));await assert.rejects(io.promise,error=>error.nativeContradiction===true&&error.failureKind==='parser_or_contract_error'&&error.lifecycleCleanupAllowed===false);assert.equal(io.mutations,1);assert.equal(io.calls.length,3)
})
for(const carrier of ['html','plain'])test('independently authored '+carrier+' India eligibility also prevents foreign-only zero',async()=>{
 const io=collect(row=>append(row,'Applicants based in India are also eligible for this role.',{html:carrier==='html',plain:carrier==='plain'}));await assert.rejects(io.promise,error=>error.nativeContradiction===true&&error.lifecycleCleanupAllowed===false);assert.equal(io.mutations,1)
})
for(const line of ['We support customers in India.','Applicants will collaborate with customers in India.','Applicants based in Northern Ireland are eligible for this role.'])test('business geography or matching applicant geography preserves genuine foreign scope: '+line,async()=>{
 const io=collect(row=>append(row,line)),jobs=await io.promise;assert.equal(io.mutations,2);assert.equal(io.calls.length,6);assert.equal(jobs.nativeCollectionEvidence.configuredBoardClosingQualified,true);assert.equal(jobs.length,0);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const line of ['Applicants based in Northern Ireland will support customers in India.','Candidates living in the United Kingdom work with colleagues in India.','We welcome applications from the United Kingdom to support customers in India.','Eligible applicant locations: United Kingdom.'])test('applicant country is separate from later business geography in the same sentence: '+line,async()=>{
 const io=collect(row=>append(row,line)),jobs=await io.promise;assert.equal(io.mutations,2);assert.equal(jobs.nativeCollectionEvidence.configuredBoardClosingQualified,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const line of ['Applicants based in India and the United Kingdom are eligible.','This role is based in India to support customers in the United Kingdom.','Eligible applicant locations:\nIndia.'])test('explicit applicant alternatives or eligibility heading retain the India contradiction: '+line,async()=>{
 const io=collect(row=>append(row,line));await assert.rejects(io.promise,error=>error.nativeContradiction===true&&error.lifecycleCleanupAllowed===false);assert.equal(io.mutations,1)
})
test('a second explicit applicant declaration in the same sentence is also qualified',async()=>{
 const io=collect(row=>append(row,'Applicants based in the United Kingdom are eligible, and candidates based in India are also eligible.'));await assert.rejects(io.promise,error=>error.nativeContradiction===true&&error.lifecycleCleanupAllowed===false);assert.equal(io.mutations,1)
})
