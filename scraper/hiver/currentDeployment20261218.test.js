import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import catalog from './catalog.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-deployment-20261218.json.gz',import.meta.url))))
for(const p of fixture.packets){const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(bytes.length,p.bodyBytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.bodySHA256)}
const BOARD='https://hiverhq.pinpointhq.com/',FEED=BOARD+'postings.json'
const expected=['623018','623066','628724','630478','637178','642006']
async function replay(change=()=>{},options={}){const calls=[],counts=new Map();const jobs=await createCatalogScraper(getScraperCatalog().find(row=>row.source==='hiver')).run({now:()=>fixture.capturedAt,requestIntervalMs:0,...options,fetchImpl:async url=>{
 const visit=counts.get(url)??0,original=fixture.packets.filter(p=>p.requestedURL===url)[visit];assert.ok(original,'current declared native URL/visit '+url+'/'+visit);const p=structuredClone(original);counts.set(url,visit+1);calls.push(url);change(p,url,visit)
 const response=new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers});Object.defineProperty(response,'url',{value:p.url});return response
 }});return{jobs,calls}}
const edit=(p,change)=>{const before=Buffer.from(p.bodyBase64,'base64').toString(),after=change(before);assert.notEqual(before,after);p.bodyBase64=Buffer.from(after).toString('base64')}
test('current coherent deployment preserves six independently typed India roles and all eight original observations',async()=>{
 const {jobs,calls}=await replay(),audit=jobs.nativeCollectionEvidence,evidence=readInventoryEvidence(jobs)
 assert.deepEqual(jobs.map(j=>j.jobId),expected);assert.equal(audit.opening.rows.length,8);assert.equal(audit.opening.held.length,2)
 const feed=JSON.parse(Buffer.from(fixture.packets.find(p=>p.requestedURL===FEED).bodyBase64,'base64'))
 // The strict remote-literal reader returns null-prototype objects. Compare
 // every original JSON field without conflating that local safety property.
 assert.deepEqual(JSON.parse(JSON.stringify(audit.opening.rows)),feed.data);assert.deepEqual(JSON.parse(JSON.stringify(audit.closing.rows)),feed.data)
 assert.equal(calls.length,40);assert.equal(audit.originalResponses.length,40)
 const assets=[...new Set(fixture.packets.filter(p=>p.requestedURL.startsWith('https://d2n5ied94mazop.cloudfront.net/')).map(p=>p.requestedURL))]
 assert.equal(assets.length,11);for(const url of assets)assert.equal(calls.filter(call=>call===url).length,2)
 assert.equal(evidence.listingComplete,false);assert.equal(evidence.lifecycleCleanupAllowed,false);assert.equal(audit.verifiedZero,false)
 assert.equal(audit.independentNativeClosingReconciled,true);assert.equal(calls.filter(u=>u===FEED).length,2)
 for(const job of jobs){assert.equal(job.sourceNativeJobPosting.jobLocation.address.addressCountry,'IN');assert.equal(job.sourceNativeJobPosting.applicantLocationRequirements.name,'India');assert.equal(job.sourceWholeOriginalCriteriaRetained,true);assert.equal(job.sourceDetailComplete,true);assert.equal(job.sourceScopeComplete,false);assert.equal(job.lifecycleCleanupAllowed,false);assert.equal(job.sourceRenderedApplicationQualified,false);for(const f of ['description','key_responsibilities','skills_knowledge_expertise','benefits'])if(job.sourceNativeModel[f])assert.ok(job.sourceDescription.includes(job.sourceNativeModel[f]));for(const stage of job.sourceNativeHiringConditions.stages)assert.ok(job.sourceDescription.includes(stage.description))}
 assert.ok(!calls.some(url=>url.includes('applications/new')))
})
for(const kind of ['version','program','signer','country','closing','empty','criteria','old-body','range','denial'])test('current deployment holds changed '+kind+' authority',async()=>{
 await assert.rejects(replay((p,url,visit)=>{
  if(kind==='version'&&url===BOARD)p.headers['x-pinpoint-version']='unreviewed'
  if(kind==='program'&&url.includes('/packs/js/application-'))edit(p,s=>s+';/* changed */')
  if(kind==='signer'&&url===BOARD)edit(p,s=>s.replaceAll('AKIAZ72V7A3MRZ3VHYYM','AKIAZ72V7A3MUNKNOWN0'))
  if(kind==='country'&&url.includes('/en/postings/'))edit(p,s=>s.replaceAll('"addressCountry":"IN"','"addressCountry":"US"'))
  if(kind==='closing'&&url===FEED&&visit===1)edit(p,s=>s.replace('Employee Experience','Changed Employee Experience'))
  if(kind==='empty'&&url===FEED)edit(p,()=>'{"data":[]}')
  if(kind==='criteria'&&url.includes('/en/postings/'))edit(p,s=>s.replace('At Hiver,','All applicants must relocate abroad. At Hiver,'))
  if(kind==='old-body'&&url===BOARD)edit(p,s=>s.replace('application-413bb8d52eb2cf886092.js','application-retired.js'))
  if(kind==='range'&&url===FEED)p.headers['content-range']='bytes 0-200/300'
  if(kind==='denial'&&url===BOARD)p.status=403
 }),error=>error.failureKind==='coverage_gap'&&error.lifecycleCleanupAllowed===false)
})
test('cancelled current acquisition stops before any transport',async()=>{const c=new AbortController();c.abort(Error('caller cancelled'));await assert.rejects(replay(undefined,{signal:c.signal}),/caller cancelled/)})
test('source metadata identifies the current reviewed deployment without certifying company totals',()=>{assert.equal(catalog.verifiedOn,'2026-12-18');assert.equal(catalog.verifiedIndiaJobCount,null);assert.equal(catalog.sourceScopeComplete,false);assert.equal(catalog.lifecycleCleanupAllowed,false)})
