import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {inspectAttSearch,parseAttDetail} from './nativeContract.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-structured-20261206.json.gz',import.meta.url))))
const listing=fixture.requests.find(row=>row.url.includes('/search-jobs?')).body
const detail=fixture.requests.find(row=>row.url.includes('/job/')).body
const row=inspectAttSearch(listing).rows[0]
const now='2026-12-06T00:00:00.000Z'

test('current AT&T JSON-LD literal description tabs preserve the visible criteria and exact role identity',()=>{
  const job=parseAttDetail(detail,row,{now})
  assert.equal(job.jobId,'R-130899-1')
  assert.equal(job.nativeJobId,'104174512784')
  assert.equal(job.title,'Specialist System Engineering - Cloud Migration - Interface Lead / Interface Governance')
  assert.equal(job.postedAt,'2026-12-04T00:00:00.000Z')
  assert.equal(job.country,'India')
  assert.equal(job.sourceDetailComplete,true)
  assert.match(job.nativeStructuredDescription,/\tReview, validate, and maintain application interface inventories/)
  assert.match(job.sourceDescription,/Interface Governance & Dependency Management/)
})

test('repairing JSON whitespace does not admit malformed structured identity syntax',()=>{
  const changed=detail.replace('"@type":"JobPosting"','"@type":JobPosting')
  assert.notEqual(changed,detail)
  assert.throws(()=>parseAttDetail(changed,row,{now}),/Malformed native structured role/)
})

test('an existing backslash followed by a literal tab stays an invalid JSON escape',()=>{
  const changed=detail.replace('\tReview, validate, and maintain application interface inventories','\\\tReview, validate, and maintain application interface inventories')
  assert.notEqual(changed,detail)
  assert.throws(()=>parseAttDetail(changed,row,{now}),/Malformed native structured role/)
})

test('literal structured whitespace cannot hide a disagreement with the visible role criteria',()=>{
  const changed=detail.replace('\tReview, validate, and maintain application interface inventories','\tReview, validate, and remove application interface inventories')
  assert.notEqual(changed,detail)
  assert.throws(()=>parseAttDetail(changed,row,{now}),/descriptions conflict/)
})
