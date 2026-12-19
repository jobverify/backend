import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createPersistentScraper,classifyPersistentCountry} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./nativeEvidence/current-collection-20261206.json.gz',import.meta.url))))
const SEARCH='https://public.zwayam.com/jobs/search',DETAIL='https://public.zwayam.com/jobs-service/v1/jobs/careersite'
const body=row=>{const bytes=Buffer.from(row.bodyBase64,'base64');assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha256);return bytes.toString()}
const priorRows=fixture.prior.responses.flatMap(row=>JSON.parse(body(row)).data.data.map(x=>x._source))
const current=new Map(fixture.current.responses.filter(row=>row.requestedURL!==DETAIL).map(row=>[row.requestedURL,row]))
const currentPage=JSON.parse(body(current.get(SEARCH)))
const first=currentPage.data.data[0]._source
const foreign=priorRows.find(row=>row.id===1217940)
const own=fixture.current.responses.find(row=>row.requestedURL===DETAIL&&row.requestBody.jobId===first.id)

async function replay({rows=[first,foreign],change=()=>{},nativeFetch=false,deny=null}={}){
 const requests=[],copy=structuredClone(rows)
 change(copy)
 const raw=async(url,options={})=>{
  requests.push({url,body:options.body})
  if(url===SEARCH){
   const payload=structuredClone(currentPage),counts=new Map()
   for(const row of copy)counts.set(row.text1,(counts.get(row.text1)||0)+1)
   Object.assign(payload.data,{data:copy.map(row=>({_source:row})),totalCount:copy.length,hasMoreData:false})
   payload.data.facets.Location=[...counts].map(([key,doc_count])=>({key,doc_count}))
   return{text:JSON.stringify(payload),finalUrl:url}
  }
  if(url===DETAIL){
   if(deny)return deny
   assert.equal(JSON.parse(options.body).jobId,first.id,'Only the explicitly India role needs full own criteria')
   return{text:body(own),finalUrl:url}
  }
  const packet=current.get(url);assert.ok(packet,'Uncaptured native request '+url)
  return{text:body(packet),finalUrl:packet.finalURL}
 }
 let jobs
 if(nativeFetch){
  const previous=globalThis.fetch
  globalThis.fetch=async(url,options)=>{
   const packet=await raw(String(url),options)
   const response=new Response(packet.text,{status:packet.status||200,headers:packet.headers||{'content-type':String(url).includes('persistent.com')?'text/html':'application/json'}})
   Object.defineProperty(response,'url',{value:packet.finalUrl||String(url)})
   return response
  }
  try{jobs=await createPersistentScraper({requestIntervalMs:0}).run()}finally{globalThis.fetch=previous}
 }else jobs=await createPersistentScraper({requestIntervalMs:0,fetchTextImpl:raw,fetchJsonImpl:async(url,options)=>JSON.parse((await raw(url,options)).text)}).run()
 return{jobs,requests}
}

test('Persistent captured Canada row is excluded before full own criteria without a false missing-office hold',async()=>{
 assert.equal(foreign.text1,'Canada');assert.equal(foreign.jobLocationRecord,undefined)
 const {jobs,requests}=await replay()
 assert.deepEqual(requests.filter(r=>r.url===DETAIL).map(r=>JSON.parse(r.body).jobId),[first.id])
 assert.equal(jobs.length,1)
 assert.equal(jobs[0].sourceNativeInventory.detailsSkippedForeign,1)
 assert.equal(jobs[0].sourceNativeInventory.closingStable,true)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
})

test('Persistent foreign exclusion preserves a contradictory country on a displayed native workplace',async()=>{
 const {jobs}=await replay({change:rows=>{rows[1].location='Pune, Maharashtra, India'}})
 assert.equal(jobs.length,1)
 assert.equal(jobs[0].sourceNativeInventory.unknownCountries,1)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
})

test('Persistent UK workplace spelling and United Kingdom native country share the same explicit country',()=>{
 const country=classifyPersistentCountry({...foreign,text1:'United Kingdom',location:'London;Northampton, UK'})
 assert.equal(country.known,true)
 assert.equal(country.india,false)
 assert.deepEqual(country.countryCodes,['GB'])
})

test('Persistent all five observed country contradictions remain held through complete closing enumeration',async()=>{
 const ids=fixture.selectedPriorIds.filter(id=>id!==foreign.id)
 const rows=[first,...ids.map(id=>priorRows.find(row=>row.id===id))]
 const {jobs,requests}=await replay({rows})
 assert.equal(jobs.length,1)
 assert.equal(jobs[0].sourceNativeInventory.unknownCountries,5)
 assert.equal(jobs[0].sourceNativeInventory.detailsSkippedCountryUnresolved,5)
 assert.equal(jobs[0].sourceNativeInventory.closingStable,true)
 assert.equal(requests.filter(r=>r.url===DETAIL).length,1)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
})

for(const [label,deny]of[
 ['HTTP451',{status:451,text:'Unavailable for legal reasons'}],
 ['HTTP200 challenge header',{status:200,text:'<html>Challenge</html>',headers:{'content-type':'text/html','cf-mitigated':'challenge'}}],
 ['HTTP200 challenge page',{status:200,text:'<html><head><title>Just a moment...</title></head><body>Checking your browser</body></html>',headers:{'content-type':'text/html'}}],
])test('Persistent production transport stops subsequent public requests after '+label,async()=>{
 const {jobs,requests}=await replay({rows:[first,{...first,id:first.id+1}],nativeFetch:true,deny})
 assert.equal(jobs.length,0)
 assert.equal(requests.filter(r=>r.url===DETAIL).length,1)
 assert.equal(requests.filter(r=>r.url===SEARCH).length,1,'No closing request follows the access stop')
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 assert.match(readInventoryEvidence(jobs).reason,/native-public-access-unavailable/)
})
