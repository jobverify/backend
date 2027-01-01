import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run,NATIVE_CONFIG} from './script.js'
import {parseRmkListing,readRmkLocationCountry} from '../../scraper-support/shared/successFactorsRmk.js'
import {parseNativeRole} from '../../scraper-support/shared/rmkNativePair.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'

const fixture=JSON.parse(readFileSync(new URL('./fixtures/countryHold20261220.json',import.meta.url)))
const read=key=>{
 const item=fixture[key],bytes=gunzipSync(Buffer.from(item.gzipBase64,'base64'))
 assert.equal(bytes.length,item.bytes)
 assert.equal(createHash('sha256').update(bytes).digest('hex'),item.sha256)
 return bytes.toString('utf8')
}
const listingHTML=read('currentListing'),unknownDetail=read('currentUnknownDetail'),indiaDetail=read('indiaDetail')
const india=fixture.indiaRow,search=NATIVE_CONFIG.origin+'/search/',unknownId='1459554900'
const doc=document(listingHTML),unknownNode=doc.nodes(n=>n.tag==='tr'&&n.attrs.class?.split(/\s+/).includes('data-row')).find(n=>doc.text(n).includes('Abidjan, Abidjan, CDI'))
assert.ok(unknownNode)
const unknownRow=doc.outer(unknownNode)
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const indiaRow=`<tr class="data-row"><td><a class="jobTitle-link" href="${escape(india.sourceUrl)}">${escape(india.title)}</a></td><td><span class="jobLocation">${escape(india.locations[0])}</span></td></tr>`
const page=(rows,start=1,total=rows.length)=>`<script>var x={"ssoCompanyId":"Hersheys"}</script><span class="paginationLabel">Results <b>${start} – ${start+rows.length-1}</b> of <b>${total}</b></span><table>${rows.join('')}</table>${start+rows.length-1<total?`<a href="?startrow=${start+rows.length-1}">Next</a>`:''}`
const replay=(rows,change=packet=>packet)=>{
 const requests=[]
 let attempt=0
 return {requests,now:'2026-12-20T17:06:00.000Z',fetchText:async url=>{
  requests.push(url)
  let body
  if(url===NATIVE_CONFIG.home){attempt++;body=`<a href="${NATIVE_CONFIG.origin}/">Careers</a>`}
  else if(url===NATIVE_CONFIG.origin+'/')body='<a href="/search/">Search all jobs</a>'
  else if(url===search)body=page(rows)
  else if(url===india.sourceUrl)body=indiaDetail
  else if(url.endsWith('/'+unknownId+'/'))body=unknownDetail
  else assert.fail('Unapproved or held detail read: '+url)
  return change({url,body,attempt}).body
 }}
}

