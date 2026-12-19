import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readCashfreeLinkedRole,qualifyCashfreeRenderer} from './configuredScope20261206.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/configured-publication-20261206.json.gz',import.meta.url))))
const receipt=fixture.responses.find(row=>row.requestedUrl.includes('/4585-')),html=Buffer.from(receipt.bodyBase64,'base64').toString(),role={id:4585,title:'Frontend Engineer-1',url:receipt.url}
const changeFlight=(body,change)=>body.replace(/(<script\b[^>]*>)(self\.__next_f\.push\([\s\S]*?\);?)(<\/script>)/g,(_all,open,raw,close)=>{
 const value=JSON.parse(raw.slice('self.__next_f.push('.length).replace(/\);?$/,''))
 if(value[0]===1)value[1]=change(value[1])
 return open+'self.__next_f.push('+JSON.stringify(value).replaceAll('<','\\u003c')+')'+close
})
test('literal role publication distinguishes an unlisted active details component from its inactive closed fallback',()=>{
 const result=readCashfreeLinkedRole({status:200,html},role)
 assert.equal(result.listed,false);assert.equal(result.explicitlyClosed,false);assert.equal(result.status,'unlisted-application-disabled')
 assert.ok(result.model.includes('BE/BTech'))
 const renderer=fixture.responses.find(row=>row.url.endsWith('/7327-e7c0489aa3696b7c.js'))
 assert.equal(qualifyCashfreeRenderer(Buffer.from(renderer.bodyBase64,'base64').toString()).listedFalseDisablesApplication,true)
})
test('stream controls may not share a model identity even if an X/C pair closes',()=>{
 const changed=changeFlight(html,value=>value.includes('"listed":false')?value+'\n19:X\n19:C\n':value)
 assert.throws(()=>readCashfreeLinkedRole({status:200,html:changed},role),/control|conflict|identity|lifecycle/)
})
test('an unfinished stream lifecycle remains unqualified',()=>{
 const changed=changeFlight(html,value=>value.replace('b:C\n',''))
 assert.throws(()=>readCashfreeLinkedRole({status:200,html:changed},role),/lifecycle/)
})
test('job state found only in notFound cannot supply an active vacancy exclusion',()=>{
 const changed=changeFlight(html,value=>value.replace('"children":["$L7",','"children":["$undefined",'))
 assert.throws(()=>readCashfreeLinkedRole({status:200,html:changed},role),/active JobDetailsContainer/)
})

const missingReceipt=fixture.responses.find(row=>row.status===404),missingHTML=Buffer.from(missingReceipt.bodyBase64,'base64').toString(),missingRole={id:18060,title:'Product Manager-2',url:missingReceipt.url}
test('a current HTTP404 is qualified by its own Cashfree route and active native error, not inactive fallback markup',()=>{
 const result=readCashfreeLinkedRole({status:404,html:missingHTML},missingRole)
 assert.equal(result.status,'not-found');assert.ok(result.model.includes('NEXT_HTTP_ERROR_FALLBACK;404'))
})
for(const[label,change]of[
 ['foreign employer',body=>body.replaceAll('Cashfree Payments India Private Limited','Another Employer')],
 ['foreign route',body=>body.replaceAll('18060-product-manager-2','9999-product-manager-2')],
 ['different native error',body=>body.replaceAll('NEXT_HTTP_ERROR_FALLBACK;404','NEXT_HTTP_ERROR_FALLBACK;500')],
 ['inactive error reference',body=>changeFlight(body,value=>value.replace('"children":["$L7",','"children":["$undefined",'))],
])test('missing-role exclusion rejects '+label,()=>{
 assert.throws(()=>readCashfreeLinkedRole({status:404,html:change(missingHTML)},missingRole),/missing-role|route|active own-role/)
})
