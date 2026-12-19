import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {createMagnitNativeInventory} from './nativeInventory.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const capture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-country-20261206.json.gz',import.meta.url))))
const direct='https://directsource.magnitglobal.com/eu/magnitglobal/jobs'
const read=(mutate=html=>html)=>async url=>{
 if(url==='https://jobs.dayforcehcm.com/api/auth/csrf')throw Error('Verified scope reached current public session')
 const expected=url==='https://globaleur232.dayforcehcm.com/CandidatePortal/en-US/ProUnlimited'?'https://jobs.dayforcehcm.com/prounlimited/CANDIDATEPORTAL':url
 const receipt=capture.responses.find(row=>row.url===expected&&row.status===200)
 assert.ok(receipt,'unexpected request: '+url)
 const body=Buffer.from(receipt.rawBodyBase64,'base64').toString('utf8')
 return {...receipt,body:url===direct?mutate(body):body}
}

test('current no-query DirectSource list with only Poland advances past the old Finland-only filter check',async()=>{
 await assert.rejects(createMagnitNativeInventory().run({fetchPage:read()}),/Verified scope reached current public session/)
})

test('a selected Poland among multiple country options is still filtered',async()=>{
 await assert.rejects(createMagnitNativeInventory().run({fetchPage:read(html=>html.replace(/(<select[^>]+id="inputCountry"[^>]*>)/,'$1<option value="FI" data-cid="74">Finland</option>'))}),/native inventory is filtered/)
})

test('the reviewed Poland country ID cannot be replaced',async()=>{
 await assert.rejects(createMagnitNativeInventory().run({fetchPage:read(html=>html.replace('data-cid="163"','data-cid="999"'))}),/native inventory is filtered/)
})

const replayCurrent=async(mutate)=>{
 const current=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-inventory-20261206.json.gz',import.meta.url))))
 let cursor=0
 const fetchPage=async(url,options)=>{
  let expected=url
  for(;;){
   const receipt=current.responses[cursor++]
   assert.ok(receipt,'unexpected request: '+expected)
   assert.equal(receipt.requestedURL,expected)
   assert.equal(receipt.method,options.method)
   assert.equal(receipt.requestBody,options.body??null)
   if([301,302,303,307,308].includes(receipt.status)){
    expected=new URL(receipt.headers.location,expected).href
    continue
   }
   let body=Buffer.from(receipt.rawBodyBase64,'base64').toString('utf8')
   if(mutate){
    const walk=value=>{
     if(!value||typeof value!=='object')return
     if(value.jobPostingId===7601)mutate(value)
     for(const child of Object.values(value))walk(child)
    }
    if(receipt.contentType.includes('application/json')){
     const data=JSON.parse(body);walk(data);body=JSON.stringify(data)
    }else{
     body=body.replace(/(<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>)([\s\S]*?)(<\/script>)/,
      (_,open,raw,close)=>{const data=JSON.parse(raw);walk(data);return open+JSON.stringify(data)+close})
    }
   }
   return {...receipt,body}
  }
 }
 const jobs=await createMagnitNativeInventory().run({fetchPage,now:()=>current.capturedAt})
 assert.equal(cursor,current.responses.length)
 return jobs
}

test('the exact current inventory excludes the explicitly US-based remote role and completes both India jobs',async()=>{
 const jobs=await replayCurrent()
 assert.deepEqual(jobs.map(job=>job.jobId),['7616','7611'])
 assert.ok(jobs.every(job=>job.country==='India'&&job.sourceDetailComplete===true&&job.sourceScopeComplete===true))
 const inventory=readInventoryEvidence(jobs)
 assert.equal(inventory.listingComplete,true)
 assert.equal(inventory.indiaFacetCount,2)
 assert.equal(inventory.status,'complete-inventory')
})

// The following mutations are synthetic negative controls, never current source evidence.
const replaceLocation=(posting,replacement)=>{
 if(!posting.jobPostingContent)return
 const before=posting.jobPostingContent.jobDescription
 const after=before.split('\n').map(line=>line.includes('<strong>Location:')?replacement:line).join('\n')
 assert.notEqual(after,before,'negative control must replace the captured location paragraph')
 posting.jobPostingContent.jobDescription=after
}
for(const [name,replacement] of [
 ['working hours alone','<p><strong>Location: </strong>Remote- working EST hours</p>'],
 ['a client-country reference','<p>The client is US based and the team works EST hours.</p>'],
 ['an inline-hidden location','<p style="display:none"><strong>Location: </strong>Remote- US Based- working EST hours</p>'],
 ['an inert template location','<template><p><strong>Location: </strong>Remote- US Based- working EST hours</p></template>'],
 ['conflicting workplace paragraphs','<p><strong>Location: </strong>Remote- US Based</p><p><strong>Location: </strong>Remote- India Based</p>'],
])test('Dayforce country remains unresolved for '+name,async()=>{
 const jobs=await replayCurrent(posting=>replaceLocation(posting,replacement))
 assert.deepEqual(jobs.map(job=>job.jobId),['7616','7611'])
 assert.match(readInventoryEvidence(jobs).reason,/native-country-unresolved:dayforce:7601/)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})

test('an explicit India-based workplace retains its native paragraph as country evidence',async()=>{
 const jobs=await replayCurrent(posting=>replaceLocation(posting,'<p><strong>Location: </strong>Remote- India Based- working EST hours</p>'))
 const job=jobs.find(row=>row.jobId==='7601')
 assert.ok(job)
 assert.equal(job.country,'India')
 assert.equal(job.remoteStatus,'Remote')
 assert.equal(job.sourceNativeCountryEvidence.explicitRoleLocation.countryCode,'IN')
 assert.equal(job.sourceNativeCountryEvidence.explicitRoleLocation.sourceField,'jobPostingContent.jobDescription')
 assert.deepEqual(job.sourceNativeCountryEvidence.nativeLocations,[])
 assert.equal(readInventoryEvidence(jobs).indiaFacetCount,3)
})

const indiaLocation={locationId:999,isoCountryCode:'IN',cityName:'Vadodara',stateCode:'GJ',formattedAddress:'Vadodara, Gujarat, India'}
test('a US workplace paragraph cannot override a contradictory typed India location',async()=>{
 await assert.rejects(replayCurrent(posting=>{posting.postingLocations=[indiaLocation]}),/country.*conflict/)
})
test('empty detail locations cannot override a contradictory native listing country',async()=>{
 await assert.rejects(replayCurrent(posting=>{if(!posting.jobPostingContent)posting.postingLocations=[indiaLocation]}),/country\/location.*conflict/)
})
