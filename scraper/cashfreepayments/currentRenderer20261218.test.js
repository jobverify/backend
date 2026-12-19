import assert from'node:assert/strict'
import test from'node:test'
import{readFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
import{readCashfreeLinkedRole,qualifyCashfreeRenderer}from'./configuredScope20261206.js'
const load=name=>JSON.parse(gunzipSync(readFileSync(new URL('./test-data/'+name+'-20261218.json.gz',import.meta.url))))
const packet=load('linked'),renderer=load('renderer'),role={id:4585,title:'Frontend Engineer-1',url:packet.url}
test('current exact Cashfree role renderer retains listed-false exclusion without claiming the role closed',()=>{
 const linked=readCashfreeLinkedRole({status:packet.status,html:packet.body},role)
 assert.equal(linked.status,'unlisted-application-disabled');assert.equal(linked.listed,false)
 assert.equal(linked.explicitlyClosed,false);assert.equal(linked.applicationAvailable,false)
 assert.equal(linked.renderer,renderer.url)
 assert.equal(qualifyCashfreeRenderer(renderer.body,linked.renderer).listedFalseDisablesApplication,true)
})
test('current Cashfree renderer bytes and own-origin identity remain mandatory',()=>{
 assert.throws(()=>qualifyCashfreeRenderer(renderer.body+';window.changed=true',renderer.url),/renderer bytes changed/)
 assert.throws(()=>qualifyCashfreeRenderer(renderer.body,renderer.url.replace('careers-cdn.kula.ai','foreign.invalid')),/renderer/)
})
