import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createAcciojobScraper} from './script.js'

const original=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-acquisition-20261219.json.gz',import.meta.url))))
const css=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-authority-css-20261219.json.gz',import.meta.url))))
const home='https://acciojob.com/',handoff='https://acciojob.keka.com/careers'
// Deliberately combined retained observations for behavioral controls only.
// The separate fresh registered capture proves the current ordered acquisition.
function transport(change){
 const calls=[],counts=new Map(),packets=[...original.packets,...css.packets]
 return {calls,fetchImpl:async(url,init)=>{
  calls.push(url);counts.set(url,(counts.get(url)??0)+1)
  const p=packets.find(packet=>packet.url===url);assert.ok(p,'Only genuine declared fixture URLs')
  assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual')
  const body=Buffer.from(p.bodyBase64,'base64').toString('utf8')
  return Object.defineProperty(new Response(change?.(url,body,counts.get(url))??body,{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }}
}
function held(result){
 assert.equal(result.nativeEmployeeBoard.listingComplete,false)
 assert.equal(result.nativeEmployeeBoard.status,'coverage-gap')
 assert.equal(result.nativeEmployeeBoard.reportedTotal,null)
 assert.equal(result.nativeRoles.length,0);assert.equal(result.closingNativeRoles.length,0)
 assert.equal(result.sourceScopeComplete,false);assert.equal(result.lifecycleCleanupAllowed,false)
 assert.ok(result.scopeGaps.includes('declared-employee-board-authority-unqualified'))
}
test('Accio current genuine CSS does not turn unqualified static visibility into an employee-board zero proof',async()=>{
 const t=transport(),r=await createAcciojobScraper().collect(t);held(r)
 assert.equal(r.employeeAuthority.currentContextQualified,true)
 assert.equal(r.employeeAuthority.visibilityQualified,false)
 assert.equal(r.employeeAuthority.stylesheets.opening.length,8)
 assert.equal(r.employeeAuthority.stylesheets.closing.length,8)
 assert.equal(t.calls.length,60)
})
for(const [name,change]of [
 ['original hidden-Careers CSS',body=>body.replace('</head>',`<style>a[href="${handoff}"]{display:none!important}</style></head>`)],
 ['hidden inline programme',body=>body.replace('</body>','<div hidden><script>window.location="/other-careers"</script></div></body>')],
 ['hidden external programme',body=>body.replace('</body>','<script hidden src="/other-careers.js"></script></body>')],
 ['changed footer ancestor',body=>body.replace('class="rf-footer"','class="rf-footer hidden-footer"')],
 ['hidden iframe programme',body=>body.replace('</body>','<iframe hidden srcdoc="&lt;script>parent.location=\'/other-careers\'&lt;/script>"></iframe></body>')],
 ['execution policy',body=>body.replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="script-src \'none\'">')],
 ['body event handler',body=>body.replace('<body>','<body onload="window.location=\'/other-careers\'">')],
 ['changed stylesheet activation',body=>body.replace('media="print"','media="not all"')],
 ['declarative shadow programme',body=>body.replace('</body>','<div><template shadowrootmode="open"><img src="/missing" onerror="window.location=\'/other-careers\'"></template></div></body>')],
])test('Accio holds changed authority context: '+name,async()=>{
 const t=transport((url,body)=>url===home?change(body):body),r=await createAcciojobScraper().collect(t);held(r)
 assert.equal(r.employeeAuthority.currentContextQualified,false)
 assert.match(r.employeeAuthority.reasons.join(';'),/context/)
})
test('Accio changed external CSS is retained and holds the native authority',async()=>{
 const target=css.packets[0].url,t=transport((url,body)=>url===target?body+`\na[href="${handoff}"]{display:none!important}`:body)
 const r=await createAcciojobScraper().collect(t);held(r)
 assert.equal(r.employeeAuthority.currentContextQualified,false)
 assert.match(r.employeeAuthority.reasons.join(';'),/stylesheet/)
 assert.ok(r.responses.some(p=>p.url===target&&p.body.includes('display:none!important')))
})
test('Accio closing-only stylesheet drift retains both observations without claiming a stable board',async()=>{
 const target=css.packets[0].url,t=transport((url,body,count)=>url===target&&count===2?body+'\n/* changed closing deployment */':body)
 const r=await createAcciojobScraper().collect(t);held(r)
 assert.match(r.employeeAuthority.reasons.join(';'),/closing/)
 assert.notEqual(r.employeeAuthority.stylesheets.opening[0].sha256,r.employeeAuthority.stylesheets.closing[0].sha256)
})
test('Accio ordinary current marketing copy is outside the finite authority context',async()=>{
 const t=transport((url,body)=>url===home?body.replace('<title>','<title>Updated '):body),r=await createAcciojobScraper().collect(t);held(r)
 assert.equal(r.employeeAuthority.currentContextQualified,true)
})
test('Accio inline-hidden original Careers ancestor still stops before any native read',async()=>{
 const t=transport((url,body)=>url===home?body.replace('class="rf-footer"','class="rf-footer" style="display:none"'):body)
 await assert.rejects(createAcciojobScraper().collect(t),/handoff binding changed/)
 assert.deepEqual(t.calls,[home])
})
test('Accio actual inert template and JSON data do not become executable authority declarations',async()=>{
 const t=transport((url,body)=>url===home?body.replace('</body>','<template><style>a{display:none}</style><script>window.location="/other-careers"</script></template><script type="application/json">{"note":"unchanged authority"}</script></body>'):body)
 const r=await createAcciojobScraper().collect(t);held(r)
 assert.equal(r.employeeAuthority.currentContextQualified,true)
})
