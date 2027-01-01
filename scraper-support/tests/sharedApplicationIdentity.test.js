import assert from 'node:assert/strict'
import test from 'node:test'
import mongoose from 'mongoose'
import Job from '../../src/models/Job.js'
import { generateFingerprint, saveToDB as persistJobs } from '../utils/saveToDB.js'

// These persistence fixtures stub MongoDB; transactional alert behavior has its own replica-set suite.
const saveToDB = (jobs, source, options = {}) => persistJobs(jobs, source, { enqueueAlerts: false, ...options })
const role = (id,title='Software Engineer') => ({jobId:id,requisitionId:id,title,company:'Example',country:'India',city:'Bangalore',location:'Bangalore, India',sourceUrl:'https://example.com/careers',applyUrl:'https://forms.gle/example',applicationUrlIsGeneric:true,sourceListingComplete:false})
test('distinct roles sharing one application form remain distinct in the same city',()=>{
 assert.notEqual(generateFingerprint(role('engineering')),generateFingerprint(role('testing','QA Engineer')))
 assert.equal(generateFingerprint(role('engineering')),generateFingerprint({...role('engineering'),title:'Software Engineer II',city:'Bengaluru',location:'Bengaluru, India'}))
})
test('ordinary role-specific URLs keep their existing fingerprint',()=>{
 const job={...role('engineering'),applicationUrlIsGeneric:false,applyUrl:'https://example.com/jobs/engineering'}
 assert.equal(generateFingerprint(job),generateFingerprint({...job,jobId:'changed-id',requisitionId:'changed-id',title:'Changed title'}))
 assert.equal(generateFingerprint(job).length,64)
})

test('persistence keeps the prior vacancy identity when a publisher adds a direct application link', async t => {
  const originalState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState')
  Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, value: 1 })
  t.after(() => {
    if (originalState) Object.defineProperty(mongoose.connection, 'readyState', originalState)
    else delete mongoose.connection.readyState
  })

  const careers = 'https://artiumacademy.com/careers'
  const direct = careers + '?jobId=3'
  const previous = { ...role('3', 'Centre Head'), source: 'artiumacademy', company: 'Artium Academy',
    companyCareerPage: careers, sourceUrl: careers, applyUrl: careers, city: 'Chennai', location: 'Chennai, India' }
  const updated = { ...previous, sourceUrl: direct, applyUrl: direct, applicationUrlIsGeneric: false,
    sourceApplicationIdentityUrl: careers, lifecycleCleanupAllowed: false }
  let writes
  t.mock.method(Job, 'bulkWrite', async operations => {
    writes = operations
    return { upsertedCount: 0, modifiedCount: operations.length }
  })
  await saveToDB([updated], 'artiumacademy', { enrichPublicExperience: false })

  assert.equal(writes.length, 1)
  const { filter, update } = writes[0].updateOne
  assert.deepEqual(filter, { fingerprint: generateFingerprint(previous) })
  assert.equal(update.$set.applyUrl, direct)
  assert.equal(update.$set.applicationUrlIsGeneric, false)
  assert.equal(update.$set.sourceApplicationIdentityUrl, careers)
  assert.equal(Job.schema.path('sourceApplicationIdentityUrl').instance, 'String')
})

test('persistence retains a verified India-only Westside vacancy with no city or remote claim', async t => {
  const originalState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState')
  Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, value: 1 })
  t.after(() => {
    if (originalState) Object.defineProperty(mongoose.connection, 'readyState', originalState)
    else delete mongoose.connection.readyState
  })

  const job = {
    source: 'westside', company: 'Westside', jobId: '62514144', title: 'Apprentice',
    country: 'India', location: 'India', city: null, state: null,
    sourceCountryOnlyWorksite: true, sourceRemoteStatusUnresolved: true,
    sourceUrl: 'https://careers.trentlimited.com/job/Pipariya-Shahnai%2C-India-Apprentice-Karn/62514144/',
    applyUrl: 'https://careers.trentlimited.com/talentcommunity/apply/62514144/?locale=en_GB',
    postingDate: '2026-12-19T00:00:00.000Z', closingDate: '2026-12-31T18:30:00.000Z',
    sourceDetailComplete: false, preserveExistingSourceContent: true, lifecycleCleanupAllowed: false,
  }
  let writes
  t.mock.method(Job, 'bulkWrite', async operations => {
    writes = operations
    return { upsertedCount: operations.length, modifiedCount: 0 }
  })
  await saveToDB([job], 'westside', { enrichPublicExperience: false, now: new Date('2026-12-30T12:00:00Z') })

  assert.equal(writes.length, 1)
  const { $set } = writes[0].updateOne.update
  assert.equal($set.location, 'India')
  assert.equal($set.city, null)
  assert.equal($set.state, null)
  assert.equal($set.remoteStatus, null)
  assert.equal($set.publicCityKey, null)
  assert.equal($set.isPublicIndia, true)
  assert.equal($set.sourceCountryOnlyWorksite, true)
  assert.equal($set.applyUrl, job.applyUrl)
  assert.equal(Job.schema.path('sourceCountryOnlyWorksite').instance, 'Boolean')
})

test('persistence writes both generic-form roles and preserves the incomplete snapshot', async()=>{
 const originalState=Object.getOwnPropertyDescriptor(mongoose.connection,'readyState')
 Object.defineProperty(mongoose.connection,'readyState',{configurable:true,value:1})
 const originalBulk=Job.bulkWrite,originalUpdate=Job.updateMany;let writes=[],cleanup=0
 Job.bulkWrite=async operations=>{writes=operations;return {upsertedCount:operations.length,modifiedCount:0}}
 Job.updateMany=()=>{cleanup++;return {exec:async()=>({modifiedCount:0})}}
 try{
  const result=await saveToDB([role('engineering'),role('testing','QA Engineer')],'identity-test',{enrichPublicExperience:false})
  assert.equal(result.inserted,2);assert.equal(writes.length,2)
  assert.equal(new Set(writes.map(x=>x.updateOne.filter.fingerprint)).size,2)
  assert.equal(cleanup,0);assert.equal(result.staleCheckSkipped,true)
 }finally{Job.bulkWrite=originalBulk;Job.updateMany=originalUpdate;if(originalState)Object.defineProperty(mongoose.connection,'readyState',originalState);else delete mongoose.connection.readyState}
})
