import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as frontegg from '../../scraper/frontegg/script.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('../../scraper/frontegg/fixtures/current-native-empty-20261206.json.gz',import.meta.url))))
const page=fixture.responses[0].body

test('Frontegg requires its current SEO identity and complete active openings section',()=>{
 assert.equal(frontegg.hasOfficialCareersPageSignal(page),true)
 assert.equal(frontegg.hasOfficialCareersPageSignal(page.replaceAll('Frontegg','Other company')),false)
 assert.equal(frontegg.hasOfficialCareersPageSignal(page.replace('id="positions"','id="other"')),false)
})

test('historical detail grammar remains available without authorizing a current vacancy or assigning country',()=>{
 const url='https://frontegg.com/careers/co/israel/DE.45E/senior-backend-developer/all'
 const listing=`<a href="${url}">Senior Backend Developer</a>`
 const detail='<title>Job opportunity: Senior Backend Developer</title><main><a href="/careers">All Jobs</a><h2>Senior Backend Developer</h2><p>Israel</p><h4>About The Position</h4><p>Build and optimize services using Node.js, TypeScript and AWS.</p><h4>Apply for this position</h4></main>'
 assert.deepEqual(frontegg.extractListingLinks(listing),[url])
 assert.equal(frontegg.hasOfficialJobDetailSignal(detail),true)
 assert.deepEqual(frontegg.parseJobDetail(detail,url),{title:'Senior Backend Developer',location:'Israel',jobDescription:'About The Position\nBuild and optimize services using Node.js, TypeScript and AWS.'})
 assert.throws(()=>frontegg.parseJobDetail('<h1>Placeholder</h1>',url),/no longer matches/)
 assert.equal(frontegg.VERIFIED_JOB_DETAIL_URL,null)
})

test('historical Israel-only cards are not the current native inventory contract',async()=>{
 const old='<title>Careers at Frontegg</title><h1>Careers at Frontegg</h1><h3>Current openings</h3><a href="/careers/co/israel/DE.45E/senior-backend-developer/all">Senior Backend Developer Apply now</a><a href="/careers/co/israel/TS.22A/support/all">Technical Support - Tier 2 Support Apply now</a>'
 const calls=[]
 await assert.rejects(frontegg.run({requestIntervalMs:0,fetchText:async url=>{calls.push(url);return old}}),/current publisher identity/)
 assert.deepEqual(calls,[frontegg.CAREERS_URL])
})

test('a missing current page fails before any follow-up public request',async()=>{
 const calls=[]
 await assert.rejects(frontegg.run({requestIntervalMs:0,fetchText:async url=>{calls.push(url);return '<h1>Frontegg</h1>'}}),/current publisher identity/)
 assert.deepEqual(calls,[frontegg.CAREERS_URL])
})
