import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createLumberScraper} from '../../scraper/lumber/script.js'
import {readInventoryEvidence} from '../utils/inventoryEvidence.js'
import {readCurrentLumberBoard,readCurrentLumberDetail} from '../../scraper/lumber/currentInventory20261206.js'
const receipts=JSON.parse(gunzipSync(readFileSync(new URL('../../scraper/lumber/test-data/current-complete-20261206.json.gz',import.meta.url)))).receipts
const part=label=>structuredClone(receipts.find(r=>r.captureFile===`lumber-${label}-current.json.gz`))
test('Lumber current complete three-role inventory retains native US geography and full criteria',async()=>{
 let boardCount=0;const calls=[]
 const page=async url=>{calls.push(url);const r=url===part('declared').url?part(boardCount++?'closing':'declared'):structuredClone(receipts.find(r=>r.url===url));assert.ok(r,'Unexpected current URL '+url);return{...r,html:r.body}}
 const jobs=await createLumberScraper().run({fetchPage:page,fetchText:async url=>(await page(url)).html})
 assert.equal(jobs.length,3);assert.ok(jobs.every(j=>j.country==='United States'))
 assert.ok(jobs.every(j=>j.sourceDetailComplete===true&&j.jobDescription.length>1000))
 assert.equal(readInventoryEvidence(jobs)?.status,'complete-inventory');assert.equal(readInventoryEvidence(jobs)?.reportedTotal,3);assert.equal(readInventoryEvidence(jobs)?.indiaFacetCount,0)
 assert.equal(jobs.nativeCollectionEvidence.complete,true);assert.equal(boardCount,2)
})
test('Lumber does not infer US for unfamiliar geography or discard unqualified native rows',()=>{
 const html=part('declared').body
 assert.throws(()=>readCurrentLumberBoard(html.replaceAll('Portland, OR','Remote')),/country\/location/)
 assert.throws(()=>readCurrentLumberBoard(html.replace('<li class="list-group-item">','<li>Unqualified row</li><li class="list-group-item">')),/Unqualified board rows/)
 assert.throws(()=>readCurrentLumberBoard(`<template>${html}</template>`),/identity\/list/)
})
test('Lumber full detail proof requires matching identity, geography, active criteria and current apply control',()=>{
 const job=readCurrentLumberBoard(part('declared').body)[0],html=receipts.find(r=>r.url===job.sourceUrl).body
 for(const changed of [html.replaceAll('Portland, OR','Remote'),html.replace('id="job-description"','id="unrelated-description"'),html.replace('id="form_submit_new_resume"','id="removed-application"')])assert.throws(()=>readCurrentLumberDetail(changed,job),/description|location|application/)
})
test('Lumber preserves denial metadata and makes no later detail or closing read',async()=>{
 const calls=[];await assert.rejects(createLumberScraper().run({fetchPage:async url=>{
  calls.push(url);const r=structuredClone(receipts.find(r=>r.url===url));assert.ok(r)
  if(url.includes('/apply/'))return{status:429,url,headers:{'retry-after':'120'},html:'Rate limited'}
  return{...r,html:r.body}
 }}),error=>error.status===429&&error.failureKind==='blocked_or_access_denied'&&error.abortRetries&&error.originalResponse.headers['retry-after']==='120')
 assert.equal(calls.length,4)
})
