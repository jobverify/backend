import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {createDatafoldScraper} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-complete-20261219.json.gz',import.meta.url))))
async function replay(sentence,{anchor='Remote, based in Europe.',remove=false}={}){
 let changed=0,calls=0
 const packets=capture.packets.map(p=>{
  const original=Buffer.from(p.bodyBase64,'base64').toString();let text=original
  if(sentence||remove){const replacement=remove?'':anchor+' '+sentence
   if(p.url==='https://api.ashbyhq.com/posting-api/job-board/datafold'){const value=JSON.parse(original),role=value.jobs.find(r=>r.id==='32bf7832-3c77-436a-96df-fe75bee2369f');for(const key of['descriptionHtml','descriptionPlain'])role[key]=role[key].replaceAll(anchor,replacement);text=JSON.stringify(value)}
   else if(p.url==='https://jobs.ashbyhq.com/datafold/32bf7832-3c77-436a-96df-fe75bee2369f')text=original.replaceAll(anchor,replacement)
  }
  if(text!==original)changed++;return{...p,text}
 })
 if(sentence||remove)assert.equal(changed,5,'All five native/feed originals change coherently')
 try{const jobs=await createDatafoldScraper().run({requestIntervalMs:0,now:capture.at,fetchImpl:async(url,init)=>{
  const p=packets[calls++];assert.ok(p);assert.equal(url,p.url);assert.equal(init.method,p.method);assert.equal(init.body??null,p.requestBody);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  return Object.defineProperty(new Response(p.text,{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }});return{jobs,calls,inventory:readInventoryEvidence(jobs)}}catch(error){return{error,calls}}
}
for(const [sentence,options]of[
 ['Applications from outside Europe are welcome.',{}],
 ['Applications from every country are welcome.',{}],
 ['We accept applications from all over the world.',{}],
 ['Applications from the fictional Northern Archipelago are welcome.',{}],
 ['Workplace: unrestricted.',{}],
 ['Open to talent from across the globe.',{}],
 ['Flexibility is unlimited.',{}],
 ['A second arrangement exists.',{}],
 ['Europe is the default. A different arrangement is possible.',{}],
 ['The usual restriction does not apply.',{}],
 ['Open to talent from across the globe.',{anchor:'Datafold takes enterprises from legacy data to AI in production.'}],
 ['A different arrangement is possible.',{anchor:'Datafold takes enterprises from legacy data to AI in production.'}],
 ['',{anchor:'Datafold takes enterprises from legacy data to AI in production.',remove:true}],
])test('Whole original criteria must qualify or hold every changed clause: '+(sentence||'original clause removed'),async()=>{
 const result=await replay(sentence,options);assert.ok(result.error,'Unknown whole-context text cannot silently bypass eligibility qualification');assert.equal(result.error.nativeContradiction,true);assert.equal(result.jobs,undefined);assert.equal(result.inventory,undefined);assert.ok(result.calls<=4)
 assert.equal(result.error.sourceScopeComplete,false);assert.equal(result.error.lifecycleCleanupAllowed,false)
 const held=result.error.nativeCriteriaContextEvidence;assert.equal(held.admitted,false);assert.equal(held.id,'32bf7832-3c77-436a-96df-fe75bee2369f')
 assert.equal(held.originalNativePosting.descriptionHtml,held.originalChannels.descriptionHTML)
 assert.equal(held.originalPublicRecord.descriptionPlain,held.originalChannels.descriptionPlain)
 if(sentence)assert.ok(held.originalChannels.descriptionPlain.includes(sentence),'Hold retains the full changed original criteria')
})
test('Readable context profiles retain genuine per-role/corpus/body provenance without country expansion',()=>{
 const model=JSON.parse(fs.readFileSync(new URL('./currentCriteriaContext20261219.json',import.meta.url))),cache=new Map(),sha=b=>createHash('sha256').update(b).digest('hex')
 assert.equal(model.roles.length,4)
 for(const role of model.roles){assert.equal(role.employer,'Datafold');assert.equal(role.url,'https://jobs.ashbyhq.com/datafold/'+role.id)
  for(const context of role.contexts){assert.ok(context.provenance.length>0);assert.ok(context.clauses.descriptionHTML.length>0);assert.ok(context.clauses.descriptionPlain.length>0)
   if(context.geography.regions.length){assert.deepEqual(context.geography.regions,['European Union']);assert.equal(context.geography.primaryCountry,null);assert.deepEqual(context.geography.countries,[])}
   for(const proof of context.provenance){let capture=cache.get(proof.fixture);if(!capture){const bytes=fs.readFileSync(new URL('../../'+proof.fixture,import.meta.url));assert.equal(sha(bytes),proof.fixtureSHA256);capture=JSON.parse(gunzipSync(bytes));cache.set(proof.fixture,capture)}
    const packets=capture.packets??capture.responses,url=p=>p.url??p.requestedUrl??p.requestedURL
    assert.ok(packets.some(p=>url(p)===role.url&&p.status===200&&sha(Buffer.from(p.bodyBase64,'base64'))===proof.roleResponseSHA256))
    assert.ok(packets.some(p=>url(p)==='https://api.ashbyhq.com/posting-api/job-board/datafold'&&p.status===200&&sha(Buffer.from(p.bodyBase64,'base64'))===proof.feedResponseSHA256))
    assert.equal(proof.originalNativeRoleId,role.id)
   }
  }
 }
})
for(const sentence of['','Applicants must be based in Europe.','Applications from Europe are welcome.','Our product supports customers globally.'])test('Whole-context admission preserves reviewed positive: '+(sentence||'genuine'),async()=>{
 const result=await replay(sentence);assert.ifError(result.error);assert.equal(result.calls,18);assert.equal(result.jobs.length,0);assert.equal(result.inventory.status,'verified-empty');assert.equal(result.inventory.lifecycleCleanupAllowed,true);assert.equal(result.jobs.nativeCollectionEvidence.sourceCompanyWideScopeComplete,false)
})
