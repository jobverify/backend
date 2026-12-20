import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const saved=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-complete20261220.json.gz',import.meta.url))))
test('Every one of42 genuine registered opening/closing packets is consumed once with full raw role retention',async t=>{
 let index=0;const audits=[],fetchImpl=async(url,init)=>{const q=saved.packets[index++];assert.ok(q,'No original packet reuse or extra request');assert.equal(url,q.url);assert.equal(init.method,q.request.method);assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual');const r=new Response(Buffer.from(q.bodyBase64,'base64'),{status:q.status,headers:q.headers});Object.defineProperty(r,'url',{value:q.finalURL});return r};t.mock.method(globalThis,'fetch',fetchImpl)
 const jobs=await createCatalogScraper(getScraperCatalog().find(p=>p.source==='mannhummel')).run({fetchImpl,minIntervalMs:0,now:()=>saved.observedAt,onAudit:a=>audits.push(a)})
 assert.equal(index,saved.packets.length);assert.equal(index,42);assert.equal(jobs.length,17);assert.equal(jobs.filter(j=>j.country==='India'&&j.sourceDetailComplete).length,16);assert.equal(jobs.filter(j=>j.country===null&&!j.sourceDetailComplete).length,1);assert.equal(audits[0].nativeRecords,18);assert.equal(audits[0].nativeRoleClosingReconciled,17);assert.equal(audits[0].failures.length,0);assert.equal(audits[0].heldNativeRows.length,1);assert.equal(audits[0].heldNativeRows[0].opening.nativeRole.fields.description,'Main Tasks Placeholder');assert.equal(audits[0].heldNativeRows[0].closing.openingModelMatch,true)
 for(const j of jobs){const originals=saved.packets.filter(p=>p.url===j.sourceUrl);assert.equal(originals.length,2);assert.equal(j.sourceRawNativeRoleSHA256,originals[0].sha256);assert.equal(j.sourceClosingRawNativeRoleSHA256,originals[1].sha256);assert.equal(j.nativeRoleClosingReconciled,true);assert.equal(j.legalEmployer,null);assert.equal(j.lifecycleCleanupAllowed,false)}
 assert.ok(jobs.some(j=>j.sourceRawNativeRoleSHA256!==j.sourceClosingRawNativeRoleSHA256));assert.equal(readInventoryEvidence(jobs).reportedTotal,null);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
})
