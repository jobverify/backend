import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run,CAREERS_URL} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const {packets}=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261129.json.gz',import.meta.url)))),sha=b=>createHash('sha256').update(b).digest('hex')
test('genuine current initial and closing originals retain distinct complete native bodies at the same configured entry',()=>{
 assert.equal(packets.length,2);assert.notEqual(packets[0].bodySHA256,packets[1].bodySHA256);for(const p of packets){const b=Buffer.from(p.bodyBase64,'base64');assert.equal(p.status,200);assert.equal(p.url,CAREERS_URL);assert.equal(p.bodyComplete,true);assert.equal(p.bodyOriginalRetained,true);assert.equal(sha(b),p.bodySHA256)}
})
test('actual current source preserves its stable unresolved7counter as one hiring signal and unknown vacancy totals',async()=>{
 const previous=globalThis.fetch,calls=[];let audit;globalThis.fetch=async url=>{const p=packets[calls.length];assert.ok(p,'No extra native route');assert.equal(String(url),CAREERS_URL);calls.push(String(url));const r=new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:{'content-type':'text/html'}});Object.defineProperty(r,'url',{value:p.finalUrl});return r}
 let jobs;try{jobs=await run({onAudit:a=>{audit=a},now:()=> '2026-11-29T05:41:00.000Z'})}finally{globalThis.fetch=previous}
 assert.equal(jobs.length,0);assert.deepEqual(calls,[CAREERS_URL,CAREERS_URL]);assert.equal(audit.closingMatches,true);assert.equal(audit.observations[0].unsupportedCounterText,'7 open positions');assert.equal(audit.observations[0].confirmedVacancyCount,null);assert.equal(audit.observations[0].country,null);assert.equal(audit.possibleVacancyMarkup.length,0);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).reportedTotal,null);assert.equal(readInventoryEvidence(jobs).indiaFacetCount,null);assert.equal(readSourceObservationEvidence(jobs,'advarisk').observedVacancyCount,0)
})
