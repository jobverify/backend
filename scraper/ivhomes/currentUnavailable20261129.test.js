import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run,HOMEPAGE_URL,hasOfficialHomepageSignal,hasOfficialHiringSignal,extractJobOpenings} from './script.js'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
const {packets}=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-publisher-20261129.json.gz',import.meta.url)))),sha=b=>createHash('sha256').update(b).digest('hex')
test('both genuine current URLs serve the same complete Hostinger parked domain document',()=>{
 assert.equal(packets.length,2);assert.equal(new Set(packets.map(p=>p.bodySHA256)).size,1)
 for(const p of packets){const b=Buffer.from(p.bodyBase64,'base64'),html=b.toString('utf8'),doc=readNativeDocument(html);assert.equal(p.status,200);assert.equal(p.bodyComplete,true);assert.equal(b.length,31493);assert.equal(sha(b),p.bodySHA256);assert.deepEqual(activeHead(html).titles,['Parked Domain name on Hostinger DNS system']);assert.equal(doc.nodes(n=>n.tag==='a'&&/hiring|careers?|jobs?/i.test(n.attrs.href||'')).length,0);assert.equal(hasOfficialHomepageSignal(html),false);assert.equal(hasOfficialHiringSignal(html),false);assert.deepEqual(extractJobOpenings(html),[])}
})
test('actual default transport retains the employer identity hold and never requests parked-page third parties',async()=>{
 const p=packets.find(p=>p.url===HOMEPAGE_URL),previous=globalThis.fetch,calls=[];globalThis.fetch=async url=>{calls.push(url);assert.deepEqual(calls,[HOMEPAGE_URL]);const r=new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:{'content-type':'text/html'}});Object.defineProperty(r,'url',{value:p.finalUrl});return r}
 try{await assert.rejects(run(),/Iv Homes homepage no longer matches the verified official homepage/)}finally{globalThis.fetch=previous}assert.deepEqual(calls,[HOMEPAGE_URL])
})
