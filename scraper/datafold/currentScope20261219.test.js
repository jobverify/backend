import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {currentNativePacket} from './currentNative20261121.js'
import {readFeed,readBoard,readRole,BOARD,API} from './currentRoleFacts20261121.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-discovery-20261219.json.gz',import.meta.url))))
const body=packet=>Buffer.from(packet.bodyBase64,'base64').toString('utf8')
function models(){
 const feed=readFeed({text:body(fixture.packets.find(p=>p.url===API))})
 const native=currentNativePacket(body(fixture.packets.find(p=>p.url===BOARD)),BOARD,fixture.sourceNow)
 const board=readBoard(native,feed)
 return feed.jobs.map(record=>({record,brief:board.jobPostings.find(r=>r.id===record.id),board,native:currentNativePacket(body(fixture.packets.find(p=>p.url===record.jobUrl)),record.jobUrl,fixture.sourceNow,{role:true})}))
}
function qualify(model){return readRole(model.native,model.record,model.brief,model.board,fixture.sourceNow)}
test('Current discovery retains five genuine originals and distinct capture boundaries',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.packets.length,5);assert.equal(fixture.closingInventoryCaptured,false)
 for(const p of fixture.packets){const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(p.status,200);assert.equal(bytes.length,p.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)}
})
test('Current Europe role retains European Union as named region, not a fabricated country',()=>{
 const role=qualify(models()[0]);assert.equal(role.country,null)
 assert.deepEqual(role.nativeWorkGeography,{primaryCountry:null,countries:[],regions:['European Union'],primaryLocation:'Europe',secondaryLocations:[],explicitlyExcludesIndia:true})
 assert.equal(role.nativeSalary.currency,'EUR');assert.equal(role.nativeSalary.value.minValue,100000)
 assert.equal(role.originalPublicRecord.address.postalAddress.addressCountry,'European Union')
 assert.equal(role.descriptionHTML,role.originalSchema.description)
})
test('Current US and Canada role reconciles both original work/applicant countries and full salary criteria',()=>{
 const role=qualify(models()[1]);assert.equal(role.country,'United States')
 assert.deepEqual(role.nativeWorkGeography,{primaryCountry:'United States',countries:['Canada','United States'],regions:[],primaryLocation:'USA',secondaryLocations:['Canada'],explicitlyExcludesIndia:true})
 assert.equal(role.nativeSalary.currency,'USD');assert.equal(role.nativeSalary.value.maxValue,250000)
 assert.equal(role.originalPublicRecord.secondaryLocations[0].address.postalAddress.addressCountry,'Canada')
})
test('Current Europe criteria cannot fall back to a coherently replaced single-country model',()=>{
 const m=models()[0]
 m.record.location=m.native.model.posting.locationName=m.brief.locationName='USA'
 m.record.address.postalAddress.addressCountry=m.native.schemas[0].jobLocation.address.addressCountry='USA'
 m.native.schemas[0].applicantLocationRequirements.name='USA'
 assert.throws(()=>qualify(m),e=>e.nativeContradiction===true)
})
for(const [name,edit] of[
 ['missing applicant country',m=>m.native.schemas[0].applicantLocationRequirements.pop()],
 ['extra work country',m=>m.record.secondaryLocations[0].address.postalAddress.addressCountry='India'],
 ['secondary brief mismatch',m=>m.brief.secondaryLocations[0].locationName='India'],
 ['salary currency mismatch',m=>m.native.schemas[0].baseSalary.currency='EUR'],
 ['salary interval mismatch',m=>m.native.schemas[0].baseSalary.value.maxValue++],
 ['tier condition added',m=>m.native.model.posting.compensationTiers[0].tierSummary+=' (commission required)'],
])test('Current country-set qualification rejects '+name,()=>{const m=models()[1];edit(m);assert.throws(()=>qualify(m),e=>e.nativeContradiction===true)})
