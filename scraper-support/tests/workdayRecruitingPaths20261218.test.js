import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {runWorkdayScraper} from '../myworkday/engine.js'

const captures=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/workdayRecruitingPaths20261218.json.gz',import.meta.url))))
const decode=p=>Buffer.from(p.bodyBase64,'base64').toString()
for(const capture of captures)assert.equal(createHash('sha256').update(Buffer.from(capture.listing.bodyBase64,'base64')).digest('hex'),capture.listingSHA256)

// Captured native listing rows and bootstrap bytes are genuine. The one-row
// envelope is an explicit parser control, not a company inventory. No native
// detail or source identifier is invented: abort before uncaptured detail reads.
async function exercise(t,capture,{proof=false,edit=()=>{},detailBase,complete=false,closingEdit}={}){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'workday-recruiting-path-'))
 t.after(()=>{const target=fs.realpathSync(directory);assert.equal(path.dirname(target),fs.realpathSync(os.tmpdir()));assert.ok(path.basename(target).startsWith('workday-recruiting-path-'));fs.rmSync(target,{recursive:true})})
 const board=new URL(capture.bootstrap.url);board.search='';board.hash=''
 const api=capture.listing.url,row=JSON.parse(decode(capture.listing)).jobPostings[0]
 edit(row)
 const corporate='https://recruiting-control.example/careers',stop=Error('Controlled stop before uncaptured native detail'),controller=new AbortController(),reads=[]
 let listingCount=0,jobs
 fs.writeFileSync(path.join(directory,'config.json'),JSON.stringify({listingStrategy:'jobs-api',jobsApiUrl:api,
   detailUrlBase:detailBase||board.href,locationCountry:null,searchText:'',
   ...(proof?{inventoryScope:'complete-board-country-proof',officialCareersUrl:corporate}:{}),
   detailEnrichmentBudgetMs:1000}))
 t.mock.method(globalThis,'fetch',async(input,init={})=>{
   const url=String(input),method=init.method||'GET';reads.push({url,method})
   let response
   if(method==='POST'){assert.equal(url,api);const listingRow=structuredClone(row);if(++listingCount===2)closingEdit?.(listingRow);response=Response.json({total:1,jobPostings:[listingRow],facets:[]})}
   else if(url===corporate)response=new Response('<html><body><a href="'+board.href+'">Current jobs</a></body></html>',{headers:{'content-type':'text/html'}})
   else if(!url.includes('/job/'))response=new Response(decode(capture.bootstrap),{status:200,headers:capture.bootstrap.headers})
   else if(complete&&url===capture.detail.url)response=new Response(decode(capture.detail),{status:capture.detail.status,headers:capture.detail.headers})
   else {controller.abort(stop);throw stop}
   Object.defineProperty(response,'url',{value:url});return response
 })
 let error
 try{jobs=await runWorkdayScraper({source:capture.source,company:capture.source,baseUrl:board.href,scraperDir:directory,
   signal:controller.signal,nativeDetailRecovery:false,retryBaseDelayMs:0,requestTimeoutMs:1000,
   requestScheduler:{acquire:async()=>()=>{},recordRateLimit(){}}})}catch(e){error=e}
 return {error,stop,reads,row,api,jobs,listingCount}
}

for(const capture of captures)for(const proof of [false,true])test(`${capture.source} genuine recruiting path reaches native detail (${proof?'whole-board proof':'classic'})`,async t=>{
 const result=await exercise(t,capture,{proof})
 assert.equal(result.error,result.stop)
 assert.ok(result.reads.some(r=>r.method==='GET'&&r.url===result.api.slice(0,-5)+result.row.externalPath))
})

test('recruiting whole-board parser reconciles closing native identity using a genuine detail',async t=>{
 const result=await exercise(t,captures.find(c=>c.source==='imeg'),{proof:true,complete:true})
 assert.equal(result.error,undefined)
 assert.equal(result.listingCount,2)
 assert.equal(result.jobs.length,1)
 assert.equal(result.jobs[0].sourceDetailComplete,true)
})

for(const [name,closingEdit] of [
 ['traversal',row=>row.externalPath='/job/../job/Engineer_R1'],
 ['encoded separator',row=>row.externalPath='/job/India%2fOther/Engineer_R1'],
 ['foreign origin',row=>row.externalPath='https://foreign.example/job/Engineer_R1'],
])test('recruiting closing pass still rejects '+name,async t=>{
 const result=await exercise(t,captures.find(c=>c.source==='imeg'),{proof:true,complete:true,closingEdit})
 assert.equal(result.listingCount,2)
 assert.equal(result.error?.name,'WorkdayIncompleteListingError')
 assert.match(result.error.message,/closing complete-board role identity/)
 assert.equal(result.jobs,undefined)
})

for(const proof of [false,true])for(const [label,edit,detailBase] of [
 ['parent traversal',row=>row.externalPath='/job/../job/Engineer_R1'],
 ['encoded traversal',row=>row.externalPath='/job/%2e%2e/job/Engineer_R1'],
 ['encoded separator',row=>row.externalPath='/job/India%2fOther/Engineer_R1'],
 ['encoded backslash',row=>row.externalPath='/job/India%5cOther/Engineer_R1'],
 ['double-encoded traversal',row=>row.externalPath='/job/%252e%252e/Engineer_R1'],
 ['raw backslash',row=>row.externalPath='/job/India\\Other/Engineer_R1'],
 ['query',row=>row.externalPath+='?unreviewed=1'],
 ['fragment',row=>row.externalPath+='#unreviewed'],
 ['absolute foreign URL',row=>row.externalPath='https://foreign.example/job/Engineer_R1'],
 ['tenant switch',()=>{},'https://wd5.myworkdaysite.com/en-US/recruiting/other/External'],
 ['board switch',()=>{},'https://wd5.myworkdaysite.com/en-US/recruiting/microchiphr/Other'],
 ['origin switch',()=>{},'https://wd1.myworkdaysite.com/en-US/recruiting/microchiphr/External'],
 ['credentialed URL',()=>{},'https://user@wd5.myworkdaysite.com/en-US/recruiting/microchiphr/External'],
 ['HTTP origin',()=>{},'http://wd5.myworkdaysite.com/en-US/recruiting/microchiphr/External'],
])test(`recruiting route rejects ${label} (${proof?'whole-board proof':'classic'})`,async t=>{
 const result=await exercise(t,captures[0],{proof,edit,detailBase})
 assert.notEqual(result.error,result.stop)
 assert.match(result.error?.message||'',/identity|listing|scope|board/i)
 assert.equal(result.reads.filter(r=>r.url.includes('/job/')).length,0)
})
