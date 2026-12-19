import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { run, CAREERS_URL } from './script.js'

const capture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-deployment-20261206.json.gz',import.meta.url))))
const origin='https://noventiqai.com',host='https://vapt-production-fbewe3c2f5axg3fu.centralindia-01.azurewebsites.net'
const board=host+'/job-listings/',policy=host+'/data-protection-and-privacy-policy/',sitemap=host+'/careers-sitemap.xml',first=host+'/job-details/microsoft-net-developer/'
function replay(change=(text)=>text){const reads=[];return{reads,fetchText:async(url)=>{
 reads.push(url)
 const ordinal=reads.filter(value=>value===url).length
 const rows=capture.responses.filter(p=>p.requestedURL===url)
 // Unit replay only: reuse the captured closing census for the added final
 // census. Live verification retains an independent third census instead.
 const row=rows[ordinal-1]||(ordinal===3&&[board,sitemap].includes(url)?rows.at(-1):null);assert.ok(row,'Only captured current publisher routes: '+url)
 if(row.status!==200)throw Error('HTTP '+row.status+' for '+url)
 return change(Buffer.from(row.bodyBase64,'base64').toString(),url,ordinal)
}}}

test('G7 CR current legal rename qualifies all three full roles with distinct office and workplace geography evidence',async()=>{
 assert.equal(capture.synthetic,false)
 const r=replay(),jobs=await run({fetchText:r.fetchText,now:()=> '2026-12-06T00:00:00.000Z'})
 assert.equal(jobs.length,3)
 assert.deepEqual(jobs.map(job=>job.title),['Microsoft .NET Developer','MERN Stack Developer','Azure Cloud Administrator (Level 3)'])
 assert.ok(jobs.every(job=>job.jobDescription.length>1800&&job.company==='G7 CR Technologies'&&job.country==='India'))
 assert.ok(jobs.every(job=>job.sourceUrl.startsWith(host+'/job-details/')&&job.applyUrl===job.sourceUrl))
 assert.ok(jobs.every(job=>job.nativeEmployer==='Noventiq Global AI Solutions Private Limited'))
 assert.deepEqual(jobs.map(job=>job.location),['Bangalore, Karnataka','Bangalore, Karnataka','Mumbai'])
 assert.ok(jobs.slice(0,2).every(job=>job.sourceNativeCountry===null&&job.sourceCountryInferredFromOffice===true&&job.sourceCountryInferredFromCity===false))
 assert.ok(jobs.slice(0,2).every(job=>job.sourceCountryEvidence.kind==='native-workplace-matched-employer-office'&&job.sourceCountryEvidence.publisherCountryExplicit===false))
 assert.equal(jobs[2].sourceCountryInferredFromCity,true)
 assert.equal(jobs[2].sourceNativeCountry,null)
 assert.equal(jobs[2].sourceCountryInferredFromOffice,false)
 assert.equal(jobs[2].sourceCountryEvidence.kind,'reviewed-native-workplace-geography')
 assert.equal(jobs[2].sourceCountryEvidence.publisherCountryExplicit,false)
 assert.ok(jobs.every(job=>job.nativeApplicationModel.fields.some(field=>field.name==='your-email'&&field.required)))
 assert.ok(jobs.every(job=>job.nativeApplicationModel.fields.some(field=>field.name==='your-message'&&field.required)))
 assert.ok(r.reads.includes(origin+'/career/')&&r.reads.includes(policy)&&r.reads.includes(sitemap))
 assert.ok(!r.reads.includes(origin+'/privacy-policy/')&&!r.reads.includes(origin+'/job-listings/'))
 assert.equal(r.reads[0],CAREERS_URL)
 assert.equal(jobs.nativeCollectionEvidence.closingFullNativeInventoryMatch,true)
 assert.equal(jobs.nativeCollectionEvidence.observedListingCount,3)
 assert.deepEqual(jobs.nativeCollectionEvidence.failures,[])
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,true)
})

for(const [name,url,change]of[
 ['lookalike social employer',origin+'/',text=>text.replaceAll('company/noventiq-global-ai-solutions/','company/noventiq-global-ai-solutions-unrelated/')],
 ['foreign careers handoff',origin+'/career/',text=>text.replaceAll(board,'https://foreign.invalid/job-listings/')],
 ['unconfirmed predecessor',policy,text=>text.replaceAll('G7 CR Technologies India Private Limited','Another Company Private Limited')],
 ['incomplete sitemap',sitemap,text=>text.replace(/<url>[\s\S]*?<\/url>/,'')],
 ['foreign role location',first,text=>text.replaceAll('Location: Bangalore, Karnataka','Location: London, United Kingdom')],
 ['foreign country beside an India city',first,text=>text.replaceAll('Location: Bangalore, Karnataka','Location: Bangalore, United Kingdom')],
 ['missing form',first,text=>text.replaceAll('<form action="/job-details/microsoft-net-developer/#wpcf7-f2853-p3134-o1"','<div action="/job-details/microsoft-net-developer/#wpcf7-f2853-p3134-o1"').replaceAll('</form>','</div>')],
 ['foreign form submission',first,text=>text.replace('action="/job-details/microsoft-net-developer/#wpcf7-f2853-p3134-o1"','action="https://foreign.invalid/apply"')],
])test('G7 CR current deployment rejects '+name,async()=>{
 const r=replay((text,route)=>route===url?change(text):text)
 await assert.rejects(run({fetchText:r.fetchText}),/G7 CR current/)
})

test('G7 CR current closing criteria changes are terminal',async()=>{
 const r=replay((text,url,ordinal)=>url===first&&ordinal===2?text.replace('Minimum of 3-6 years in development','Minimum of 7 years in development'):text)
 await assert.rejects(run({fetchText:r.fetchText}),/G7 CR current.*closing/)
})

for(const [name,change]of[
 ['broken honeypot label binding',text=>text.replace(/for="wpcf7-[a-f0-9]{13}-field"/,'for="another-field"')],
 ['visible anti-spam seed',text=>text.replace('type="hidden" id="ak_js_1"','type="text" id="ak_js_1"')],
 ['changed anti-spam executable',text=>text.replace('( new Date() ).getTime()','getDifferentRequirement()')],
 ['changed applicant question length',text=>text.replace('maxlength="150"','maxlength="151"')],
])test('G7 CR request-specific form comparison rejects '+name,async()=>{
 const r=replay((text,url,ordinal)=>url===first&&ordinal===2?change(text):text)
 await assert.rejects(run({fetchText:r.fetchText}),/G7 CR current/)
})
