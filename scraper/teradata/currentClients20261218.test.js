import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {boardContext,currentClientSlugger,createNativeTeradataScraper,API} from './native.js'
const packets=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-clients-20261218.json.gz',import.meta.url))))
const text=p=>Buffer.from(p.bodyBase64,'base64').toString()
const board=packets.find(p=>p.url==='https://careers.teradata.com/jobs')
test('Teradata current paired clients bind the same reviewed native URL and search contract',()=>{
 const context=boardContext(text(board))
 assert.equal(context.clients[0].url,'https://assets.gr8people.com/builds/app-career-site/_next/static/chunks/pages/_app-d18ed146e88552ea.js')
 const slug=currentClientSlugger(text(packets.find(p=>p.url===context.clients[0].url)))
 assert.equal(slug('C++ & Développeur / Pune'),'c-and-developpeur-pune')
})
test('Teradata current cohort reaches the declared persisted API and retains an access denial',async()=>{
 const calls=[]
 await assert.rejects(createNativeTeradataScraper().run({minIntervalMs:0,fetchImpl:async(url,init={})=>{
  calls.push(url)
  if(url===API){assert.equal(JSON.parse(init.body).extensions.trustedDocument.id,'search-jobs');return Object.defineProperty(Response.json({errors:[{message:'Not authenticated',extensions:{code:'UNAUTHENTICATED'}}]}),'url',{value:url})}
  const p=packets.find(p=>p.url===url);assert.ok(p,'Only current declared requests')
  return Object.defineProperty(new Response(text(p),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }}),error=>/access|unauth|restricted|denied/i.test(error.message))
 assert.equal(calls.at(-1),API);assert.equal(calls.length,5)
})
