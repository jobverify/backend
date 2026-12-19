import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-delegated-native-20261218.json.gz', import.meta.url))))
const provider = getScraperCatalog().find(row => row.source === 'ameyo')
const inventoryURL = 'https://app.recruiterbox.com/widget/2176/openings/'
const native = JSON.parse(Buffer.from(fixture.packets.find(row => row.requestedUrl === inventoryURL).bodyBase64, 'base64'))

test('registered current Ameyo recovers all 39 declared India criteria from 47 independently captured responses', async () => {
  let index = 0
  const jobs = await createCatalogScraper(provider).run({ requestIntervalMs: 0, fetchImpl: async (url, init) => {
    const packet = fixture.packets[index++]
    assert.ok(packet, 'No uncaptured read'); assert.equal(url, packet.requestedUrl)
    assert.equal(init.method, packet.method); assert.equal(init.body ?? null, packet.requestBody)
    assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    const body = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(createHash('sha256').update(body).digest('hex'), packet.bodySha256)
    return Object.defineProperty(new Response(body, { status: packet.status, headers: packet.headers }), 'url', { value: packet.responseUrl })
  } })
  assert.equal(index, 47); assert.equal(index, fixture.packets.length)
  assert.equal(native.length, 39); assert.equal(jobs.length, native.length)
  for (const [index, job] of jobs.entries()) {
    const original = native[index]
    assert.equal(job.jobId, String(original.id))
    assert.equal(job.company, 'Exotel Techcom Pvt Ltd'); assert.equal(job.sourceOriginalBrand, 'Ameyo')
    assert.equal(job.country, 'India'); assert.equal(job.sourceDetailComplete, true)
    assert.equal(job.sourceDescription, original.description); assert.equal(job.jobDescription, original.description)
    assert.deepEqual(job.sourceNativeListingRecord, original)
    assert.deepEqual(job.sourceNativeApplicationFields, original.application_fields)
    assert.equal(job.postingDate, null); assert.equal(job.nativePublicationDate, null)
    assert.equal(job.sourceScopeComplete, false); assert.equal(job.lifecycleCleanupAllowed, false)
  }
  const evidence = readInventoryEvidence(jobs), audit = jobs.nativeCollectionEvidence
  assert.equal(evidence.status, 'complete-inventory'); assert.equal(evidence.reportedTotal, 39)
  assert.equal(evidence.indiaFacetCount, 39); assert.equal(evidence.listingComplete, true)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.deepEqual(audit.nativeOpeningInventory.fullRows, native)
  assert.deepEqual(audit.nativeClosingInventory.fullRows, native)
  assert.deepEqual(audit.nativeFinalInventory.fullRows, native)
  assert.equal(audit.companyGlobalTotal, null); assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.finalCensusAfterClosingDetails, true)
})
async function currentReplay(change=()=>{},captured=fixture){let reads=0;const jobs=await createCatalogScraper(provider).run({requestIntervalMs:0,fetchImpl:async(url,init)=>{const packet=(captured.packets??captured.responses)[reads++];assert.ok(packet,'No uncaptured request');assert.equal(url,packet.requestedUrl);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');let html=Buffer.from(packet.bodyBase64,'base64').toString();html=change(html,url,reads)??html;return Object.defineProperty(new Response(html,{status:packet.status,headers:packet.headers}),'url',{value:packet.responseUrl??packet.url})}});return{jobs,reads}}
for(const[format,markup]of[
 ['image','<p><img src="https://other.example/mandatory-eligibility.png" alt="Additional mandatory eligibility requirements"></p>'],
 ['CSS background','<p style="background-image:url(https://other.example/mandatory-eligibility.png);height:600px">Additional mandatory eligibility requirements</p>'],
 ['CSS variable image','<span style="background:var(--mandatory-criteria)">Additional mandatory eligibility requirements</span>'],
 ['attachment link','<p><a href="https://other.example/mandatory-eligibility.pdf">Mandatory eligibility</a></p>'],
 ['unreviewed attribute','<p data-criteria-url="https://other.example/mandatory-eligibility.png">Mandatory eligibility</p>'],
 ['unreviewed class','<p class="mandatory-criteria-media">Mandatory eligibility</p>'],
])test('unread criteria '+format+' holds only its affected native role and preserves every original',async()=>{
 const{jobs,reads}=await currentReplay((html,url)=>{if(url!==inventoryURL)return;const rows=JSON.parse(html);rows.find(r=>r.id===714832).description+=markup;return JSON.stringify(rows)})
 assert.equal(reads,47);assert.equal(jobs.length,38);assert.ok(!jobs.some(job=>job.jobId==='714832'));assert.ok(jobs.every(job=>job.sourceDetailComplete));assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).reportedTotal,39);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 const audit=jobs.nativeCollectionEvidence;assert.equal(audit.criteriaHolds.length,1);assert.equal(audit.criteriaHolds[0].id,714832);assert.equal(audit.criteriaHolds[0].reason,'unread-native-criteria-format-or-media');for(const key of['nativeOpeningInventory','nativeClosingInventory','nativeFinalInventory'])assert.ok(audit[key].fullRows.find(r=>r.id===714832).description.endsWith(markup));assert.ok(audit.criteriaHolds[0].nativeRecord.description.endsWith(markup))
 const table=jobs.find(r=>r.jobId==='708128');assert.ok(table.sourceDescription.includes('<table dir="ltr"'));assert.equal(table.sourceDescription,native.find(r=>r.id===708128).description);assert.deepEqual(table.sourceNativeApplicationFields,native.find(r=>r.id===708128).application_fields)
})
const legacyCapture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-delegation-20261207.json.gz',import.meta.url))))
test('legacy corporate visual authority also rejects a CSS-hidden required Careers handoff',async()=>{await assert.rejects(currentReplay((html,url)=>url==='https://exotel.com/ameyo-contact-center-by-exotel/'?html.replace('</head>','<style>a[href="/about-us/careers/"]{display:none}</style></head>'):html,legacyCapture),/visible.*handoff|handoff.*visible/)})
