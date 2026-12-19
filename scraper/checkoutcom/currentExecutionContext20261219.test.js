import fs from 'node:fs'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {currentPublisher,currentCareerHandoff} from './currentPublisher20261121.js'
import {qualifyCurrentConsumer} from './currentConsumer20261121.js'
import {HOME,LISTING,PROXY} from './currentConfiguredProjection20261121.js'
import {createCheckoutComScraper} from './script.js'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-acquisition-20261219.json.gz',import.meta.url))))
const original=url=>{const packet=capture.packets.find(p=>p.url===url),bytes=Buffer.from(packet.bodyBase64,'base64');assert.equal(bytes.length,packet.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.sha256);return bytes.toString('utf8')}
const listing=original(LISTING),home=original(HOME),at=capture.at
const replace=(html,before,after)=>{assert.equal(html.split(before).length,2);assert.notEqual(before,after);return html.replace(before,()=>after)}
const tail=(html,content)=>replace(html,'</body>',content+'</body>')
const qualify=html=>qualifyCurrentConsumer(currentPublisher(html,LISTING,at),at,LISTING,PROXY)
const held=operation=>assert.throws(operation,error=>error.nativeContradiction===true&&error.failureKind==='parser_or_contract_error')
const rewrite='document.querySelector("[jobs-list]").textContent="changed jobs";'
test('Genuine complete own pages retain their reviewed listing and empty video frame context',()=>{assert.equal(qualify(listing).connected,true);assert.equal(currentCareerHandoff(home,at).listingURL,LISTING)})
for(const [name,content]of[
 ['hidden classic','<script hidden>'+rewrite+'</script>'],
 ['hidden ancestor','<div hidden><script>'+rewrite+'</script></div>'],
 ['inert classic','<script inert>'+rewrite+'</script>'],
 ['aria hidden classic','<script aria-hidden="true">'+rewrite+'</script>'],
 ['display hidden classic','<script style="display:none">'+rewrite+'</script>'],
 ['hidden module','<script type="module" hidden>'+rewrite+'</script>'],
 ['hidden external','<script hidden src="https://foreign.invalid/changed-jobs.js"></script>'],
 ['hidden SVG classic','<svg hidden><script>'+rewrite+'</script></svg>'],
 ['SVG HTML integration','<svg><foreignObject><img hidden src="/probe" onerror="document.title=\'changed\'"></foreignObject></svg>'],
 ['MathML HTML integration','<math><annotation-xml encoding="text/html"><img hidden src="/probe" onerror="document.title=\'changed\'"></annotation-xml></math>'],
 ['foreign template is not established inert HTML','<svg><template><script>'+rewrite+'</script></template></svg>'],
 ['hidden image handler','<img hidden src="/probe" onerror="document.title=\'changed\'">'],
 ['hidden srcdoc frame','<iframe hidden srcdoc="&lt;script>parent.document.title=\'changed\'&lt;/script>"></iframe>'],
 ['unknown remote frame','<iframe hidden src="https://foreign.invalid/jobs"></iframe>'],
 ['object document','<object hidden data="https://foreign.invalid/jobs"></object>'],
 ['embed document','<embed hidden src="https://foreign.invalid/jobs">'],
 ['declarative shadow root','<div><template shadowrootmode="open"><img src="/probe" onerror="document.title=\'changed\'"></template></div>'],
 ['javascript navigation','<a hidden href="java&#x09;script:document.title=\'changed\'">Jobs</a>'],
])test('Whole current listing holds '+name,()=>held(()=>qualify(tail(listing,content))))
test('HEAD script-src policy cannot silently disable the declared producer',()=>held(()=>qualify(replace(listing,'<head>','<head><meta http-equiv="Content-Security-Policy" content="script-src \'none\'">'))))
for(const [name,content]of[
 ['ordinary HTML template','<template><script>'+rewrite+'</script><img src="/probe" onerror="document.title=\'changed\'"></template>'],
 ['JSON data','<script type="application/json">{"note":"inert original-data neighbor"}</script>'],
 ['noscript data','<noscript><script>'+rewrite+'</script><img src="/probe" onerror="document.title=\'changed\'"></noscript>'],
])test('Whole current listing preserves '+name,()=>assert.equal(qualify(tail(listing,content)).connected,true))
for(const [name,change]of[
 ['body navigation event',html=>html.replace(/<body\b/,'<body onload="window.location=\'https://foreign.invalid/jobs\'"')],
 ['computed navigation event',html=>html.replace(/<body\b/,'<body onload="window[\'loc\'+\'ation\']=\'https://foreign.invalid/jobs\'"')],
 ['hidden image handler',html=>tail(html,'<img hidden src="/probe" onerror="document.title=\'changed\'">')],
 ['script-src policy',html=>replace(html,'<head>','<head><meta http-equiv="Content-Security-Policy" content="script-src \'none\'">')],
 ['new video srcdoc',html=>replace(html,'video-iframe src=""','video-iframe src="" srcdoc="&lt;script>parent.document.title=\'changed\'&lt;/script>"')],
 ['new video target',html=>replace(html,'video-iframe src=""','video-iframe src="https://foreign.invalid/jobs"')],
])test('Own Careers handoff holds '+name,()=>{const changed=change(home);assert.notEqual(changed,home);held(()=>currentCareerHandoff(changed,at))})

for(const [url,policy]of[[HOME,"script-src 'none'"],[LISTING,'sandbox']])test('Actual registered own response holds HTTP execution policy at '+url,async()=>{
 let reads=0,changed=0
 await assert.rejects(createCheckoutComScraper().run({now:at,requestIntervalMs:0,fetchImpl:async(requested,init)=>{
  const p=capture.packets[reads++];assert.ok(p);assert.equal(requested,p.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const headers={...p.headers};if(requested===url){headers['content-security-policy']=policy;changed++}
  return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers}),'url',{value:p.finalUrl})
 }}),error=>error.nativeContradiction===true&&error.failureKind==='parser_or_contract_error')
 assert.equal(changed,1);assert.equal(reads,url===HOME?1:2)
})
