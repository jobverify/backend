import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import test from 'node:test'
import {run,hasOfficialCareersSignal,CAREERS_URL} from '../../scraper/elanceritsolutions/script.js'
const {packet}=JSON.parse(gunzipSync(fs.readFileSync(new URL('../../scraper/elanceritsolutions/test-data/current-entry-20261129.json.gz',import.meta.url)))),careersHtml=Buffer.from(packet.bodyBase64,'base64').toString('utf8')
test('Elancer current whole native cards preserve criteria and exact per-role email declarations while missing qualification facts stay held',async()=>{
 assert.equal(hasOfficialCareersSignal(careersHtml),true)
 const calls=[],jobs=await run({fetchText:async url=>{calls.push(url);return careersHtml},now:()=> '2026-07-18T00:00:00.000Z'})
 assert.deepEqual(calls,[CAREERS_URL]);assert.equal(jobs.length,2);assert.equal(jobs[0].title,'Project Coordinator / Senior Team Coordinator');assert.match(jobs[1].title,/Business Development Executive/)
 assert.equal(jobs[0].employmentType,'Full-Time');assert.equal(jobs[1].employmentType,null);assert.equal(jobs[0].requiredSkills.length,6)
 assert.match(jobs[0].jobDescription,/Mandatory experience managing teams and project deliverables/);assert.match(jobs[1].jobDescription,/converting prospects into long-term clients/)
 for(const job of jobs){assert.equal(job.country,null);assert.equal(job.location,null);assert.equal(job.city,null);assert.equal(job.jobId,null);assert.equal(job.requisitionId,null);assert.equal(job.applyUrl,'mailto:hr@elancerits.com');assert.equal(job.link,job.applyUrl);assert.equal(job.sourceDetailComplete,false);assert.equal(job.fullNativeCriteriaAvailable,false);assert.equal(job.lifecycleCleanupAllowed,false);assert.equal(job.scrapedAt,'2026-07-18T00:00:00.000Z');assert.ok(job.sourceNativeRoleHtml&&job.sourceNativeJobDescriptionHtml)}
 assert.ok(jobs[0].sourceNativeRoleLocationStatements.some(s=>s.includes('Telangana')))
})