test('the exact Hershey CDI row stays unknown in the listing and its typed detail establishes a foreign worksite',()=>{
 assert.throws(()=>parseRmkListing(listingHTML,NATIVE_CONFIG),/Unknown native location country/)
 const parsed=parseRmkListing(listingHTML,NATIVE_CONFIG,{holdUnknownCountries:true})
 assert.equal(parsed.jobs.length,25)
 const held=parsed.jobs.find(row=>row.jobId===unknownId)
 assert.equal(held.country,null)
 assert.equal(held.countryCode,null)
 assert.equal(held.nativeCountryUnresolved,true)
 assert.match(held.nativeListingRowContentHTML,/Abidjan, Abidjan, CDI/)
 assert.equal(parsed.jobs.filter(row=>row.countryCode).length,24)
 const detailDoc=document(unknownDetail)
 assert.deepEqual(detailDoc.nodes(n=>n.attrs.itemprop==='addressCountry').map(n=>n.attrs.content),['CD'])
 assert.match(detailDoc.text(detailDoc.root),/Côte d'Ivoire/)
 const assessed=parseNativeRole(unknownDetail,held,NATIVE_CONFIG)
 assert.equal(assessed.reason,'native-addresses-all-outside-India')
 assert.equal(assessed.nativeAddresses[0].nativeCountryCode,'CD')
 assert.equal(assessed.nativeReviewedListingLocation,'Abidjan, Abidjan, CDI')
})

test('strict RMK country callers still reject unrecognized countries and retain normal codes',()=>{
 assert.throws(()=>readRmkLocationCountry('Abidjan, Abidjan, CDI'),/Unknown native location country/)
 for(const [location,country]of [['Mumbai, MH, IN','IN'],['United States, US','US'],['India','IN'],['Sao Paulo, BR, 01.234-567','BR']])assert.equal(readRmkLocationCountry(location),country)
 assert.throws(()=>parseRmkListing(page([unknownRow]),{...NATIVE_CONFIG,source:'hubbell'}),/Unknown native location country/)
})

test('registered Hershey returns the same India role once the CDI detail corroborates the non-India worksite',async()=>{
 const io=replay([indiaRow,unknownRow]),jobs=await run(io)
 const baseline=await run(replay([indiaRow,unknownRow.replaceAll('Abidjan, Abidjan, CDI','Abidjan, Abidjan, US')]))
 assert.deepEqual([...jobs],[...baseline])
 assert.equal(jobs.length,1)
 assert.equal(jobs[0].sourceDetailComplete,true)
 const audit=jobs.nativeCollectionEvidence
 assert.deepEqual(audit.nativeCountryHolds,[])
 assert.equal(audit.reviewedForeignWorksites[0].publicId,unknownId)
 assert.equal(audit.reviewedForeignWorksites[0].nativeAddresses[0].nativeCountryCode,'CD')
 assert.equal(io.requests.some(url=>url.includes('/'+unknownId+'/')),true)
 const evidence=readInventoryEvidence(jobs)
 assert.equal(evidence.indiaFacetCount,1)
 assert.equal(evidence.reportedTotal,2)
 assert.equal(evidence.listingComplete,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('country-unknown grouped rows are held without an unqualified detail request',async()=>{
 const grouped=unknownRow.replaceAll('Abidjan, Abidjan, CDI','Abidjan, Abidjan, CDI <small>+1 more…</small>')
 const io=replay([indiaRow,grouped]),jobs=await run(io)
 assert.equal(jobs.length,1)
 assert.equal(jobs.nativeCollectionEvidence.nativeCountryHolds[0].expectedLocationCount,2)
 assert.equal(io.requests.some(url=>url.includes('/'+unknownId+'/')),false)
})

test('a country-held-only collection is an unknown inventory, never verified zero',async()=>{
 const otherLabel=unknownRow.replaceAll('Abidjan, Abidjan, CDI','Abidjan, Abidjan, Unknown')
 const jobs=await run(replay([otherLabel])),evidence=readInventoryEvidence(jobs)
 assert.equal(jobs.length,0)
 assert.equal(jobs.nativeCollectionEvidence.nativeCountryHolds.length,1)
 assert.equal(evidence.status,'coverage-gap')
 assert.equal(evidence.indiaFacetCount,null)
 assert.equal(evidence.listingComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('Hershey holds a CDI row if its detail unexpectedly supplies an India address',async()=>{
 const jobs=await run(replay([unknownRow],packet=>packet.url.endsWith('/'+unknownId+'/')
  ?{...packet,body:packet.body.replace(/(itemprop="addressCountry" content=")CD(")/,'$1IN$2')}:packet))
 assert.equal(jobs.length,0)
 assert.equal(jobs.nativeCollectionEvidence.nativeCountryHolds[0].detailInspected,true)
 assert.equal(jobs.nativeCollectionEvidence.nativeCountryHolds[0].nativeAddresses[0].nativeCountryCode,'IN')
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
})

test('country hold opt-in does not relax tenant, unique IDs or pagination checks',()=>{
 for(const html of [page([unknownRow]).replace('Hersheys','wrong-tenant'),page([unknownRow,unknownRow]),page([unknownRow]).replace('of <b>1</b>','of <b>0</b>')])assert.throws(()=>parseRmkListing(html,NATIVE_CONFIG,{holdUnknownCountries:true}))
})

test('changed held row at closing still rejects the collection',async()=>{
 let searches=0
 const io=replay([indiaRow,unknownRow],packet=>{
  if(packet.url===search&&++searches===2)return{...packet,body:packet.body.replaceAll('Abidjan, Abidjan, CDI','Abidjan, Abidjan, US')}
  return packet
 })
 await assert.rejects(run(io),/inventory changed during capture/)
})

test('a reconciled restart keeps both the corroborated foreign worksite and discarded-pass evidence',async()=>{
 let searches=0
 const next=NATIVE_CONFIG.origin+'/search?startrow=1'
 const io=replay([indiaRow,unknownRow])
 const original=io.fetchText
 io.fetchText=async url=>{
  if(url===search){searches++;return page([indiaRow],1,2)}
  if(url===next){io.requests.push(url);return page([unknownRow],2,searches===1?3:2)}
  return original(url)
 }
 const jobs=await run(io)
 assert.equal(jobs.length,1)
 assert.equal(jobs.nativeCollectionEvidence.nativeCountryHolds.length,0)
 assert.equal(jobs.nativeCollectionEvidence.reviewedForeignWorksites.length,1)
 assert.equal(jobs.nativeCollectionEvidence.nativeCaptureAttempts.length,2)
 assert.equal(jobs.nativeCollectionEvidence.nativeCaptureAttempts[0].status,'discarded-inventory-change')
})
