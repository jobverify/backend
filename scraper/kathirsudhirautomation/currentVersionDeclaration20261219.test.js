import fs from 'node:fs'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
globalThis.fetch=async()=>{throw Error('Uncaptured network forbidden')}
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
const home=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/home-version-20261219.json.gz',import.meta.url))))
const homeText=Buffer.from(home.bodyBase64,'base64').toString('utf8'),career=fixture.responses[1]
const declared='https://www.kathirsudhirautomation.com/wp-content/litespeed/js/0b5300823a9b3a7247f1ffbca64a5ae4.js?ver=4239c'
assert.ok(homeText.includes(declared))
function transport(change=(_url,_count,text)=>text){
 const requests=[],occurrences=new Map()
 return{requests,fetch:async(url,init)=>{
  const packet=url===home.url?home:url===career.url?career:null
  assert.ok(packet&&requests.length<4,'Only declared original documents');requests.push({url,init})
  const count=(occurrences.get(url)??0)+1;occurrences.set(url,count)
  const text=change(url,count,Buffer.from(packet.bodyBase64,'base64').toString('utf8'))
  return Object.defineProperties(new Response(text,{status:packet.status,headers:packet.headers}),{url:{value:packet.finalURL??packet.finalUrl},redirected:{value:packet.redirected}})
 }}
}
const reject=async promise=>promise.then(()=>assert.fail('Expected declaration/context rejection'),error=>assert.ok(/programme declarations changed|whole declared jobs programme changed|opening\/closing publication changed/.test(String(error?.message)),'Wrong bounded error: '+String(error?.name)+': '+String(error?.message).slice(0,250)))
for(const entry of ['public','registered'])test(entry+' retains genuine changed opaque version declaration without browser qualification',async t=>{
 const io=transport();t.mock.method(globalThis,'fetch',io.fetch)
 let jobs
 try{jobs=await(entry==='public'?run({requestIntervalMs:0}):createCatalogScraper(getScraperCatalog().find(item=>item.source==='kathirsudhirautomation')).run({requestIntervalMs:0}))}
 catch(error){assert.fail('Expected unqualified role data: '+String(error?.message).slice(0,250))}
 assert.equal(jobs.length,0);assert.equal(io.requests.length,4)
 const audit=jobs.nativeCollectionEvidence;assert.equal(audit.observedRecordCount,9);assert.equal(audit.qualifiedRecordCount,0)
 assert.equal(audit.sourceBrowserPublicationComplete,false);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
 for(const cohort of [audit.opening,audit.closing])assert.equal(cohort.documents[0].scriptDeclarations.at(-1)['data-src'],declared)
 assert.ok(audit.rawPages.every(item=>item.bodyBase64),'Whole original document bytes retained')
})
for(const[name,replacement]of[
 ['changed path',declared.replace('0b530082','1b530082')],
 ['changed origin',declared.replace('www.kathirsudhirautomation.com','example.invalid')],
 ['extra query',declared+'&mode=other'],
 ['duplicate version',declared+'&ver=2f92c'],
 ['fragment',declared+'#other'],
 ['missing version',declared.split('?')[0]],
 ['unreviewed version form',declared.replace('4239c','arbitrary')],
])test('opaque version admission rejects '+name,async()=>{
 const io=transport((url,_count,text)=>url===home.url?text.replace(declared,replacement):text)
 await reject(run({requestIntervalMs:0,fetchImpl:io.fetch}));assert.equal(io.requests.length,1)
})
test('opaque version admission rejects changed declaration attributes',async()=>{
 const io=transport((url,_count,text)=>url===home.url?text.replace('data-src="'+declared+'"','src="'+declared+'"'):text)
 await reject(run({requestIntervalMs:0,fetchImpl:io.fetch}));assert.equal(io.requests.length,1)
})
test('admitted opaque version does not relax the whole literal role programme',async()=>{
 const io=transport((url,_count,text)=>url===career.url?text.replace('title:"SCM Engineer",','title:"Changed role",'):text)
 await reject(run({requestIntervalMs:0,fetchImpl:io.fetch}));assert.equal(io.requests.length,2)
})
test('opening and closing retain exact full external declaration agreement',async()=>{
 const io=transport((url,count,text)=>url===home.url&&count===2?text.replace(declared,declared.replace('4239c','2f92c')):text)
 await reject(run({requestIntervalMs:0,fetchImpl:io.fetch}));assert.equal(io.requests.length,4)
})
