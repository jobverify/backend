import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'

const packets=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-proof-20261220.json.gz',import.meta.url)))).packets
const original=()=>packets.map(p=>({status:p.status,url:p.finalURL,html:Buffer.from(p.bodyBase64,'base64').toString('utf8')}))
const inject=(html,addition)=>html.replace('</body>',addition+'</body>')
async function collect(pages){let calls=0;const jobs=await run({fetchPage:async url=>{const p=pages[calls++];assert(p,'no extra source read');assert.equal(url,p.url);return p}});return{jobs,calls}}
test('current authored empty contract requires five source reads and retains configured-only scope and full native pages',async()=>{
 const{jobs,calls}=await collect(original())
 assert.equal(calls,5);assert.equal(jobs.length,0)
 const evidence=readInventoryEvidence(jobs)
 assert.equal(evidence.status,'verified-empty');assert.equal(evidence.listingComplete,true)
 assert.equal(evidence.surface,'https://www.enmovil.ai/careers');assert.equal(evidence.pagesFetched,5)
 assert.equal(evidence.lifecycleCleanupAllowed,false)
 assert.equal(jobs.nativeCollectionEvidence.companyScopeComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.configuredCareersScopeComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.pages.length,5)
 assert.equal(jobs.nativeCollectionEvidence.pages[2].html,original()[2].html)
})
for(const[name,mutate]of[
 ['hidden empty heading',s=>s.replace(/<h1\b/,'<h1 hidden')],
 ['CSS-hidden empty heading',s=>inject(s,'<style>h1{display:none!important}</style>')],
 ['inert empty heading',s=>s.replace(/<h1\b/,'<h1 inert')],
 ['metadata-only empty declaration',s=>s.replace(/(<h1\b[^>]*>)No open roles right now\.(<\/h1>)/,'$1Careers$2')],
 ['country-filtered empty declaration',s=>s.replaceAll('No open roles right now.','No open roles right now in India.')],
 ['array-valued JobPosting type',s=>inject(s,'<script type="application/ld+json">{"@type":["Thing","JobPosting"],"title":"Engineer","jobLocation":{"addressCountry":"France"}}</script>')],
 ['embedded application JSON role',s=>inject(s,'<script type="application/json">{"data":{"@graph":[{"@type":["JobPosting"],"title":"Engineer"}]}}</script>')],
 ['escaped structured JobPosting type',s=>inject(s,'<script type="application/ld+json">{"\\u0040type":["https://schema.org/Job\\u0050osting"],"title":"Engineer"}</script>')],
 ['inert structured role contradiction',s=>inject(s,'<template><script type="application/ld+json">{"@type":["JobPosting"],"title":"Engineer"}</script></template>')],
 ['malformed structured data',s=>inject(s,'<script type="application/ld+json">{not json}</script>')],
 ['visible application contradiction',s=>inject(s,'<a href="https://jobs.ashbyhq.com/enmovil/role">Apply now</a>')],
])test('current empty proof rejects '+name,async()=>{
 const pages=original();pages[2].html=mutate(pages[2].html);pages[4].html=pages[2].html
 assert.notEqual(pages[2].html,original()[2].html)
 await assert.rejects(collect(pages),/careers|empty|public jobs/i)
})
test('closing configured careers content must reconcile exactly',async()=>{
 const pages=original();pages[4].html=pages[4].html.replace('short note','different note')
 await assert.rejects(collect(pages),/closing|changed|reconcil/i)
})
test('closing denial cannot yield empty proof',async()=>{
 const pages=original();pages[4].status=403
 await assert.rejects(collect(pages),/closing|careers|403/i)
})
test('actual registered default uses the five-source-read proof without shared alternate-host recovery',async()=>{
 const previous=globalThis.fetch,pages=original();let calls=0
 globalThis.fetch=async(url,init)=>{
  const p=pages[calls++];assert(p,'no extra or alternate-host request');assert.equal(url,p.url)
  assert.equal(init.redirect,'follow')
  return Object.defineProperty(new Response(p.html,{status:p.status}), 'url',{value:p.url})
 }
 try{
  const provider=getScraperCatalog().find(p=>p.source==='enmovil')
  const jobs=await createCatalogScraper(provider).run({})
  assert.equal(calls,5);assert.equal(readInventoryEvidence(jobs).status,'verified-empty')
  assert.equal(jobs.emptyOnlyRecruitmentRecovery,undefined)
  assert.equal(jobs.nativeCollectionEvidence.companyScopeComplete,false)
 }finally{globalThis.fetch=previous}
})
for(const reason of[null,0,Object.freeze({caller:'exact closing reason'})])test('caller closing cancellation wins over empty proof: '+String(reason),async()=>{
 const owner=new AbortController(),pages=original();let calls=0
 await assert.rejects(run({signal:owner.signal,fetchPage:async()=>{const p=pages[calls++];if(calls===5)owner.abort(reason);return p}}),error=>error===reason)
 assert.equal(calls,5)
})
