import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {writtenPlaceCountries,nativeCountryName,constraints} from './currentFacts20261120.js'
import {runCurrentConfiguredBoard,HOME,BOARD,FEED} from './currentConfiguredBoard20261120.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-country-label-20261206.json.gz',import.meta.url))))
const boardRowId='dce2776d-d233-4710-be27-6eddb003cccd'

async function replay(change,{registered=false}={}){
 let count=0,changes=0,harnessError
 const fetchImpl=async(url,init)=>{
  try{
   assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
   assert.equal(init.body,undefined);assert.ok(count<6)
   const packet=fixture.packets[count%3]
   assert.equal(url,packet.requestedUrl)
   let bytes=Buffer.from(packet.bodyBase64,'base64')
   assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.sha256)
   if(count===5&&change){
    const feed=JSON.parse(bytes),row=feed.jobs.find(job=>job.id===boardRowId)
    assert.ok(row)
    const before=JSON.stringify(row);change(row)
    assert.notEqual(JSON.stringify(row),before);changes++
    bytes=Buffer.from(JSON.stringify(feed))
   }
   count++
   return Object.defineProperty(new Response(bytes,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
  }catch(error){harnessError=error;throw error}
 }
 try{
  const provider=getScraperCatalog().find(row=>row.source==='contrastsecurity')
  const run=registered?createCatalogScraper(provider).run:runCurrentConfiguredBoard
  const jobs=await run({fetchImpl,now:fixture.sourceNow,requestIntervalMs:0})
  if(harnessError)throw harnessError
  assert.equal(count,6)
  if(change)assert.equal(changes,1)
  return jobs
 }catch(error){
  if(harnessError)throw harnessError
  if(change)assert.equal(changes,1,'Intended mutation must be reached')
  throw error
 }
}

test('Current capture preserves the actual UK address rejected by the archived country parser',()=>{
 assert.equal(fixture.synthetic,false)
 assert.deepEqual(fixture.packets.map(p=>p.requestedUrl),[HOME,BOARD,FEED])
 assert.ok(fixture.packets.every(p=>p.status===200))
 const feed=JSON.parse(Buffer.from(fixture.packets[2].bodyBase64,'base64'))
 const row=feed.jobs.find(job=>job.id===boardRowId)
 assert.equal(row.address.postalAddress.addressRegion,'Northern Ireland')
 assert.equal(row.address.postalAddress.addressCountry,'United Kingdom')
})

for(const [label,expected] of [
 ['Northern Ireland',['United Kingdom']],
 ['Belfast, Northern Ireland',['United Kingdom']],
 ['Belfast, NORTHERN   IRELAND',['United Kingdom']],
 ['United Kingdom / Northern Ireland',['United Kingdom']],
 ['Ireland',['Ireland']],
 ['Dublin, Ireland',['Ireland']],
 ['Northern Ireland / Ireland',['United Kingdom','Ireland']],
 ['Northern Ireland / Bengaluru, India',['United Kingdom','India']],
 ['Northern India / Ireland',['India','Ireland']],
])test('Country extraction preserves complete place-name meaning: '+label,()=>{
 assert.deepEqual(writtenPlaceCountries(label),expected)
})

test('A region is not accepted as a typed country value',()=>{
 assert.equal(nativeCountryName('Northern Ireland'),null)
})

test('Labelled workplace uses Northern Ireland as a whole place name',()=>{
 constraints([],['Location: Belfast, Northern Ireland'],{employer:'Contrast Security',observedAt:fixture.sourceNow,countryAlternatives:['United Kingdom']})
})

test('Current genuine native rows pass both observations and retain explicit source coverage holds',async()=>{
 const jobs=await replay(),audit=jobs.nativeCollectionEvidence,evidence=readInventoryEvidence(jobs)
 assert.equal(jobs.length,0)
 assert.equal(audit.observations.length,2)
 assert.deepEqual(audit.observations[0].rows.map(row=>row.countries),[['United States'],['United Kingdom']])
 assert.equal(audit.configuredBoardCurrentIndiaJobs,0)
 assert.equal(evidence.listingComplete,true)
 assert.equal(audit.sourceScopeComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('Actual registered source uses the repaired country parser',async()=>{
 const jobs=await replay(undefined,{registered:true})
 assert.equal(jobs.nativeCollectionEvidence.originalResponses.length,6)
 assert.equal(jobs.nativeCollectionEvidence.configuredBoardClosingQualified,true)
})

for(const [label,change] of [
 ['Ireland typed under Northern Ireland',row=>row.address.postalAddress.addressCountry='Ireland'],
 ['actual Ireland region under a UK country',row=>row.address.postalAddress.addressRegion='Ireland'],
 ['additional India in the same region',row=>row.address.postalAddress.addressRegion='Northern Ireland / India'],
 ['unknown country',row=>row.address.postalAddress.addressCountry='Unknown'],
 ['explicit India alias',row=>row.address.postalAddress.countryCode='IN'],
 ['labelled India workplace',row=>row.descriptionHtml='<p>Location: Bengaluru, India</p>'],
])test('Repaired current native country parser still rejects '+label,async()=>{
 await assert.rejects(replay(change),error=>error.nativeContradiction===true&&error.failureKind==='parser_or_contract_error')
})
