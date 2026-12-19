import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createEncompassScraper} from '../../scraper/encompass/script.js'
import {readInventoryEvidence} from '../utils/inventoryEvidence.js'
import {readCurrentFeedDeclaration} from '../../scraper/encompass/currentFeed20261206.js'
import {readNativeDocument} from '../utils/activeNativeHtml.js'
const receipts=JSON.parse(gunzipSync(readFileSync(new URL('../../scraper/encompass/test-data/current-complete-20261206.json.gz',import.meta.url)))).receipts
const receipt=part=>structuredClone(receipts.find(r=>r.captureFile===`encompass-${part}-current.json.gz`))
test('Encompass current declared complete empty feed carries verified inventory through its source entrypoint',async()=>{
 const reads=[];let feeds=0
 const jobs=await createEncompassScraper().run({now:()=> '2026-12-06T05:40:00.000Z',fetchPage:async url=>{
  reads.push(url);let r
  if(url==='https://www.encompasscorporation.com/')r=receipt('homepage')
  else if(url.replace(/\/$/,'')==='https://www.encompasscorporation.com/careers')r=receipt('initial')
  else if(url==='https://encompass.pinpointhq.com/')r=receipt('declared')
  else if(url==='https://encompass.pinpointhq.com/postings.json')r=receipt(feeds++?'closing':'feed')
  else throw Error('Unexpected current URL '+url)
  return{...r,html:r.body}
 },fetchJson:async()=>JSON.parse(receipt('feed').body)})
 assert.equal(jobs.length,0)
 assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty')
 assert.equal(readInventoryEvidence(jobs)?.listingComplete,true)
 assert.equal(readInventoryEvidence(jobs)?.reportedTotal,0)
 assert.equal(jobs.nativeCollectionEvidence?.complete,true)
 assert.equal(feeds,2)
})
test('Encompass requires the active unfiltered component and its matching mount',()=>{
 const html=receipt('declared').body
 assert.equal(readCurrentFeedDeclaration(html),'https://encompass.pinpointhq.com/postings.json')
 const script=readNativeDocument(html).nodes(n=>n.tag==='script'&&n.attrs['data-component-name']==='External::Jobs')[0].raw
 const changedProps=change=>{const props=JSON.parse(script);change(props);return html.replace(script,JSON.stringify(props))}
 for(const [label,changed]of [['pagination',changedProps(p=>p.showPagination=true)],['filters',changedProps(p=>p.excludeFilters[0].values=['excluded'])],['component',html.replace('data-component-name="External::Jobs"','data-component-name="Unrelated"')],['inert',`<template>${html}</template>`]])assert.throws(()=>readCurrentFeedDeclaration(changed),/component|feed contract|excluded inventory/,label)
})
const replay=async({feed='{"data":[]}',closing=feed,blocked=false}={})=>{
 let count=0;const calls=[]
 try{const jobs=await createEncompassScraper().run({fetchPage:async url=>{
  calls.push(url);let r=url.includes('encompasscorporation')?receipt('initial'):url.endsWith('postings.json')?{...receipt(count++?'closing':'feed'),body:count===1?feed:closing}:receipt('declared')
  if(blocked&&url==='https://encompass.pinpointhq.com/')r={...r,status:403,headers:{'cf-mitigated':'challenge'},body:'<title>Just a moment...</title>'}
  return{...r,html:r.body}
 }});return{jobs,calls}}catch(error){return{error,calls}}
}
test('Encompass rejects malformed, nonempty, paginated, or changed feed inventories',async()=>{
 for(const value of ['{}','{"data":[],"next":"page2"}','{"data":[{"id":"new"}]}','not JSON'])assert.match((await replay({feed:value})).error.message,/feed|response contract/)
 assert.match((await replay({closing:'{"data":[{"id":"new"}]}'})).error.message,/postings requiring/)
})
test('Encompass preserves a denied original response and stops before its feed',async()=>{
 const {error,calls}=await replay({blocked:true})
 assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(error.status,403);assert.equal(error.abortRetries,true)
 assert.equal(error.originalResponse.headers['cf-mitigated'],'challenge');assert.equal(calls.length,2)
})
