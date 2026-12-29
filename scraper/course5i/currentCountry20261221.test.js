import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const publisher='https://www.c5i.ai/careers/',terms='https://www.c5i.ai/terms-of-use/'
const ajax='https://www.c5i.ai/wp-admin/admin-ajax.php'
const bytes=gunzipSync(readFileSync(new URL('./test-data/current-publisher-20261221.html.gz',import.meta.url)))
assert.equal(createHash('sha256').update(bytes).digest('hex'),'8278897d9362f63ee539e28fc7204a3074f431e862795e07eddf44312edb7ced')
const current=bytes.toString('utf8')
const indiaOption=/<option value="india"[^>]*>\s*India\s*<\/option>/
const currentBlock='<div class="country-block" data-country="india" style="display:none;">'
const usOption='<option value="united-states">United States</option>'
// Synthetic second-country control, not a captured current US publication.
const usBlock='<div class="country-block" data-country="united-states" style="display:none;"><button class="nav-link" data-city="New Jersey" data-bs-toggle="pill">New Jersey</button><div class="jobs-wrap" data-city="New Jersey"></div></div>'
const pair=current.replace('</select>',usOption+'</select>').replace(currentBlock,usBlock+currentBlock)
const response=body=>new Response(body,{status:200})

async function prefix(html){
 const stop=new Error('controlled stop before the uncaptured legal page'),calls=[]
 let error
 try{await run({fetchImpl:async(url,init)=>{
  calls.push({url,method:init.method})
  if(calls.length===1){assert.equal(url,publisher);return response(html)}
  assert.equal(url,terms)
  throw stop
 }})}catch(caught){error=caught}
 return {calls,error,stop}
}

test('the captured India-only publication reaches the required legal identity read',async()=>{
 const result=await prefix(current)
 assert.equal(result.error,result.stop)
 assert.deepEqual(result.calls,[{url:publisher,method:'GET'},{url:terms,method:'GET'}])
})

test('a declared India and United States pair still reaches legal identity qualification',async()=>{
 const result=await prefix(pair)
 assert.equal(result.error,result.stop)
 assert.equal(result.calls.length,2)
})

for(const [name,html] of [
 ['an unknown country',current.replace(indiaOption,'<option value="canada">Canada</option>')],
 ['a mismatched India label',current.replace(indiaOption,'<option value="india">United States</option>')],
 ['duplicate India declarations',current.replace('</select>','<option value="india">India</option></select>')],
 ['a United States only declaration',current.replace(indiaOption,usOption).replace('data-country="india"','data-country="united-states"')],
 ['no real country declaration',current.replace(indiaOption,'')],
 ['an additional unreviewed country',pair.replace('</select>','<option value="canada">Canada</option></select>')],
 ['an undeclared country block',current.replace('data-country="india"','data-country="canada"')],
 ['a duplicate country block',current.replace(currentBlock,'<div class="country-block" data-country="india" style="display:none;"></div>'+currentBlock)],
 ['an independently hidden country block',current.replace(currentBlock,currentBlock.replace('<div ','<div hidden '))],
 ['an inactive city tab',current.replace(/<button\b[^>]*data-city="Bengaluru"[^>]*>[\s\S]*?<\/button>/,button=>'<template>'+button+'</template>')],
 ['an unreviewed native client',current.replace("form.append('action', 'c5i_jobs_by_city')","form.append('action', 'unreviewed_action')")],
])test(name+' cannot authorize a native inventory read',async()=>{
 assert.notEqual(html,current)
 const result=await prefix(html)
 assert.match(result.error?.message??'',/country|city|configuration|client|contract/i)
 assert.equal(result.calls.length,1)
})

// These legal and empty inventory responses are explicit synthetic controls.
// Only the publisher body above was acquired from the live source.
const legal='<html><head><title>Terms of Use | C5i</title></head><body><p>This site (c5i.ai) is owned and operated by Course5 Intelligence.</p><p>the terms C5i, Course5, and Course5 Intelligence should be considered synonymous</p></body></html>'
const empty=JSON.stringify({success:true,data:{code:200,data:{careersJobsList:[],count:0,hasNext:false,offsetToken:null}}})
function emptyInventory(closing=current,inventoryBody=empty){
 const calls=[]
 let publishers=0
 return {calls,fetchImpl:async(url,init)=>{
  calls.push({url,method:init.method,city:init.body?.get('city')})
  if(url===publisher)return response(++publishers===1?current:closing)
  if(url===terms)return response(legal)
  assert.equal(url,ajax)
  assert.equal(init.method,'POST')
  assert.deepEqual(Object.fromEntries(init.body),{action:'c5i_jobs_by_city',nonce:'e7b3bb8587',city:'Bengaluru'})
  return response(inventoryBody)
 }}
}

test('an explicit empty India city census requires both reads and the closing configuration',async()=>{
 const transport=emptyInventory(),jobs=await run({fetchImpl:transport.fetchImpl})
 assert.equal(jobs.length,0)
 assert.equal(jobs.nativeCollectionEvidence.indiaRecords,0)
 assert.deepEqual(jobs.nativeCollectionEvidence.countryInventories,[{city:'Bengaluru',country:'India',count:0,hasNext:false,offsetToken:null}])
 assert.equal(readInventoryEvidence(jobs).status,'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.deepEqual(transport.calls.map(({url})=>url),[publisher,terms,ajax,ajax,publisher])
})

test('a newly declared foreign country during collection prevents a complete empty result',async()=>{
 const transport=emptyInventory(pair)
 await assert.rejects(run({fetchImpl:transport.fetchImpl}),/closing native country configuration changed/)
 assert.equal(transport.calls.length,5)
})

test('an empty first page with a declared continuation cannot establish an empty India inventory',async()=>{
 const partial=JSON.stringify({success:true,data:{code:200,data:{careersJobsList:[],count:1,hasNext:true,offsetToken:'synthetic-next-page'}}})
 const transport=emptyInventory(current,partial),jobs=await run({fetchImpl:transport.fetchImpl})
 assert.equal(jobs.length,0)
 assert.equal(jobs.nativeCollectionEvidence.observedInventoryComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.reportedTotal,null)
 assert.deepEqual(jobs.nativeCollectionEvidence.remainingConditions,['native-next-page-contract-unqualified'])
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(transport.calls.length,5)
})
