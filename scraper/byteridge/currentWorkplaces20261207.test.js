import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
import {nativePageContract,roleContract,listingContract,LIST_URL,PROXY_URL,jobURL,publicJobURL} from './nativeContract.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-workplaces-20261207.json.gz',import.meta.url))))
const packets=new Map(),body=p=>Buffer.from(p.bodyBase64,'base64')
for(const p of fixture.packets)if(!packets.has(p.requestedUrl))packets.set(p.requestedUrl,p)
const listing=listingContract(JSON.parse(body(packets.get(LIST_URL))),'native'),proxy=listingContract(JSON.parse(body(packets.get(PROXY_URL))),'corporate')
const INTERN='771b4b71-ddb0-401f-a6f6-ccfeb63afc29',AUTOMATION='d098c44f-d3a6-4a6a-82fd-01234860db1b'
function current(id){const row=structuredClone(listing.records.find(r=>r.JobId===id)),dto=JSON.parse(body(packets.get(publicJobURL(id)))),native=nativePageContract(body(packets.get(jobURL(id))).toString(),row);return{row,dto,native,proxy:structuredClone(proxy.records.find(r=>r.JobId===id))}}
const qualify=r=>roleContract(r.row,r.dto,r.native,r.proxy,fixture.capturedAt)
function description(r,from,to){
 const before=r.dto.JobDescriptionV2;r.dto.JobDescriptionV2=before.replaceAll(from,to);assert.notEqual(before,r.dto.JobDescriptionV2)
 if(r.dto.JobDescription?.includes(from))r.dto.JobDescription=r.dto.JobDescription.replaceAll(from,to)
 const own=r.native.posting.description;r.native.posting.description=own.replaceAll(from,to);assert.notEqual(own,r.native.posting.description)
}
function appendDescription(r,html){r.dto.JobDescriptionV2+=html;if(r.dto.JobDescription)r.dto.JobDescription+=html;r.native.posting.description+=html}

test('Current Byteridge workplace fixture retains twenty original opening and closing entities',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.openingAndClosingEntitiesRetained,true);assert.equal(fixture.packets.length,20);assert.equal(packets.size,10)
 for(const p of fixture.packets){assert.equal(body(p).length,p.bytes);assert.equal(createHash('sha256').update(body(p)).digest('hex'),p.sha256);assert.equal(p.status,200)}
})

test('Current Byteridge Hyderabad workplace uses its own role paragraph and explicit schema country while retaining empty native locations',()=>{
 const r=current(INTERN),role=qualify(r)
 assert.equal(role.country,'India');assert.equal(role.job.location,'Hyderabad');assert.equal(role.job.remoteStatus,null)
 assert.equal(r.dto.Location,'[{}]');assert.equal(role.job.nativeSourceRecord.nativeDetail.Location,'[{}]')
 assert.deepEqual(role.job.nativeLocationAddresses,[]);assert.equal(role.job.nativeCountryEvidence.roleLocationLabel,'Hyderabad')
})

test('Current Byteridge Bangalore office qualifier reconciles with the same-role Bengaluru India address without consuming later criteria',()=>{
 const role=qualify(current(AUTOMATION));assert.equal(role.country,'India')
 assert.equal(role.job.location,'Bengaluru, Karnataka, India');assert.equal(role.job.sourceDetailComplete,true)
 assert.equal(role.job.nativeCountryEvidence.roleLocationLabel,'Bangalore (Work From Office – Mandatory)')
 assert.ok(role.job.sourceDescription.includes('Key Responsibilities'))
})

test('Current Byteridge paragraph boundaries do not depend on the following heading vocabulary',()=>{
 const r=current(AUTOMATION);description(r,'Key Responsibilities:','What you will do next:');assert.equal(qualify(r).country,'India')
})
test('Current Byteridge a standalone location heading pairs with its next nonempty value paragraph',()=>{
 const role=qualify(current('b9b2126a-9907-49ac-9e53-64790793e68e'))
 assert.equal(role.country,'India');assert.equal(role.job.sourceDetailComplete,true)
 assert.ok(role.job.sourceDescription.includes('Occasional client-site travel may be required'))
})

test('Current Byteridge a newly explicit foreign workplace cannot borrow the India native address',()=>{
 const r=current(AUTOMATION);description(r,'Bangalore','London, United Kingdom')
 assert.throws(()=>qualify(r),/country conflict|unknown explicit role Location country/)
})

test('Current Byteridge an extra separate unresolved location paragraph is still retained as a hold',()=>{
 const r=current(AUTOMATION);appendDescription(r,'<p>Location: Remote</p>')
 assert.throws(()=>qualify(r),/unknown explicit role Location country|remote role lacks/)
})

test('Current Byteridge an inline second unresolved location cannot hide inside a known paragraph',()=>{
 const r=current(AUTOMATION);description(r,'Bangalore (Work From Office – Mandatory)','Bangalore (Work From Office – Mandatory) Location: Remote')
 assert.throws(()=>qualify(r),/unknown explicit role Location country/)
})

test('Current Byteridge an unreviewed remote modifier cannot be removed as an office qualifier',()=>{
 const r=current(AUTOMATION);description(r,'Bangalore (Work From Office – Mandatory)','Bangalore (Remote worldwide)')
 assert.throws(()=>qualify(r),/unknown explicit role Location country/)
})

test('Current Byteridge city-only empty DTO locations require the original explicit role-owned India schema',()=>{
 const r=current(INTERN);r.native.posting.jobLocation.address.addressCountry='United States';r.native.countries=['United States']
 assert.throws(()=>qualify(r),/typed schema country|country conflict/)
})

test('Current Byteridge an unknown city cannot borrow the empty-location India schema fallback',()=>{
 const r=current(INTERN);description(r,'Hyderabad','Unknown Workplace')
 assert.throws(()=>qualify(r),/empty native location|unreviewed.*workplace/)
})
