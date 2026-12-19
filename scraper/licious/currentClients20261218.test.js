import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
import {TENANT_URL} from './nativeInventory.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data-20261218/current-prefix.json.gz',import.meta.url))))
const sha=value=>createHash('sha256').update(value).digest('hex')
const replay=edit=>({fetchPage:async(url,init)=>{assert.ok(init.signal);if(url===TENANT_URL)throw Error('Reached current reciprocal tenant');const packet=structuredClone(fixture.prefix.find(p=>p.requestedUrl===url));assert.ok(packet,'Unexpected public route '+url);assert.equal(sha(packet.body),packet.sha256);edit?.(packet);return packet}})
test('current exact authored component, native client and required converter reach reciprocal tenant',async()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.validCurrentCheck,false)
 await assert.rejects(run(replay()),/Reached current reciprocal tenant/)
})
for(const[name,edit]of[
 ['foreign component initializer',p=>{if(p.requestedUrl.includes('/page-'))p.body=p.body.replace('"careers","licious"','"careers","foreign"')}],
 ['unreviewed native client',p=>{if(p.requestedUrl.endsWith('/careers.js'))p.body+=';unknownRecruitment=true'}],
 ['changed converter',p=>{if(p.requestedUrl.endsWith('/encoder.js'))p.body+=';unknownConverter=true'}],
])test('holds current '+name,async()=>{await assert.rejects(run(replay(edit)),error=>!/Reached current reciprocal tenant/.test(error.message))})
test('noncooperative current transport preserves exact frozen caller abort reason',async()=>{
 const controller=new AbortController(),reason=Object.freeze({cancelled:'Licious'})
 const promise=run({signal:controller.signal,fetchPage:()=>new Promise(()=>{})});setTimeout(()=>controller.abort(reason),10)
 await assert.rejects(Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('Licious transport remained pending')),150))]),error=>error===reason)
})
