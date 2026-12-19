import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runCurrentCashfree,CASHFREE_CAREERS,CASHFREE_BOARD} from './currentKula.js'
const packet=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/corporate-20261218.json.gz',import.meta.url))))
const animation=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/animation-20261218.json.gz',import.meta.url))))
const probe=async(edit=body=>body,editAnimation=body=>body)=>{
 const calls=[],boundary=Object.freeze({unacquiredNativeBoard:true});let error
 try{await runCurrentCashfree({fetchPage:async url=>{
  calls.push(url);if(url===CASHFREE_BOARD)throw boundary
  if(url===animation.url)return {url:animation.finalURL,status:animation.status,html:editAnimation(animation.body)}
  assert.equal(url,CASHFREE_CAREERS)
  return {url:packet.finalURL,status:packet.status,html:edit(packet.body)}
 }})}catch(caught){error=caught}
 return {calls,error,boundary}
}
test('current Cashfree canonical trailing slash preserves its exact reviewed Kula delegation',async()=>{
 const result=await probe();assert.equal(result.error,result.boundary)
 assert.deepEqual(result.calls,[CASHFREE_CAREERS,animation.url,CASHFREE_BOARD])
})
for(const canonical of ['https://foreign.invalid/careers/','https://www.cashfree.com/careers/?scope=other','https://www.cashfree.com/careers/#alternate'])test('current Cashfree canonical must preserve the exact own public route: '+canonical,async()=>{
 const result=await probe(body=>body.replace('rel="canonical" href="https://www.cashfree.com/careers/"','rel="canonical" href="'+canonical+'"'))
 assert.match(result.error?.message??'',/canonical identity changed/)
 assert.deepEqual(result.calls,[CASHFREE_CAREERS])
})

test('changed Cashfree corporate animation cannot borrow a reviewed script URL',async()=>{
 const result=await probe(body=>body,body=>body+';window.changed=true');assert.match(result.error?.message??'',/corporate animation bytes changed/);assert.equal(result.calls.includes(CASHFREE_BOARD),false)
})
