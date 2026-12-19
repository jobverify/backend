import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {E,listing,mergeListings} from './nativeContract20261107.js'
import {qualifyProgram} from './nativeClientProfile20261107.js'
import {runMyKaarmaNative} from './nativeReader20261107.js'

const capture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/deployment-20261206/current-originals.json.gz',import.meta.url))))
const originals=new Map(capture.responses.map(row=>[row.url,row]))
const body=url=>Buffer.from(originals.get(url).bodyBase64,'base64').toString()
const digest=raw=>createHash('sha256').update(raw).digest('hex')
async function replay(mutate=p=>p,requests=[]){
 const visits=new Map()
 const jobs=await runMyKaarmaNative({fetchImpl:async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const occurrence=visits.get(url)??0;visits.set(url,occurrence+1);requests.push(url)
  const row=capture.runtimeResponses.filter(r=>r.url===url)[occurrence];assert.ok(row,'Only original captured native requests: '+url)
  const raw=Buffer.from(row.bodyBase64,'base64');assert.equal(digest(raw),row.bodySHA256);assert.equal(raw.length,row.bodyBytes)
  const packet=mutate({...row,body:raw.toString()},requests.length)
  return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.finalURL})
 }})
 return{jobs,requests}
}

test('MyKaarma current originals retain all native pages, identities and typed countries',()=>{
 const list=mergeListings([listing(body(E)),listing(body(E+'&page=1'),1)])
 assert.equal(list.items.length,24)
 assert.equal(list.groups.filter(g=>g.country==='IN').length,9)
})

test('MyKaarma current whole role, listing and application programs remain exact',()=>{
 for(const[url,row]of originals)if(url.includes('/_next/static/')){
  assert.doesNotThrow(()=>qualifyProgram(url,body(url)))
  assert.throws(()=>qualifyProgram(url,body(url)+'\nwindow.changed=true'),/Whole native program/)
 }
})

test('MyKaarma retained prior capture stops at the newly qualified ninth application that it never captured',async()=>{
 // The old 39-read capture held Data Analyst before reading its own application.
 // Preserve that genuine boundary; the complete fresh 40-read capture is separate.
 const requests=[];await assert.rejects(replay(p=>p,requests))
 assert.equal(requests.length,28)
 assert.equal(requests.at(-1),'https://ats.rippling.com/mykaarma/jobs/89f22afd-ec26-48b8-90d9-36f9f3f44d54/apply')
 assert.ok(requests.every(url=>!url.includes('/cdn-cgi/')&&!url.includes('cloudflare')))
})

for(const[name,change,pattern]of[
 ['unreviewed opaque length',s=>s.replace(/ut:'[^']*'/,"ut:'"+'a'.repeat(193)+"'"),/Passive context/],
 ['changed passive effects',s=>s.replaceAll('document.head.appendChild(s)','document.body.appendChild(s)'),/Passive context/],
 ['unknown build',s=>s.replaceAll('PrhvRovPvQMlzPdGWyB57','unknown-current-build'),/declaration/],
 ['unknown style',s=>s.replace('<style','<style data-unreviewed="true"'),/declaration/],
 ['different employer',s=>s.replaceAll('"companyName":"myKaarma"','"companyName":"Other employer"'),/employer|identity/],
])test('MyKaarma current parser rejects '+name,()=>assert.throws(()=>listing(change(body(E))),pattern))
