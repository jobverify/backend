import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as scraper from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {extractionDetailHealth} from '../../scraper-support/utils/extractionDetailHealth.js'
import {analyzePublishableJobs} from '../../scraper-support/utils/publishableJobMetrics.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-contract-20261206.json.gz',import.meta.url))))
globalThis.fetch=()=>{throw Error('Unexpected live request in fixture replay')}
const replay=(change=()=>{})=>{const calls=[];return {calls,requestIntervalMs:0,fetchText:async url=>{
 calls.push({url,method:'GET'});const name=url===scraper.CAREERS_URL?'careers':url===scraper.US_OPENINGS_URL?'us':null
 assert.ok(name,'Only declared current pages');return change(name,fixture[name])||fixture[name]
},fetchJson:async(url,options)=>{
 calls.push({url,method:options.method,body:options.body});assert.equal(options.method,'POST')
 if(url.includes('prod-171.')){assert.equal(options.body,undefined,'Native list POST has no body');return structuredClone(fixture.list)}
 const request=JSON.parse(options.body)
 if(url.includes('prod-125.')){const row=fixture.details.find(r=>r.id===request.cr21b_id);assert.ok(row);return change('detail',structuredClone(row.detail))||structuredClone(row.detail)}
 if(url.includes('prod-133.')){const row=fixture.details.find(r=>r.detail[0]._cr21b_roleid_value===request.cr21b_id);assert.ok(row);return structuredClone(row.roles)}
 throw Error('Only client-declared native APIs')
}}}
test('Systech hydrates the native API and returns the explicit India role with its full description and application',async()=>{
 const options=replay(),jobs=await scraper.run(options)
 assert.equal(jobs.length,1);const row=jobs[0]
 assert.equal(row.title,'Inside Sales Executive - SEA');assert.equal(row.location,'Remote (India-based)');assert.equal(row.country,'India')
 assert.equal(row.sourceNativeCountry,'India');assert.match(row.jobDescription,/Singapore first/)
 assert.match(row.jobDescription,/Responsibilities/);assert.match(row.applyUrl,/^mailto:resumes@systechusa\.com\?subject=/)
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.nativeApiRecordCount,4);assert.equal(audit.nativeUsRecordCount,2);assert.equal(audit.unknownCountryCount,3)
 assert.equal(audit.missingRoleTemplateCount,1);assert.equal(audit.publicInventoryComplete,false)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(extractionDetailHealth(jobs).complete,true,'The returned full role is separate from the source country coverage hold')
 const publication=analyzePublishableJobs(jobs)
 assert.equal(publication.eligibleJobs.length,0);assert.equal(publication.filterCounts.excludedTitle,1)
 assert.ok(options.calls.some(call=>call.url.includes('prod-125.')))
})
test('Systech does not substitute sales markets or company office addresses for a missing role work country',async()=>{
 const options=replay((name,data)=>name==='detail'?data.map(row=>({...row,cr21b_jobdescription:row.cr21b_jobdescription?.replace('Location: Remote (India-based)','Location: Remote')})):data)
 await assert.rejects(scraper.run(options),error=>error.code==='CURRENT_NATIVE_SCOPE_UNRESOLVED'&&error.nativeCollectionEvidence.unknownCountryCount===4)
})
test('Systech contradictory native work countries are held, not coerced to India',async()=>{
 const options=replay((name,data)=>name==='detail'?data.map(row=>({...row,cr21b_jobdescription:row.cr21b_jobdescription?.replace('Location: Remote (India-based)','Location: Bengaluru, Singapore')})):data)
 await assert.rejects(scraper.run(options),error=>error.code==='CURRENT_NATIVE_SCOPE_UNRESOLVED')
})
test('Systech rejects detail identity drift and altered native endpoint control flow',async()=>{
 const wrong=replay((name,data)=>name==='detail'?data.map(row=>({...row,cr21b_jobid:'foreign-id'})):data)
 await assert.rejects(scraper.run(wrong),/identity/i)
 const program=replay((name,data)=>name==='careers'?data.replace("method:'POST'","method:'GET'"):data)
 // The live source uses a spaced method property; alter its actual declaration.
 program.fetchText=async url=>url===scraper.CAREERS_URL?fixture.careers.replace("method: 'POST'","method: 'GET'"):fixture.us
 await assert.rejects(scraper.run(program),/client|program/i)
})
test('Systech stops at the first denied API response without trying remaining detail or role calls',async()=>{
 const calls=[]
 await assert.rejects(scraper.run({requestIntervalMs:0,fetchImpl:async(url)=>{
  calls.push(url);return new Response(url===scraper.CAREERS_URL?fixture.careers:'denied',{status:url===scraper.CAREERS_URL?200:429,headers:{'content-type':'text/html'}})
 }}),error=>error.status===429)
 assert.equal(calls.length,2)
})
