import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {createDatafoldScraper} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-complete-20261219.json.gz',import.meta.url))))
async function replay(sentence,{us=false}={}){
 const anchor=us?'Remote, based in the US or Canada.':'Remote, based in Europe.'
 let changed=0,calls=0
 const packets=capture.packets.map(p=>{const text=Buffer.from(p.bodyBase64,'base64').toString(),next=sentence?text.replaceAll(anchor,anchor+' '+sentence):text;if(next!==text)changed++;return{...p,text:next}})
 if(sentence)assert.equal(changed,5,'Coherently modify both full-role/feed phases and final feed before execution')
 try{
  const jobs=await createDatafoldScraper().run({requestIntervalMs:0,now:capture.at,fetchImpl:async(url,init)=>{
   const p=packets[calls++];assert.ok(p,'Only captured public read slots');assert.equal(url,p.url);assert.equal(init.method,p.method);assert.equal(init.body??null,p.requestBody);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
   return Object.defineProperty(new Response(p.text,{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
  }})
  return{jobs,calls,changed,inventory:readInventoryEvidence(jobs)}
 }catch(error){return{error,calls,changed}}
}
for(const sentence of[
 'Applicants based anywhere in Asia are also eligible.',
 'Applicants based anywhere in APAC are also eligible.',
 'Applicants based anywhere in Asia-Pacific are also eligible.',
 'Applicants based anywhere in Asia Pacific are also eligible.',
 'Applicants based anywhere in South Asia are also eligible.',
 'Applicants based anywhere in APJ are also eligible.',
 'Applicants may work globally.',
 'Applicants may work from any country.',
 'Applicants may work from the fictional Northern Archipelago.',
 'Candidates residing outside Europe are welcome to apply.',
 'You can work from any location.',
 'This position is open to applicants in all territories.',
 'Location: unrestricted.',
 'Remote, with no geographic restrictions.',
 'Applicants must be based in Europe or another country.',
 'Applicants must be based in Europe, including locations beyond the European Union.',
 'Candidates can reside in APAC.',
 'Work is permitted from any region.',
 'Employees are permitted to work across borders.',
 'Geographical eligibility is unrestricted.',
 'Remote (APAC).',
 'Flexible location.',
 'Location-agnostic hiring.',
])test('Written eligibility with unresolved scope cannot authorize zero/cleanup: '+sentence,async()=>{
 const r=await replay(sentence);assert.ok(r.error,'Unreconciled eligibility must not return any zero-inventory result')
 assert.equal(r.error.nativeContradiction,true);assert.equal(r.jobs,undefined);assert.equal(r.inventory,undefined);assert.ok(r.calls<=4,'Stop at the affected full role before query/closing acquisition')
})
for(const [sentence,options]of[
 ['',{}],
 ['Applicants must be based in the European Union.',{}],
 ['Applicants based anywhere in Europe are also eligible.',{}],
 ['Candidates located within the European Union are eligible.',{}],
 ['Our product supports customers globally.',{}],
 ['Applicants must be based in the US or Canada.',{us:true}],
 ['Applicants based in Canada are also eligible.',{us:true}],
 ['Candidates must reside in the United States.',{us:true}],
])test('Native same-scope eligibility remains qualified: '+(sentence||'genuine unchanged'),async()=>{
 const r=await replay(sentence,options);assert.ifError(r.error);assert.equal(r.calls,18);assert.equal(r.jobs.length,0);assert.equal(r.inventory.status,'verified-empty');assert.equal(r.inventory.lifecycleCleanupAllowed,true)
 assert.equal(r.jobs.nativeCollectionEvidence.sourceCompanyWideScopeComplete,false)
})
