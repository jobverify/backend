import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {readDetail} from './native.js'

const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-geography-20261206.json.gz',import.meta.url))))
const html=Buffer.from(capture.response.rawBodyBase64,'base64').toString('utf8'),listing=capture.listingRecord
const literal=/var\s+jobs\s*=\s*JSON\.parse\(\s*'((?:\\.|[^'\\])*)'\s*\)/
const decode=value=>value.replace(/\\(x[\da-f]{2}|u[\da-f]{4}|[\s\S])/gi,(_,value)=>value[0]==='x'?String.fromCharCode(parseInt(value.slice(1),16)):value[0]==='u'?String.fromCharCode(parseInt(value.slice(1),16)):({n:'\n',r:'\r',t:'\t',b:'\b',f:'\f',v:'\v',0:'\0'}[value]??value))
const original=JSON.parse(decode(literal.exec(html)[1]))[0]
const mutated=changes=>html.replace(literal,()=>"var jobs = JSON.parse('"+JSON.stringify([{...original,...changes}]).replaceAll('\\','\\\\').replaceAll("'","\\'")+"')")

test('current truncated native state retains explicit India country without inventing a corrected state',()=>{
 const result=readDetail(html,listing)
 assert.equal(result.country,'India')
 assert.equal(result.detail.State,'Karnata')
 assert.equal(result.detail.Country,'India')
 assert.equal(result.detail.City,'Bengaluru')
 assert.equal(result.stateQualified,false)
 assert.ok(result.description.length>100)
})

test('reviewed truncated state is restricted to the actual same-role publication',()=>{
 for(const changes of [{State:'Karnata2'},{id:'89246000009100211'},{Posting_Title:'Unrelated role'},{City:'Mumbai'}]){
  assert.throws(()=>readDetail(mutated(changes),{...listing,...changes}),/state\/country|identity|ID mismatch|geographic/)
 }
})

test('explicit foreign country and foreign workplace conflicts remain rejected',()=>{
 for(const changes of [{Country:'Canada',Country1:'Canada'},{State:'Ontario'},{State:'CA'},{City:'Toronto, Canada'}]){
  assert.throws(()=>readDetail(mutated(changes),{...listing,...changes}),/country|geographic/)
 }
})

test('ordinary complete native state remains qualified and unchanged',()=>{
 const result=readDetail(mutated({State:'Karnataka'}),listing)
 assert.equal(result.stateQualified,true)
 assert.equal(result.country,'India')
 assert.equal(result.detail.State,'Karnataka')
})
