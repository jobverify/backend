import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run,HOMEPAGE_URL,CAREERS_URL} from './script.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-outage-20261206.json.gz',import.meta.url))))
const homepage=fixture.responses.find(r=>r.requestedUrl===HOMEPAGE_URL)
test('the current native HTTP504 remains an unavailable inventory, never an empty list',async()=>{
 const calls=[],row=fixture.responses.find(r=>r.requestedUrl===CAREERS_URL)
 assert.equal(row.status,504)
 const failure=Object.assign(Error('HTTP '+row.status+' for '+CAREERS_URL),{status:row.status,responseUrl:row.finalUrl,retryDelayMs:1200})
 await assert.rejects(run({fetchText:async url=>{calls.push(url);if(url===HOMEPAGE_URL)return homepage.body;throw failure}}),error=>{
  assert.equal(error,failure);assert.equal(error.status,504);assert.equal(error.abortRetries,true)
  assert.equal(error.retryDelayMs,1200);assert.equal(error.lifecycleCleanupAllowed,false)
  assert.equal(classifyScraperError(error).failureKind,'network_or_timeout');return true
 })
 assert.deepEqual(calls,[HOMEPAGE_URL,CAREERS_URL])
})
test('an unreachable careers body is unavailable even when the homepage accepts general CVs',async()=>{
 await assert.rejects(run({fetchText:async url=>url===HOMEPAGE_URL?homepage.body:'Runtime is unreachable'}),error=>{
  assert.equal(error.abortRetries,true);assert.equal(error.lifecycleCleanupAllowed,false)
  assert.equal(error.status,undefined);assert.equal(classifyScraperError(error).failureKind,'network_or_timeout');return true
 })
})
test('a denied current careers read preserves its exact error without another request',async()=>{
 const calls=[],failure=Object.assign(Error('HTTP403'),{status:403,abortRetries:true})
 await assert.rejects(run({fetchText:async url=>{calls.push(url);if(url===HOMEPAGE_URL)return homepage.body;throw failure}}),error=>error===failure)
 assert.deepEqual(calls,[HOMEPAGE_URL,CAREERS_URL])
})
