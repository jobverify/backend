import test from 'node:test'
import assert from 'node:assert/strict'
import {nativeTransport as tscti} from '../../scraper/22ndcenturytechnologies/transport20261107.js'
import {nativeTransport as bhel} from '../../scraper/bharatheavyelectricals/transport20261107.js'
import {nativeTransport as chingari} from '../../scraper/chingari/transport20261107.js'
import {nativeTransport as cribl} from '../../scraper/cribl/transport20261107.js'
import {nativeTransport as doppio} from '../../scraper/doppio/transport20261107.js'
import {nativeTransport as waymo} from '../../scraper/waymo/transport20261107.js'
import {classifyScraperError} from '../utils/failureClassification.js'
import {create22ndCenturyTechnologiesScraper} from '../../scraper/22ndcenturytechnologies/script.js'
import {createBharatHeavyElectricalsScraper} from '../../scraper/bharatheavyelectricals/script.js'
import {createChingariScraper} from '../../scraper/chingari/script.js'
import {createCriblScraper} from '../../scraper/cribl/native20261107.js'
import {createDoppioScraper} from '../../scraper/doppio/script.js'
import {createWaymoScraper} from '../../scraper/waymo/script.js'
const url='https://careers.example.org/declared-native'
const sources=[['22nd Century',tscti,true],['BHEL',bhel,true],['Chingari',chingari,true],['Cribl',cribl,true],['Doppio',doppio,true],['Waymo',waymo,false]]
const response=(body,{status=200,headers={},identity=url}={})=>Object.defineProperty(new Response(body,{status,headers:{'content-type':'text/html',...headers}}),'url',{value:identity})
function load(t,create,fetchImpl,onReceipt=()=>{},callerSignal){t.mock.method(globalThis,'fetch',fetchImpl);return create({timeoutMs:1000,fetchImpl,onReceipt,callerSignal})}
for(const[name,create,retainsBody]of sources){
 for(const[status,header]of[[200,'cf-mitigated'],[200,'x-amzn-waf-action'],[202,'x-amzn-waf-action'],[503,'cf-mitigated']])test(name+' keeps typed challenge policy atHTTP'+status+' '+header,async t=>{
  let receipt,requests=0;const body='<p>Original access check</p>'
  const read=load(t,create,async(requested,init)=>{requests++;assert.equal(requested,url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return response(body,{status,headers:{[header]:' ChAlLeNgE '}})},packet=>{receipt=packet})
  await assert.rejects(read(url,{}),error=>error.status===status&&error.abortRetries===true&&classifyScraperError(error).failureKind==='blocked_or_access_denied')
  assert.equal(requests,1);assert.equal(receipt.bodyComplete,retainsBody)
  if(retainsBody){assert.equal(receipt.body,body);assert.equal(Buffer.from(receipt.rawBodyBase64,'base64').toString(),body)}else{assert.equal(receipt.rawBodyBase64,null);assert.equal(receipt.body,null)}
 })
 test(name+' corrupt challenge entity cannot replace a confirmed HTTP200 denial',async t=>{
  let receipt;const bytes=Buffer.from([0xff,0xfe])
  await assert.rejects(load(t,create,async()=>response(bytes,{headers:{'cf-mitigated':'challenge'}}),packet=>{receipt=packet})(url,{}),error=>error.status===200&&classifyScraperError(error).failureKind==='blocked_or_access_denied')
  assert.equal(receipt.bodyComplete,retainsBody);assert.equal(receipt.rawBodyBase64,retainsBody?bytes.toString('base64'):null)
 })
 test(name+' failing entity cannot replace a confirmed HTTP200 AWS denial',async t=>{
  let receipt,opens=0
  const original={status:200,url,redirected:false,headers:new Headers({'content-type':'text/html','x-amzn-waf-action':'challenge'}),body:{getReader(){opens++;return{async read(){throw Error('controlled entity failure')},cancel(){},releaseLock(){}}},cancel(){}}}
  await assert.rejects(load(t,create,async()=>original,packet=>{receipt=packet})(url,{}),error=>error.status===200&&classifyScraperError(error).failureKind==='blocked_or_access_denied')
  assert.equal(receipt.bodyComplete,false);assert.equal(opens,retainsBody?1:0)
 })
 test(name+' genuine HTTP200 and benign CDN headers preserve the complete native entity',async t=>{
  const result=await load(t,create,async()=>response('<p>Native publication</p>',{headers:{'cf-mitigated':'challenge-extra','x-amzn-waf-action':'not-challenge'}}))(url,{})
  assert.equal(result.bodyComplete,true);assert.equal(result.body,'<p>Native publication</p>')
 })
 test(name+' ordinary503 keeps observed retry timing and existing upstream policy',async t=>{
  await assert.rejects(load(t,create,async()=>response('Unavailable',{status:503,headers:{'retry-after':'13'}}))(url,{}),error=>error.status===503&&error.retryDelayMs===13000&&error.abortRetries===true&&['network_or_timeout','upstream_unavailable'].includes(classifyScraperError(error).failureKind))
 })
 test(name+' response identity still outranks explicit challenge metadata',async t=>{
  await assert.rejects(load(t,create,async()=>response('Other publisher',{identity:'https://foreign.example/',headers:{'cf-mitigated':'challenge'}}))(url,{}),error=>/identity|final URL/.test(error.message)&&classifyScraperError(error).failureKind!=='blocked_or_access_denied')
 })
 test(name+' exact caller reason survives cancellation of a challenged entity',async t=>{
  const caller=new AbortController(),reason=Object.freeze({get message(){throw Error('opaque caller reason inspected')}})
  const original={
   status:200,url,redirected:false,headers:new Headers({'content-type':'text/html','cf-mitigated':'challenge'}),
   body:{
    getReader(){return{async read(){caller.abort(reason);return{done:true}},cancel(){},releaseLock(){}}},
    cancel(){caller.abort(reason)},
   },
  }
  let rejected=false
  try{await load(t,create,async()=>original,undefined,caller.signal)(url,{signal:caller.signal})}catch(error){rejected=true;assert.equal(error,reason)}
  assert.equal(rejected,true)
 })
}
const factories=[['22nd Century',create22ndCenturyTechnologiesScraper],['BHEL',createBharatHeavyElectricalsScraper],['Chingari',createChingariScraper],['Cribl retained native factory',createCriblScraper],['Doppio',createDoppioScraper],['Waymo',createWaymoScraper]]
for(const[name,create]of factories)for(const[status,header]of[[200,'cf-mitigated'],[200,'x-amzn-waf-action'],[202,'x-amzn-waf-action'],[503,'cf-mitigated']])test(name+' native factory keeps the first HTTP'+status+' '+header+' failure',async t=>{
 let calls=0
 const fetchImpl=async requested=>{calls++;return response('<p>Access check</p>',{identity:requested,status,headers:{[header]:'challenge'}})}
 t.mock.method(globalThis,'fetch',fetchImpl)
 await assert.rejects(create().run({fetchImpl}),error=>error.status===status&&classifyScraperError(error).failureKind==='blocked_or_access_denied')
 assert.equal(calls,1)
})
test('Waymo native factory retains its ordinary pending202 upstream policy',async t=>{
 let calls=0
 t.mock.method(globalThis,'fetch',async requested=>{calls++;return response('Pending',{identity:requested,status:202})})
 await assert.rejects(createWaymoScraper().run(),error=>error.status===202&&error.failureKind==='upstream_unavailable'&&error.softFailure===true&&error.abortRetries===true)
 assert.equal(calls,1)
})
