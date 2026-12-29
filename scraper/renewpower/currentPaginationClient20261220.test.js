import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runCurrentOfficialReNew} from './currentOfficial20261206.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-pagination-client-20261220.json.gz',import.meta.url))))
const CURRENT=fixture.packets[3].url,PREVIOUS=CURRENT.replace('h=c15e5bcb','h=2fd162d1')
const NEXT='https://careers.renew.com/tile-search-results/?q=&sortColumn=referencedate&sortDirection=desc&startrow=10'
const oldTag='<script src="'+PREVIOUS+'"></script>'
function prefix({listing=body=>body,program=body=>body,clientURL=CURRENT,responseURL=clientURL}={}){
 const calls=[],checkpoint=new Error('End of genuine four-response prefix; pagination not captured by this fixture')
 const options={now:()=>fixture.capturedAt,requestIntervalMs:0,collectionBudgetMs:90000,fetchImpl:async(url,init)=>{
  calls.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
  if(calls.length===5){assert.equal(url,NEXT);throw checkpoint}
  const index=calls.length-1,packet=fixture.packets[index];assert(packet)
  assert.equal(url,index===3?clientURL:packet.url)
  const body=index===2?listing(packet.body):index===3?program(packet.body):packet.body
  return Object.defineProperty(new Response(body,{status:packet.status,headers:packet.headers}),'url',{value:index===3?responseURL:packet.responseURL})
 }}
 return{calls,checkpoint,options}
}
const replaceLiteral=(body,from,to)=>{assert.ok(body.includes(from),'control must mutate the genuine declaration');return body.replace(from,to)}
const currentPath=new URL(CURRENT).pathname+new URL(CURRENT).search

test('current literal pagination client is verified in full before the first declared next-page read',async()=>{
 const {calls,checkpoint,options}=prefix()
 await assert.rejects(runCurrentOfficialReNew(options),error=>error===checkpoint)
 assert.equal(calls.length,5);assert.equal(calls[3],CURRENT)
})

test('previous reviewed version remains compatible using a labeled synthetic old declaration and identical actual program bytes',async()=>{
 const {calls,checkpoint,options}=prefix({listing:body=>replaceLiteral(body,currentPath,new URL(PREVIOUS).pathname+new URL(PREVIOUS).search),clientURL:PREVIOUS})
 await assert.rejects(runCurrentOfficialReNew(options),error=>error===checkpoint)
 assert.equal(calls.length,5)
})

for(const [name,replacement] of [
 ['unreviewed cache version',currentPath.replace('c15e5bcb','deadbeef')],
 ['foreign client origin','https://unreviewed.invalid'+currentPath],
 ['client URL credentials','https://someone@careers.renew.com'+currentPath],
 ['client URL fragment',currentPath+'#unreviewed'],
])test(name+' is rejected before a client request',async()=>{
 const {calls,options}=prefix({listing:body=>replaceLiteral(body,currentPath,replacement)})
 await assert.rejects(runCurrentOfficialReNew(options),/declared native pagination client/)
 assert.equal(calls.length,3)
})

test('two active approved pagination clients are ambiguous',async()=>{
 const {calls,options}=prefix({listing:body=>replaceLiteral(body,'</head>',oldTag+'</head>')})
 await assert.rejects(runCurrentOfficialReNew(options),/declared native pagination client/)
 assert.equal(calls.length,3)
})

test('an inert previous-version script cannot create an active client ambiguity',async()=>{
 const {calls,checkpoint,options}=prefix({listing:body=>replaceLiteral(body,'</body>','<template>'+oldTag+'</template></body>')})
 await assert.rejects(runCurrentOfficialReNew(options),error=>error===checkpoint)
 assert.equal(calls.length,5)
})

test('same-length alteration of the full client request method fails before pagination',async()=>{
 const {calls,options}=prefix({program:body=>replaceLiteral(body,'type:"GET"','type:"PUT"')})
 await assert.rejects(runCurrentOfficialReNew(options),/complete current pagination program/)
 assert.equal(calls.length,4)
})

test('current declared client cannot redirect to another response authority',async()=>{
 const {calls,options}=prefix({responseURL:CURRENT.replace('careers.renew.com','unreviewed.invalid')})
 await assert.rejects(runCurrentOfficialReNew(options),/public HTTP authority\/status/)
 assert.equal(calls.length,4)
})

test('changing the complete current initializer query fails before client acquisition',async()=>{
 const {calls,options}=prefix({listing:body=>replaceLiteral(body,'searchQuery: "?q=&sortColumn=referencedate&sortDirection=desc"','searchQuery: "?q=unknown&sortColumn=referencedate&sortDirection=desc"')})
 await assert.rejects(runCurrentOfficialReNew(options),/complete current pagination initializer/)
 assert.equal(calls.length,3)
})

test('removing the sole current declaration cannot be treated as an empty inventory',async()=>{
 const {calls,options}=prefix({listing:body=>replaceLiteral(body,currentPath,'/not-a-pagination-client.js')})
 await assert.rejects(runCurrentOfficialReNew(options),/declared native pagination client/)
 assert.equal(calls.length,3)
})
