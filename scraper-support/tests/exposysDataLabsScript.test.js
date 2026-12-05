import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import test from 'node:test'
import {extractCareerJobs,createExposysDataLabsScraper,CAREERS_PAGE_URL,APPLICATION_EMAIL} from '../../scraper/exposysdatalabs/script.js'
const {packet}=JSON.parse(gunzipSync(fs.readFileSync(new URL('../../scraper/exposysdatalabs/test-data/current-entry-20261129.json.gz',import.meta.url)))),careersHtml=Buffer.from(packet.bodyBase64,'base64').toString('utf8')
test('Exposys current active role headlines preserve raw facts without comment rows or invented qualification and registration authority',()=>{
 assert.equal(CAREERS_PAGE_URL,'https://exposysdata.com/careers.html');assert.equal(APPLICATION_EMAIL,'hr@exposysdata.com')
 const jobs=extractCareerJobs(careersHtml);assert.equal(jobs.length,3);assert.match(jobs[0].title,/Software Developer- Python/);assert.equal(jobs[0].experienceRequired,'1+ years of experience');assert.equal(jobs[1].experienceRequired,'Fresher');assert.equal(jobs[2].title,'Web Developer-Fresher')
 for(const job of jobs){assert.equal(job.country,null);assert.equal(job.location,null);assert.equal(job.city,null);assert.equal(job.jobId,null);assert.equal(job.requisitionId,null);assert.equal(job.applyUrl,null);assert.equal(job.sourceUrl,CAREERS_PAGE_URL);assert.equal(job.employmentType,null);assert.equal(job.remoteStatus,null);assert.equal(job.jobDescription,null);assert.equal(job.sourceDetailComplete,false);assert.equal(job.fullNativeCriteriaAvailable,false);assert.equal(job.lifecycleCleanupAllowed,false);assert.ok(job.sourceNativeRoleHtml&&job.sourceNativeRoleLocationStatements.length)}
})
test('Exposys run retains evergreen internship in the raw audit and requests only its current careers page',async()=>{
 const calls=[];let audit;const jobs=await createExposysDataLabsScraper().run({fetchText:async url=>{calls.push(url);return careersHtml},onAudit:a=>{audit=a}})
 assert.deepEqual(calls,[CAREERS_PAGE_URL]);assert.equal(jobs.length,3);assert.equal(jobs[0].source,'exposysdatalabs');assert.equal(jobs[0].link,null);assert.equal(typeof jobs[0].scrapedAt,'string');assert.equal(audit.observedRecordCount,4);assert.equal(audit.observedVacancyCount,3);assert.equal(audit.nativeRoleObservations.filter(r=>r.recordKind==='hiring-signal').length,1);assert.equal(audit.sourceNativeUnscopedApplicationDeclarations.length,2);assert.equal(audit.lifecycleCleanupAllowed,false)
})
