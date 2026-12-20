import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {qualifyHexNativeFeedCriteria,readCurrentHexInventory,inspectCurrentHexRole} from './currentPublished20261120.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-complete-20261220.json.gz',import.meta.url)))),feed='https://api.ashbyhq.com/posting-api/job-board/hex',recordID='5cd0e16b-9f39-4026-a6d0-e9ae7e6ad777',text=packet=>Buffer.from(packet.bodyBase64,'base64').toString(),records=JSON.parse(text(fixture.packets.find(packet=>packet.url===feed))).jobs,inventory=readCurrentHexInventory(text(fixture.packets[0]),{observedAt:fixture.sourceNow}),roles=inventory.cards.map(row=>inspectCurrentHexRole(text(fixture.packets.find(packet=>packet.url===row.url)),row,{observedAt:fixture.sourceNow})),native=records.find(row=>row.id===recordID),own=roles.find(role=>role.nativeApplicationSelector.nativeSelectorID===recordID)
const changed=(row,clause,fields='both')=>({...row,descriptionHtml:row.descriptionHtml+(fields==='plain'?'':'<p>'+clause+'</p>'),descriptionPlain:row.descriptionPlain+(fields==='html'?'':'\n'+clause)})
const held=error=>error?.nativeContradiction===true&&error.lifecycleCleanupAllowed===false&&error.sourceScopeComplete===false
const widening=[
 'Applicants based in India are also eligible for this role.',
 'Candidates residing in India may apply for this position.',
 'We welcome applications from India.',
 'This role can be performed remotely from India.',
 'You may work remotely from India.',
 'You are eligible to work from India.',
 'Candidates are welcome to reside in India.',
 'Applicants from Canada are eligible for this role.',
 'This role is open to applicants worldwide.',
 'Candidates based anywhere may apply for this position.',
 'Applicants based in APAC are eligible for this role.',
 'Eligible applicant locations:\nIndia',
 'Eligible applicant locations: India',
 'Applicant eligibility: India',
 'Eligible applicants: India',
]
for(const clause of widening)test('complete native applicant/work-location scope holds '+clause,()=>{assert.throws(()=>qualifyHexNativeFeedCriteria(changed(native,clause),own,fixture.sourceNow),held)})
for(const fields of ['html','plain'])test('unreconciled India eligibility in '+fields+' criteria alone still holds',()=>{assert.throws(()=>qualifyHexNativeFeedCriteria(changed(native,widening[0],fields),own,fixture.sourceNow),held)})
for(const clause of [
 'Customers in India use Hex to explore their data.',
 'Experience working with customers in India is helpful.',
 'Applicants must be comfortable supporting customers based in India.',
 'Applicants must be able to support customers working from India.',
 'Applicants who support teams based in India are eligible for this role.',
 'We work with remote customer teams in India.',
 'This role supports customers based in India.',
 'Experience recruiting candidates in India is helpful.',
 'Eligible customers in India may apply for our product trial.',
 'Applicants must be based in the United States.',
 'Applicants based in the United States will support customers in India.',
 'Candidates residing in the United States may work with customers in India.',
 'Candidates residing in the United States may apply.',
])test('non-widening full criteria retain original text: '+clause,()=>{const value=qualifyHexNativeFeedCriteria(changed(native,clause),own,fixture.sourceNow);assert.equal(value.endsWith(clause),true)})
test('all genuine complete native descriptions remain qualified without text or record mutation',()=>{
 for(const row of records){const corporate=roles.find(role=>role.nativeApplicationSelector.nativeSelectorID===row.id),before=JSON.stringify(row);assert.equal(typeof qualifyHexNativeFeedCriteria(row,corporate,fixture.sourceNow),'string');assert.equal(JSON.stringify(row),before)}
})
test('registered same-role three-feed India eligibility counterfactual cannot certify zero or cleanup',async()=>{
 let reads=0,mutations=0,error,jobs
 const fetchImpl=async(url,init)=>{const packet=fixture.packets[reads++];assert.ok(packet,'No uncaptured reads');assert.equal(url,packet.url);assert.deepEqual({method:init.method,redirect:init.redirect,credentials:init.credentials,headers:init.headers},packet.request);let body=Buffer.from(packet.bodyBase64,'base64');if(url===feed){const model=JSON.parse(body);model.jobs=model.jobs.map(row=>row.id===recordID?changed(row,widening[0]):row);body=Buffer.from(JSON.stringify(model));mutations++}return Object.defineProperties(new Response(body,{status:packet.status,headers:packet.headers}),{url:{value:packet.finalURL},redirected:{value:packet.redirected}})}
 try{jobs=await createCatalogScraper(getScraperCatalog().find(row=>row.source==='hex')).run({fetchImpl,requestIntervalMs:0,now:fixture.sourceNow})}catch(value){error=value}
 assert.ok(error||readInventoryEvidence(jobs).status!=='verified-empty','Unreconciled applicant scope must not produce configured India-zero')
 if(error)assert.equal(held(error),true);else assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(reads>0);assert.ok(mutations>=1&&mutations<=3)
})
