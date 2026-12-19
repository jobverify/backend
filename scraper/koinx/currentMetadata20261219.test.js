import test from 'node:test'
import assert from 'node:assert/strict'
import {run,HOMEPAGE_URL} from './script.js'
for(const status of[401,403,429])for(const at of['url','headers'])test('known timely'+status+' survives unreadable '+at+' metadata without entity read',async()=>{
 let readers=0,cancels=0,calls=0;const cause=Error('controlled unreadable metadata')
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async()=>{calls++;const response={status,body:{getReader(){readers++;throw Error('Denied reader forbidden')},async cancel(){cancels++}}};Object.defineProperty(response,'url',{get(){if(at==='url')throw cause;return HOMEPAGE_URL}});Object.defineProperty(response,'headers',{get(){throw cause}});return response}}),e=>{assert.equal(e.httpStatus,status);assert.equal(e.responseMetadataComplete,false);assert.equal(e.unreadableMetadata,at);assert.equal(e.responseIdentityQualified,at==='headers');assert.equal(e.nativeCollectionEvidence.acquisition.receipts[0].status,status);return true});assert.equal(readers,0);assert.equal(cancels,1);assert.equal(calls,1)
})
test('unreadable status cannot fabricate a denial code',async()=>{
 const cause=Error('unknown status'),response={url:HOMEPAGE_URL,headers:new Headers({'content-type':'text/html'}),body:{async cancel(){}}};Object.defineProperty(response,'status',{get(){throw cause}});await assert.rejects(run({requestIntervalMs:0,fetchImpl:async()=>response}),e=>{assert.ok(e===cause,'Original unknown metadata failure retained');assert.equal(e.httpStatus,undefined);return true})
})
