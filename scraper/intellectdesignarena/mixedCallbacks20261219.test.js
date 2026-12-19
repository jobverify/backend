import test,{mock} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {parse} from 'acorn'

globalThis.fetch=()=>{throw Error('Mixed dispatch tests forbid uncaptured network')}
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
const provider=getScraperCatalog().find(p=>p.source==='intellectdesignarena')
const registered=options=>createCatalogScraper(provider).run(options)
const templates={}
for(const statement of parse(fs.readFileSync(new URL('./script.test.js',import.meta.url),'utf8'),{ecmaVersion:'latest',sourceType:'module'}).body){
  for(const declaration of statement.declarations??[]){
    if(['officialHomepageHtml','officialCareersHtml'].includes(declaration.id.name)){
      assert.equal(declaration.init.type,'TemplateLiteral');assert.equal(declaration.init.expressions.length,0)
      templates[declaration.id.name]=declaration.init.quasis[0].value.cooked
    }
  }
}
const profile=JSON.parse(fs.readFileSync(new URL('./reviewedCurrent20261219.json',import.meta.url)))
const historicalOptions=calls=>({
  fetchText:async url=>{calls.push({url});return url.endsWith('/careers/')?templates.officialCareersHtml:templates.officialHomepageHtml},
  fetchJson:async(url,options)=>{calls.push({url,body:options.body});return url.endsWith('/config.json')?{apiURL:'https://cloud.myadrenalin.com',apiPath:'/CandidateMAX/',language:'en',CompanyTitle:'Candidate Portal'}:structuredClone(profile.listing.observedEnvelope)},
})
const mixedError=error=>error instanceof TypeError&&/cannot mix fetchImpl with legacy fetchText\/fetchJson/.test(error.message)

for(const legacy of ['fetchText','fetchJson','both'])test('registered dispatch rejects fetchImpl mixed with '+legacy+' before any transport',async()=>{
  const calls=[],callbacks=historicalOptions(calls)
  const options={sourceTimeoutMs:1,maxRequests:1,requestIntervalMs:0,fetchImpl:async()=>{calls.push({strict:true});throw Error('strict transport must not be called')}}
  if(legacy!=='fetchJson')options.fetchText=callbacks.fetchText
  if(legacy!=='fetchText')options.fetchJson=callbacks.fetchJson
  await assert.rejects(registered(options),mixedError)
  assert.deepEqual(calls,[])
})

test('registered explicit legacy-only callbacks retain the historical four-read compatibility contract',async()=>{
  const calls=[],jobs=await registered(historicalOptions(calls))
  assert.equal(jobs.length,0);assert.equal(calls.length,4)
  assert.equal(calls[3].body,JSON.stringify({CompanyID:'INTELLECT',Flag:'INTELLECT'}))
})

for(const reason of [null,false,0,'cancel',Object.freeze({cancel:'opaque'})])test('caller cancellation precedes mixed dispatch without callback reads: '+JSON.stringify(reason),async()=>{
  const controller=new AbortController();controller.abort(reason)
  let accesses=0
  const options={signal:controller.signal,get fetchImpl(){accesses++;return async()=>{}},get fetchText(){accesses++;return async()=>{}}}
  await assert.rejects(registered(options),error=>error===reason)
  assert.equal(accesses,0)
})

test('cancellation raised by a dispatch getter preserves the exact caller reason',async()=>{
  const controller=new AbortController(),reason=Object.freeze({getterCancel:true});let calls=0
  await assert.rejects(registered({signal:controller.signal,get fetchText(){controller.abort(reason);return async()=>{calls++}},fetchImpl:async()=>{calls++}}),error=>error===reason)
  assert.equal(calls,0)
})

test('caller cancellation outranks a throwing dispatch getter',async()=>{
  const controller=new AbortController(),reason=Object.freeze({getterCancel:'before throw'})
  await assert.rejects(registered({signal:controller.signal,get fetchText(){controller.abort(reason);throw Error('getter error must not mask caller')},fetchImpl:async()=>{throw Error('must not read')}}),error=>error===reason)
})

for(const fetchImpl of [false,0,'invalid'])test('an explicit invalid strict transport cannot silently select legacy callbacks: '+JSON.stringify(fetchImpl),async()=>{
  const calls=[]
  await assert.rejects(registered({...historicalOptions(calls),fetchImpl}),mixedError)
  assert.deepEqual(calls,[])
})

for(const getter of ['fetchText','fetchJson','fetchImpl','sourceTimeoutMs'])test('entry deadline includes current-only '+getter+' dispatch getter work',async()=>{
  let clock=0,calls=0
  const pm=mock.method(performance,'now',()=>clock),fetchImpl=async()=>{calls++;throw Error('expired dispatch must not read')}
  const options={sourceTimeoutMs:10000,requestTimeoutMs:10000,requestIntervalMs:0,fetchImpl}
  Object.defineProperty(options,getter,{get(){clock=10001;return getter==='fetchImpl'?fetchImpl:getter==='sourceTimeoutMs'?10000:undefined}})
  try{await assert.rejects(registered(options),error=>error?.name==='TimeoutError');assert.equal(calls,0)}finally{pm.mock.restore()}
})
