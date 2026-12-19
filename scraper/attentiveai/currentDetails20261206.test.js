import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {extractJobDetail,extractSearchResults,run,CAREER_PAGE_URL} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-details-20261206.json.gz',import.meta.url))))
const bodies=new Map(capture.responses.map(row=>[row.requestedUrl,Buffer.from(row.rawBodyBase64,'base64').toString('utf8')]))
const html=bodies.get('https://www.attentive.ai/careers')
const detailHtmlByUrl=Object.fromEntries([...bodies].filter(([url])=>url.startsWith('https://attentiveos.keka.com/')))
const nativeUrl=id=>'https://attentiveos.keka.com/careers/jobdetails/'+id

test('actual unavailable native pages are explicitly recognized',()=>{
 for(const id of ['138041','143786'])assert.equal(extractJobDetail(bodies.get(nativeUrl(id))).unavailable,true)
})

test('stale corporate cards cannot resurrect the two withdrawn native postings',()=>{
 const jobs=extractSearchResults(html,{detailHtmlByUrl})
 assert.deepEqual(jobs.map(job=>job.jobId),['171019','75208','130016','135792'])
 assert.ok(jobs.every(job=>job.jobDescription.length>2000))
})

test('the native US restriction is not replaced by a corporate Remote label',()=>{
 assert.ok(!extractSearchResults(html,{detailHtmlByUrl}).some(job=>job.jobId==='105579'))
})

test('Indiana does not count as an explicit India workplace',()=>{
 const changed={...detailHtmlByUrl,[nativeUrl('171019')]:detailHtmlByUrl[nativeUrl('171019')].replaceAll('Remote (India)','Remote (Indiana)')}
 assert.ok(!extractSearchResults(html,{detailHtmlByUrl:changed}).some(job=>job.jobId==='171019'))
})

test('an unavailable-page quote within a real active description does not close that role',()=>{
 const active=detailHtmlByUrl[nativeUrl('171019')].replace('</body>','<p>The Job posting is not available anymore</p><p>The job that you\'re trying to view may be deleted or hidden.</p><button id="all-jobs">Explore other Jobs</button></body>')
 assert.equal(extractJobDetail(active).unavailable,false)
})

test('remote India roles do not invent Remote as a city',()=>{
 const jobs=extractSearchResults(html,{detailHtmlByUrl})
 assert.equal(jobs.find(job=>job.jobId==='171019').city,null)
 assert.equal(jobs.find(job=>job.jobId==='75208').city,'New Delhi')
})

test('current runtime retains closed-role evidence and keeps incomplete inventory from cleanup',async()=>{
 const jobs=await run({fetchText:async url=>{
  if(url===CAREER_PAGE_URL)return html
  assert.ok(Object.hasOwn(detailHtmlByUrl,url),'Uncaptured URL '+url)
  return detailHtmlByUrl[url]
 }})
 assert.equal(jobs.length,4)
 assert.equal(readInventoryEvidence(jobs).status,'discovery-only')
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.deepEqual(jobs.nativeCollectionEvidence.unavailableNativeJobIds,['138041','143786'])
 assert.ok(jobs.every(job=>job.sourceDetailComplete===true&&job.sourceScopeComplete===false&&job.lifecycleCleanupAllowed===false))
})
