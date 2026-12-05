import test from 'node:test'
import assert from 'node:assert/strict'
import {nativeTransport as aible} from '../../scraper/aible/transport20261108.js'
import {nativeTransport as astra} from '../../scraper/astrasecurity/transport20261108.js'
import {nativeTransport as asus} from '../../scraper/asus.workday/transport20261108.js'
import {nativeTransport as attackiq} from '../../scraper/attackiq/transport20261108.js'
import {nativeTransport as axa} from '../../scraper/axa.workday/transport20261108.js'
import {nativeTransport as base64} from '../../scraper/base64ai/transport20261108.js'
import {nativeTransport as doximity} from '../../scraper/doximity/transport20261108.js'
import {nativeTransport as hiddenbrains} from '../../scraper/hiddenbrainsinfotech/transport20261108.js'
import {nativeTransport as sigma} from '../../scraper/sigmasolve/transport20261108.js'
import {nativeTransport as xponent} from '../../scraper/xponentai/transport20261108.js'
import {nativeTransport as zieta} from '../../scraper/zietatechnologies/transport20261108.js'
import {classifyScraperError} from '../utils/failureClassification.js'

const url='https://careers.example.org/declared-native'
const sources=[['Aible',aible],['Astra Security',astra],['ASUS',asus],['AttackIQ',attackiq],['AXA',axa],['Base64AI',base64],['Doximity',doximity],['Hidden Brains',hiddenbrains],['SigmaSolve',sigma],['Xponent',xponent],['Zieta',zieta]]
function response(body,{status=200,headers={},identity=url}={}){return Object.defineProperty(new Response(body,{status,headers:{'content-type':'text/html',...headers}}),'url',{value:identity})}
for(const[name,create]of sources){
 for(const[status,header]of[[200,'cf-mitigated'],[200,'x-amzn-waf-action'],[503,'cf-mitigated'],[202,'x-amzn-waf-action']])test(name+' retains complete original challenge entity and typed denial atHTTP'+status+' '+header,async()=>{
  let receipt,requests=0;const body='<p>Original access check</p>'
  const read=create({timeoutMs:1000,onReceipt:packet=>{receipt=packet},fetchImpl:async(requested,init)=>{requests++;assert.equal(requested,url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return response(body,{status,headers:{[header]:' ChAlLeNgE '}})}})
  await assert.rejects(read(url),error=>error.status===status&&error.abortRetries===true&&classifyScraperError(error).failureKind==='blocked_or_access_denied')
  assert.equal(requests,1);assert.equal(receipt.bodyComplete,true);assert.equal(receipt.body,body);assert.equal(Buffer.from(receipt.rawBodyBase64,'base64').toString(),body)
 })
 test(name+' corrupt challenge UTF8 cannot replace the already observed HTTP denial',async()=>{
  let receipt;const bytes=Buffer.from([0xff,0xfe])
  await assert.rejects(create({timeoutMs:1000,onReceipt:packet=>{receipt=packet},fetchImpl:async()=>response(bytes,{headers:{'cf-mitigated':'challenge'}})})(url),error=>error.status===200&&classifyScraperError(error).failureKind==='blocked_or_access_denied')
  assert.equal(receipt.bodyComplete,true);assert.equal(receipt.rawBodyBase64,bytes.toString('base64'))
 })
 test(name+' original entity acquisition failure cannot replace a known HTTP200 AWS denial',async()=>{
  let receipt
  const entity={status:200,url,redirected:false,headers:new Headers({'content-type':'text/html','x-amzn-waf-action':'challenge'}),body:{getReader(){return{async read(){throw Error('controlled original entity acquisition failure')},cancel(){},releaseLock(){}}}}}
  await assert.rejects(create({timeoutMs:1000,onReceipt:packet=>{receipt=packet},fetchImpl:async()=>entity})(url),error=>error.status===200&&classifyScraperError(error).failureKind==='blocked_or_access_denied')
  assert.equal(receipt.bodyComplete,false);assert.equal(receipt.bodyUnavailableReason,'Original entity acquisition did not complete')
 })
 test(name+' ordinary HTTP200 and benign CDN metadata retain the original entity',async()=>{
  let receipt
  const result=await create({timeoutMs:1000,onReceipt:packet=>{receipt=packet},fetchImpl:async()=>response('<p>Native publication</p>',{headers:{'cf-ray':'benign-original','cf-mitigated':'not-challenge'}})})(url)
  assert.equal(result,receipt);assert.equal(result.body,'<p>Native publication</p>');assert.equal(result.bodyComplete,true)
 })
 test(name+' ordinary upstream503 preserves its prior status,retry hint and upstream classification',async()=>{
  await assert.rejects(create({timeoutMs:1000,onReceipt(){},fetchImpl:async()=>response('<p>Unavailable</p>',{status:503,headers:{'retry-after':'7'}})})(url),error=>error.status===503&&error.retryDelayMs===7000&&error.failureKind==='upstream_unavailable'&&error.abortRetries===true)
 })
 test(name+' original response identity still outranks explicit challenge metadata',async()=>{
  await assert.rejects(create({timeoutMs:1000,onReceipt(){},fetchImpl:async()=>response('<p>Other publisher</p>',{identity:'https://foreign.example/',headers:{'cf-mitigated':'challenge'}})})(url),error=>/identity mismatch/.test(error.message)&&classifyScraperError(error).failureKind!=='blocked_or_access_denied')
 })
 test(name+' caller cancellation during a challenged body preserves the exact opaque reason',async()=>{
  const caller=new AbortController(),reason=Object.freeze({get message(){throw Error('caller reason inspected')}})
  const entity={status:200,url,redirected:false,headers:new Headers({'content-type':'text/html','cf-mitigated':'challenge'}),body:{getReader(){return{async read(){caller.abort(reason);return{done:true}},cancel(){},releaseLock(){}}}}}
  let rejected=false;try{await create({timeoutMs:1000,callerSignal:caller.signal,onReceipt(){},fetchImpl:async()=>entity})(url,{signal:caller.signal})}catch(error){rejected=true;assert.equal(error,reason)}assert.equal(rejected,true)
 })
}
for(const[name,create]of[['AXA',axa],['Base64AI',base64]]){
 test(name+' preserves an ordinary explicitly allowed manual302 redirect',async()=>{
  const result=await create({timeoutMs:1000,onReceipt(){},fetchImpl:async()=>response('<p>Redirect</p>',{status:302,headers:{location:url+'/target'}})})(url,{expectedMime:'redirect'})
  assert.equal(result.status,302);assert.equal(result.bodyComplete,true);assert.equal(result.headers.location,url+'/target')
 })
 test(name+' never treats a challenged allowed302 as the declared redirect',async()=>{
  await assert.rejects(create({timeoutMs:1000,onReceipt(){},fetchImpl:async()=>response('<p>Access check</p>',{status:302,headers:{location:url+'/target','cf-mitigated':'challenge'}})})(url,{expectedMime:'redirect'}),error=>error.status===302&&classifyScraperError(error).failureKind==='blocked_or_access_denied')
 })
}
