import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {Worker} from 'node:worker_threads'
import {extractCareersListings,run,CAREERS_URL} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {getScraperCatalog} from '../../scraper-support/providers/index.js'
const fixtureURL=new URL('./fixtures/current-careers-20261220.json.gz',import.meta.url),packet=JSON.parse(gunzipSync(fs.readFileSync(fixtureURL))),provider=getScraperCatalog().find(row=>row.source==='brainstormforce')
const card=({title='Current Role',slug='current-role',location='Remote',hidden='',relative=false}={})=>`<div class="role-card ${hidden}"><div><p style="color:#000f32">${title}</p><p>Build documented products.</p></div><div><p class="inline-image-text">${location}</p><p class="inline-image-text">Full-time</p></div><div><a href="${relative?'/join/':CAREERS_URL}${slug}/" aria-label="Apply Now">Apply Now</a></div></div>`
const page=body=>'<title>Join - Brainstorm Force</title><link rel="canonical" href="'+CAREERS_URL+'"><h1>Let\'s Build the Future of Digital Business Together</h1><h2>Work Remotely From Anywhere</h2>'+body
function currentWithDeadline(){
 return new Promise((resolve,reject)=>{
  const code=`const {parentPort}=require('node:worker_threads'); const fs=require('node:fs'); const zlib=require('node:zlib'); import(${JSON.stringify(new URL('./script.js',import.meta.url).href)}).then(({extractCareersListings})=>{const p=JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL(${JSON.stringify(fixtureURL.href)}))));const at=performance.now();parentPort.postMessage({rows:extractCareersListings(Buffer.from(p.bodyBase64,'base64').toString('utf8')),durationMs:performance.now()-at})}).catch(e=>parentPort.postMessage({error:e.message}))`
  const worker=new Worker(code,{eval:true,resourceLimits:{maxOldGenerationSizeMb:256}});let settled=false
  const finish=async(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);await worker.terminate();if(error)reject(error);else resolve(value)}
  // Keep a hard stall guard while allowing stylesheet evaluation under the
  // parallel repair workload; the obsolete parser stalled for over a minute.
  const timer=setTimeout(()=>{void finish(Error('Current original parsing worker exceeded its eight-second lifecycle bound'))},8000)
  worker.once('message',value=>{void finish(value.error?Error(value.error):null,value)});worker.once('error',error=>{void finish(error)});worker.once('exit',code=>{if(!settled)void finish(Error('Parser worker exited without a result: '+code))})
 })
}

test('current genuine homepage bytes survive the interrupted initial registered capture',()=>{
 const bytes=Buffer.from(packet.bodyBase64,'base64');assert.equal(packet.status,200);assert.equal(packet.url,CAREERS_URL);assert.equal(bytes.length,2413527);assert.equal(createHash('sha256').update(bytes).digest('hex'),'8a32bb9b09e2ea23ae92b313724055d7c83165de9865f290f463410f9dcf56d1');assert.equal(packet.sha256,'8a32bb9b09e2ea23ae92b313724055d7c83165de9865f290f463410f9dcf56d1')
})
test('current original parses within a hard worker bound and retains only the visible ordinary role',async()=>{
 const value=await currentWithDeadline();assert(value.durationMs<8000);assert.equal(value.rows.length,1);assert.equal(value.rows[0].title,'WordPress Video Educator');assert.equal(value.rows[0].location,'Remote');assert.equal(value.rows[0].isIndiaRole,false);assert.equal(value.rows[0].sourceUrl,CAREERS_URL+'wordpress-video-educator/')
})
test('current nested card metadata does not depend on obsolete image title attributes',()=>{
 const rows=extractCareersListings(page(card({location:'Remote (India)'})));assert.equal(rows.length,1);assert.deepEqual({title:rows[0].title,location:rows[0].location,type:rows[0].employmentType,india:rows[0].isIndiaRole},{title:'Current Role',location:'Remote (India)',type:'Full-time',india:true})
})
test('a missing card field cannot borrow metadata or an application link from its neighbor',()=>{
 const malformed=card({title:'Incomplete',slug:'incomplete'}).replace('<p class="inline-image-text">Remote</p>','')
 const rows=extractCareersListings(page(malformed+card({title:'Complete',slug:'complete'})));assert.deepEqual(rows.map(row=>row.title),['Complete'])
})
test('all-device hidden and native hidden cards cannot become current India vacancies',()=>{
 const rows=extractCareersListings(page(card({title:'Hidden',slug:'hidden',location:'Remote (India)',hidden:'spectra-hide-desktop spectra-hide-tablet spectra-hide-mobile'})+'<div hidden>'+card({title:'Native Hidden',slug:'native-hidden',location:'Remote (India)'})+'</div>'+card()))
 assert.deepEqual(rows.map(row=>row.title),['Current Role']);assert.equal(rows[0].isIndiaRole,false)
})
test('template and script-contained fake cards do not supply visible listing evidence',()=>{
 const rows=extractCareersListings(page('<template>'+card({title:'Template',slug:'template',location:'Remote (India)'})+'</template><script type="text/plain">'+card({title:'Script',slug:'script',location:'Remote (India)'})+'</script>'+card()))
 assert.deepEqual(rows.map(row=>row.title),['Current Role'])
})
test('a general application link outside the card cannot borrow its title and country',()=>{
 const rows=extractCareersListings(page(card()+'<section><p>Make your own job profile</p><a href="'+CAREERS_URL+'make-your-own-job-profile/" aria-label="Apply Now">Apply Now</a></section>'))
 assert.equal(rows.length,1);assert.equal(rows[0].jobId,'current-role')
})
test('identical current duplicates deduplicate while conflicting same-URL facts are rejected',()=>{
 assert.equal(extractCareersListings(page(card()+card())).length,1)
 assert.throws(()=>extractCareersListings(page(card()+card({title:'Different Role'}))),/conflicting.*card/i)
})
test('relative declared role links normalize without admitting foreign or fragment destinations',()=>{
 assert.equal(extractCareersListings(page(card({relative:true})))[0].sourceUrl,CAREERS_URL+'current-role/')
 const other=card().replace(CAREERS_URL+'current-role/','https://other.example/join/current-role/'),fragment=card().replace(CAREERS_URL+'current-role/',CAREERS_URL+'#')
 assert.deepEqual(extractCareersListings(page(other+fragment)),[])
})
test('a current remote-only listing remains a coverage gap with its original page retained',async()=>{
 const html=page(card()),jobs=await run({fetchPage:async url=>({url,html}),now:()=> '2026-12-19T21:00:00.000Z'}),audit=jobs.nativeCollectionEvidence,assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(jobs.length,0);assert.equal(audit.observations.length,1);assert.equal(audit.observations[0].country,null);assert.equal(audit.originalCareersHTML,html);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.transportQualified,false)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(assessment.runnerOutcome.success,false);assert.equal(assessment.runnerOutcome.softFailure,true);assert.equal(assessment.runnerOutcome.rawRecords,1)
})
test('default unavailable public status is not read as job markup or retried',async t=>{
 let calls=0,readers=0,cancelled=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  calls++;assert.equal(url,CAREERS_URL);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const body=new ReadableStream({cancel(){cancelled++}},{highWaterMark:0}),response=Object.defineProperty(new Response(body,{status:403,headers:{'content-type':'text/html'}}),'url',{value:url});response.body.getReader=()=>{readers++;throw Error('Denied body must stay unread')};return response
 })
 await assert.rejects(run(),error=>error.httpStatus===403&&error.failureKind==='blocked_or_access_denied');assert.equal(calls,1);assert.equal(readers,0);assert.equal(cancelled,1)
})
