import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {getScraperCatalog,createCatalogScraper} from '../providers/index.js'
import {createHiBobNativeInventory} from '../hibob/nativeInventory.js'
import {readInventoryEvidence} from '../utils/inventoryEvidence.js'

const captured=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-public-ats-20261218/choco.json.gz',import.meta.url))))
const careers='https://choco.com/us/careers',board='https://choco.careers.hibob.com/'
const run=async(mutate=()=>{})=>{
 const calls=[],counts=new Map()
 const p=getScraperCatalog().find(row=>row.source==='choco')
 const jobs=await createCatalogScraper(p).run({fetchPage:async(url,options)=>{
 calls.push(url)
 const occurrence=(counts.get(url)||0)+1;counts.set(url,occurrence)
 let data=url===careers?captured.careers:url===board?captured.board:url.endsWith('/api/career-site')?structuredClone(captured.site):url.endsWith('/api/job-ad')?structuredClone(captured.feed):null
 assert.ok(data,'only current declared read-only employer and native feed routes are requested: '+url)
 if(typeof data==='object')assert.equal(options.headers.companyIdentifier,'choco')
 const response={status:200,url,contentType:typeof data==='string'?'text/html':'application/json',html:typeof data==='string'?data:undefined,body:typeof data==='string'?data:JSON.stringify(data)}
 mutate({url,occurrence,response})
 return response
 }})
 return{jobs,calls,evidence:readInventoryEvidence(jobs)}
}

test('Choco uses its current HiBob handoff and reconciles all four typed foreign postings',async()=>{
 const {jobs,calls,evidence}=await run()
 assert.equal(jobs.length,0)
 assert.equal(evidence.listingComplete,true,evidence.reason)
 assert.equal(evidence.reportedTotal,4)
 assert.equal(evidence.indiaFacetCount,0)
 assert.equal(calls.length,8)
 assert.ok(calls.every(url=>!url.includes('ashby')))
})

for(const [label,mutate]of[
 ['hidden location',row=>{row.hideLocationInformation=true}],
 ['conflicting current posting country',row=>{row.postingLocations[0].country='India'}],
 ['unreconciled posting location identity',row=>{row.postingLocations[0].locationId=123}],
 ['additional India alternative',row=>{row.postingLocations.push({...row.postingLocations[0],country:'India',name:'India'})}],
 ['unrecognized posting geography',row=>{row.postingLocations[0].countryRestriction='India'}],
])test('Choco keeps '+label+' incomplete',async()=>{
 const {evidence}=await run(({url,response})=>{if(url.endsWith('/api/job-ad')){const p=JSON.parse(response.body);mutate(p.jobAdDetails[0]);response.body=JSON.stringify(p)}})
 assert.equal(evidence.listingComplete,false)
 assert.equal(evidence.indiaFacetCount,null)
})

test('Choco keeps a changed native client deployment incomplete',async()=>{
 const {evidence}=await run(({url,response})=>{if(url===board)response.body=response.body.replace('main.008af56622d4b0d0.js','main.1111111111111111.js')})
 assert.equal(evidence.listingComplete,false)
 assert.match(evidence.reason,/public-client-contract-changed/)
})

test('an empty custom reviewed HiBob client set cannot disable protocol verification',()=>{
 assert.throws(()=>createHiBobNativeInventory({source:'choco',board,reviewedClientScripts:[]}),/client/)
})

test('Choco keeps changed native field descriptors incomplete',async()=>{
 const {evidence}=await run(({url,response})=>{if(url.endsWith('/api/job-ad')){const p=JSON.parse(response.body);p.jobOpeningMetadata[0].dataPath='other';response.body=JSON.stringify(p)}})
 assert.equal(evidence.listingComplete,false)
 assert.match(evidence.reason,/scope-or-pagination/)
})

test('Choco keeps missing reviewed native field descriptors incomplete',async()=>{
 const {evidence}=await run(({url,response})=>{if(url.endsWith('/api/job-ad')){const p=JSON.parse(response.body);delete p.jobOpeningMetadata;response.body=JSON.stringify(p)}})
 assert.equal(evidence.listingComplete,false)
 assert.match(evidence.reason,/scope-or-pagination/)
})

test('Choco keeps inconsistent native country filter options incomplete',async()=>{
 const {evidence}=await run(({url,response})=>{if(url.endsWith('/api/job-ad')){const p=JSON.parse(response.body);p.filterGroups.countries[0].value='India';response.body=JSON.stringify(p)}})
 assert.equal(evidence.listingComplete,false)
 assert.match(evidence.reason,/filter/)
})
