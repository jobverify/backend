import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {DOMParser,XMLSerializer} from '@xmldom/xmldom'
import {run} from './script.js'
import {KUMARAN_RSS_URL} from './currentRss20261206.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-20261218.json.gz',import.meta.url))))
const target='31840000019081001',rssMissing='31840000022554055'
async function replay(mutate){
 let index=0
 const jobs=await run({requestIntervalMs:0,now:()=>fixture.capturedAt,fetchImpl:async(url,options)=>{
  const packet=fixture.packets[index++];assert.ok(packet,'No uncaptured requests');assert.equal(url,packet.requestedUrl)
  assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit')
  let body=Buffer.from(packet.bodyBase64,'base64').toString()
  if(mutate&&url===KUMARAN_RSS_URL){
   const doc=new DOMParser().parseFromString(body,'application/xml'),item=Array.from(doc.getElementsByTagName('item')).find(n=>n.getElementsByTagName('guid')[0].textContent===target)
   const description=item.getElementsByTagName('description')[0],before=description.textContent,after=mutate(before);assert.notEqual(after,before)
   while(description.firstChild)description.removeChild(description.firstChild)
   description.appendChild(doc.createTextNode(after));body=new XMLSerializer().serializeToString(doc)
  }
  return Object.defineProperty(new Response(body,{status:packet.status,headers:packet.headers}),'url',{value:packet.responseUrl})
 }})
 assert.equal(index,fixture.packets.length);assert.equal(index,136)
 return jobs
}

test('Kumaran keeps52 genuine full India roles while a missing RSS row remains a coverage gap',async()=>{
 const jobs=await replay(),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,52);assert.ok(jobs.find(job=>job.jobId===rssMissing)?.sourceDetailComplete)
 assert.equal(audit.heldRecords.length,0);assert.ok(audit.coverageIssues.includes('declared-rss-native-criteria-not-reconciled:'+rssMissing))
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('Kumaran accepts reviewed RSS formatting when the complete visible requirements are unchanged',async()=>{
 const jobs=await replay(html=>html.replace('<span id="spandesc">','<span id="spandesc"><b> </b>'))
 assert.equal(jobs.length,52);assert.ok(jobs.find(job=>job.jobId===target)?.sourceDetailComplete)
 assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,0)
})

for(const[name,mutate]of[
 ['conflicting mandatory text',html=>html.replace('</span>',' Additional mandatory qualification: source-only professional certification is required.</span>')],
 ['unread mandatory image',html=>html.replace('</span>','<img src="https://foreign.invalid/mandatory-rss-qualifications.png" alt="Additional mandatory role qualifications"></span>')],
 ['CSS criteria image',html=>html.replace('</span>','<p style="background-image:url(https://foreign.invalid/requirements.png);height:600px"></p></span>')],
 ['encoded criteria attachment',html=>html.replace('</span>','<a href="https://foreign.invalid/requirements%2Epdf">Additional mandatory qualifications</a></span>')],
 ['criteria outside the selected spans',html=>html+'<p>Additional mandatory qualification: source-only professional certification is required.</p>'],
 ['hidden criteria frame',html=>html+'<iframe hidden src="https://foreign.invalid/requirements"></iframe>'],
])test('Kumaran holds only the affected role with '+name+' in its declared RSS original',async()=>{
 const jobs=await replay(mutate),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,51);assert.ok(!jobs.some(job=>job.jobId===target));assert.ok(jobs.every(job=>job.sourceDetailComplete))
 const held=audit.heldRecords.find(record=>record.jobId===target);assert.ok(held)
 assert.equal(held.reason,'declared-rss-native-criteria-not-reconciled');assert.deepEqual(held.opening,held.closing)
 assert.deepEqual(held.rss,audit.declaredRss.find(row=>row.id===target));assert.ok(held.rss.description)
 assert.ok(audit.coverageIssues.includes('declared-rss-native-criteria-not-reconciled:'+target))
 assert.equal(audit.fullCriteriaClosingReconciled,false);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
