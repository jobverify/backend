import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {run} from './script.js'
import {LISTING_API_URL,TENANT_URL} from './nativeInventory.js'

const load=name=>JSON.parse(gunzipSync(readFileSync(new URL(name,import.meta.url))))
const fixture=load('./test-data-20261208/current-clients.json.gz')
const corporate=load('./test-data-20261208/current-handoff.json.gz')
const native=load('./test-data-20261125/current-native.json.gz')
const sha=value=>createHash('sha256').update(value).digest('hex')
const prefix=new Map([...corporate.prefix,...fixture.prefix].map(row=>[row.requestedUrl,row]))
const integration=fixture.prefix[0].requestedUrl,client=fixture.prefix[2].requestedUrl
const replay=(edit=()=>{})=>{
 const reads=[],counts=new Map()
 return{reads,fetchPage:async(url,init)=>{
  init.signal?.throwIfAborted()
  const method=init.method??'GET',body=init.body??null
  reads.push({url,method,body})
  const actual=prefix.get(url);let response
  if(actual){
   assert.equal(method,'GET');assert.equal(body,null);assert.equal(sha(actual.body),actual.sha256)
   response={url:actual.url,status:actual.status,body:actual.body}
  }else{
   const key=JSON.stringify([url,method,body]),index=counts.get(key)??0
   counts.set(key,index+1)
   const row=native.responses.filter(packet=>packet.requestedURL===url&&packet.method===method&&packet.requestBody===body)[index]
   assert.ok(row,'Only retained historical native queries '+key+' #'+index)
   const bytes=Buffer.from(row.bodyBase64,'base64');assert.equal(sha(bytes),row.sha256)
   response={url:row.responseURL,status:row.status,contentType:row.headers['content-type'],body:bytes.toString()}
  }
  return edit({url,init,response,reads})??response
 }}
}
const normalized=node=>JSON.parse(JSON.stringify(node,(key,value)=>['start','end','raw'].includes(key)?undefined:value))
const functions=code=>{
 const map=new Map()
 const walk=node=>{
  if(!node||typeof node!=='object')return
  if(node.type==='AssignmentExpression'&&['FunctionExpression','ArrowFunctionExpression'].includes(node.right.type)){
   const name=code.slice(node.left.start,node.left.end);assert.equal(map.has(name),false)
   map.set(name,normalized(node.right))
  }
  for(const value of Object.values(node))for(const child of Array.isArray(value)?value:[value])if(child&&typeof child.type==='string')walk(child)
 }
 walk(parse(code,{ecmaVersion:'latest'}));return map
}

test('Dec08 client originals retain complete captured identity without claiming current role data',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.validCurrentCheck,false);assert.equal(fixture.publisherProgramsExecuted,false)
 assert.match(fixture.rolePayloadPolicy,/explicitly historical Nov25/)
 assert.equal(prefix.size,6)
 for(const row of fixture.prefix){assert.equal(sha(row.body),row.sha256);assert.equal(row.status,200);assert.equal(Buffer.byteLength(row.body),row.originalBytes)}
 assert.equal(fixture.prefix[0].sha256,'7bacc6be6c1f5c54094b8d46c8f59c5f28155c83c61276a0467cafa974954b6e')
 assert.equal(fixture.prefix[2].sha256,'836d47a31262474603344275d85bf0f11a1830e3ffb63b07c1e701e8c41ce64b')
})

test('complete integration delta is exactly one URL parameter removal branch before the unchanged switch',()=>{
 const current=parse(fixture.prefix[0].body,{ecmaVersion:'latest'})
 const previous=parse(fixture.previousPrograms[0].body,{ecmaVersion:'latest'})
 const statements=current.body[0].body.body[0].consequent.body[0].consequent.body
 assert.equal(statements.length,3);assert.equal(statements[1].type,'IfStatement');assert.equal(statements[2].type,'SwitchStatement')
 const branch=fixture.prefix[0].body.slice(statements[1].start,statements[1].end)
 assert.ok(branch.includes('event.data === "url->remove-param:google_token"'))
 assert.ok(branch.includes('u.searchParams.delete("google_token")'))
 assert.equal(statements[1].consequent.body.at(-1).type,'ReturnStatement')
 statements.splice(1,1);assert.deepEqual(normalized(current),normalized(previous))
})

test('all fourteen complete inventory authority functions remain equal in the new native client',()=>{
 const current=functions(fixture.prefix[2].body),previous=functions(fixture.previousPrograms[1].body)
 assert.equal(fixture.protectedFunctionNames.length,14)
 for(const name of fixture.protectedFunctionNames){assert.ok(current.has(name)&&previous.has(name));assert.deepEqual(current.get(name),previous.get(name),name)}
})

test('genuine current clients reach the established reciprocal native tenant request',async()=>{
 const source=replay(({url})=>{if(url===TENANT_URL)throw Error('Reached established reciprocal native tenant')})
 await assert.rejects(run(source),/Reached established reciprocal native tenant/)
 assert.equal(source.reads.length,7);assert.equal(source.reads.some(row=>row.url===LISTING_API_URL),false)
})

test('current client support retains every historical raw role and all country/company/cleanup holds',async()=>{
 const source=replay(),jobs=await run(source),audit=jobs.nativeCollectionEvidence
 assert.equal(source.reads.length,47);assert.equal(jobs.length,0)
 assert.equal(audit.observations.length,35);assert.equal(audit.closingRecords.length,35)
 assert.deepEqual(audit.observations.map(row=>row.listingRecord),audit.closingRecords)
 assert.ok(audit.observations.every(row=>row.listingRecord&&row.detailRecord))
 assert.equal(audit.reasons.filter(reason=>reason.startsWith('native-role-country-unpublished:')).length,33)
 assert.ok(audit.reasons.includes('role-employer-scope-unresolved:1557'))
 assert.ok(audit.reasons.includes('full-native-description-unavailable:1617'))
 assert.ok(audit.reasons.includes('app-router-company-scope-unqualified'))
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(readInventoryEvidence(jobs).status,'discovery-only')
 assert.equal(source.reads.some(row=>/\/auth\/|\/create\/application|\/login\//.test(row.url)),false)
})

for(const[name,url,change,reads,pattern]of[
 ['integration unknown branch',integration,body=>body+';globalThis.otherTenant=true',4,/integration client contract changed/],
 ['integration initializer',integration,body=>body.replace('clientShortName + ".mynexthire.com','"foreign" + ".mynexthire.com'),4,/integration client contract changed/],
 ['native unfiltered listing',client,body=>body.replace('/careers/reqlist/get','/careers/reqlist/filtered'),6,/native inventory client contract changed/],
 ['native publication rule',client,body=>body.replace('reqIdMap[req.reqId]["publishedOn"]','0'),6,/native inventory client contract changed/],
 ['native extra program',client,body=>body+';globalThis.otherInventory=true',6,/native inventory client contract changed/],
])test('unreviewed '+name+' rejects before tenant or native data acquisition',async()=>{
 const source=replay(({url:actual,response})=>{
  if(actual!==url)return
  const body=change(response.body);assert.notEqual(body,response.body);return{...response,body}
 })
 await assert.rejects(run(source),pattern)
 assert.equal(source.reads.length,reads)
 assert.equal(source.reads.some(row=>row.url===TENANT_URL||row.url===LISTING_API_URL),false)
})
