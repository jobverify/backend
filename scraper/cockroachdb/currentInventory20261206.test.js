import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,GREENHOUSE_JOBS_API_URL,PROVIDER_METADATA} from './script.js'
import {readInventoryEvidence,isVerifiedEmptyEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-inventory-20261206.json.gz',import.meta.url))))
const bodies=new Map(fixture.responses.map(row=>[row.requestedUrl,Buffer.from(row.rawBodyBase64,'base64').toString('utf8')]))
const original=JSON.parse(bodies.get(GREENHOUSE_JOBS_API_URL)),publisher=PROVIDER_METADATA.companyCareerPage
const client=[...bodies.keys()].find(url=>url.includes('/9191-'))
const replay=async({mutate,changeText,closing,registered=false}={})=>{
 const opening=structuredClone(original);mutate?.(opening)
 let apiReads=0
 const options={fetchJson:async url=>{assert.equal(url,GREENHOUSE_JOBS_API_URL);return structuredClone(apiReads++===0?opening:(closing??opening))},
  fetchText:async url=>{assert.ok(bodies.has(url),'Only currently declared captures may be read: '+url);return changeText?changeText(url,bodies.get(url)):bodies.get(url)}}
 const execute=registered?createCatalogScraper(getScraperCatalog().find(row=>row.source==='cockroachdb')).run:run
 const jobs=await execute(options)
 return {jobs,evidence:readInventoryEvidence(jobs),apiReads}
}

test('complete current native inventory proves six foreign vacancies and one general intake, with zero India jobs',async()=>{
 const {jobs,evidence,apiReads}=await replay()
 assert.equal(jobs.length,0);assert.equal(apiReads,2)
 assert.equal(isVerifiedEmptyEvidence(evidence),true)
 assert.equal(jobs.nativeCollectionEvidence.globalRecordCount,7)
 assert.equal(jobs.nativeCollectionEvidence.vacancyCount,6)
 assert.deepEqual(jobs.nativeCollectionEvidence.generalIntakeIds,['2578081'])
})

test('the registered catalog retains the complete current India zero',async()=>{
 const {evidence}=await replay({registered:true})
 assert.equal(isVerifiedEmptyEvidence(evidence),true)
})

for(const [label,mutate] of [
 ['partial response',data=>data.jobs.pop()],
 ['duplicate native identity',data=>data.jobs[1].id=data.jobs[0].id],
 ['wrong native employer',data=>data.jobs[0].company_name='Unrelated Company'],
 ['unknown native primary location',data=>data.jobs[0].location.name='Worldwide'],
 ['unknown native office country',data=>data.jobs[0].offices[0].location='London'],
 ['an unexplained general-location role',data=>data.jobs.find(row=>row.id===2578081).content='An active current position in our global team.'],
 ])test(label+' remains unverified',async()=>{
  const {evidence}=await replay({mutate})
  assert.equal(isVerifiedEmptyEvidence(evidence),false)
 })

test('an India role cannot be called a verified empty inventory',async()=>{
 const {evidence}=await replay({mutate:data=>data.jobs[0].location.name='Bangalore, India'})
 assert.equal(isVerifiedEmptyEvidence(evidence),false)
})

test('removing the current publisher client declaration prevents zero verification',async()=>{
 const {evidence}=await replay({changeText:(url,body)=>url===publisher?body.replaceAll('/_next/static/chunks/9191-665407c8489df128.js','/unrelated.js'):body})
 assert.equal(isVerifiedEmptyEvidence(evidence),false)
})

test('a matching API string in a different module cannot substitute for the active current client',async()=>{
 const {evidence}=await replay({changeText:(url,body)=>url===client?body.replace('await fetch("'+GREENHOUSE_JOBS_API_URL+'")','await audit("'+GREENHOUSE_JOBS_API_URL+'")'):body})
 assert.equal(isVerifiedEmptyEvidence(evidence),false)
})

test('a changed closing role prevents verified empty cleanup',async()=>{
 const closing=structuredClone(original);closing.jobs[0].title='Changed role'
 const {evidence}=await replay({closing})
 assert.equal(isVerifiedEmptyEvidence(evidence),false)
})
