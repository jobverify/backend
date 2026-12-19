import test from'node:test'
import assert from'node:assert/strict'
import fs from'node:fs'
import{gunzipSync}from'node:zlib'
import{createHash}from'node:crypto'
import{qualifyCurrentNativeDelegation,matchingNativeViewContracts}from'./currentNativeView.js'
import{selectReviewedWidgetScope}from'./reviewedWidgetRelease.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261219/current-corporate.json.gz',import.meta.url)))),scope=JSON.parse(fs.readFileSync(new URL('./native.scope.json',import.meta.url))),sha=s=>createHash('sha256').update(s).digest('hex')
const active=()=>selectReviewedWidgetScope(scope,'e5a17b66c93df0d6e07a94e8acad6072cb6f56fb5ae56ed4aeb9cd4c7f875bc9')
function qualify(packet,edit=html=>html,nativeScope=active()){
 const html=edit(Buffer.from(packet.bodyBase64,'base64').toString())
 return qualifyCurrentNativeDelegation(html,[{url:packet.url,sha256:sha(html),responseHeadersObserved:true,headers:packet.headers}],nativeScope)
}
test('Comviva exact current Flight build retains the unchanged employer/widget delegation and nonce proof',()=>{
 assert.equal(fixture.packets.length,2)
 for(const packet of fixture.packets){const result=qualify(packet);assert.equal(result.complete,true);assert.equal(result.corporateUIQualified,false);assert.equal(result.contractIdentity.nativeAssetSetSHA256,'497d98d6a1f57d0c7daabf1f8f39ae9578207a3cfed3f8a1f7b7571d9ac567e0')}
})
for(const [name,edit]of[
 ['unknown Flight build',html=>html.replaceAll('_xIpJ-1uT73lFkJpRm7jI','unknown-review-build-id')],
 ['extra executable',html=>html.replace('</body>','<script>unreviewed()</script></body>')],
 ['foreign employer',html=>html.replaceAll('Z3RkUkt2OXZJVld2MjFpOVRSTXoxZz09','foreign-employer')],
 ['hidden declaration',html=>html.replace('data-ceipal-career-portal-id=','hidden data-ceipal-career-portal-id=')],
])test('Comviva current exact declaration rejects '+name,()=>{
 const packet=fixture.packets[0],original=Buffer.from(packet.bodyBase64,'base64').toString();assert.notEqual(edit(original),original)
 assert.equal(qualify(packet,edit).complete,false)
})
test('Comviva current corporate proof cannot authorize a different widget/client cohort or CSP',()=>{
 assert.equal(qualify(fixture.packets[0],undefined,scope).complete,false)
 const packet=structuredClone(fixture.packets[0]);packet.headers['content-security-policy']=packet.headers['content-security-policy']+'; script-src https://foreign.example'
 assert.equal(qualify(packet).complete,false)
})
test('Comviva closing identity distinguishes both exact reviewed declarations in the same native asset cohort',()=>{
 const historical=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261207/current-widget.json.gz',import.meta.url)))).responses.find(p=>p.requestedUrl==='https://www.comviva.com/careers/explore-opportunity/')
 const before=qualify({...historical,url:historical.requestedUrl}),after=qualify(fixture.packets[0])
 assert.equal(before.complete,true);assert.equal(after.complete,true)
 assert.notEqual(before.contractIdentity.normalizedHTMLSHA256,after.contractIdentity.normalizedHTMLSHA256)
 assert.equal(matchingNativeViewContracts(before,after),false)
})
