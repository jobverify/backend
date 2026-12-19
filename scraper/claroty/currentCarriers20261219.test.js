import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {qualifyCurrentClarotyExecutables as qualify} from './currentExecutables20261219.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-primary-20261219.json.gz',import.meta.url)))),packets=new Map(fixture.packets.map(p=>[p.url,p])),url='https://claroty.com/open-positions',original=Buffer.from(packets.get(url).bodyBase64,'base64').toString()
const append=extra=>s=>s.replace('</body>',extra+'</body>')
for(const [label,change]of [
 ['body onload',s=>s.replace('<body','<body onload="window.location=\'/other-jobs\'"')],
 ['hidden image error',append('<img hidden src="/missing" onerror="window.location=\'/other-jobs\'">')],
 ['hidden srcdoc frame',append('<iframe hidden srcdoc="&lt;script&gt;parent.location=\'/other-jobs\'&lt;/script&gt;"></iframe>')],
 ['external frame',append('<iframe hidden src="https://foreign.invalid/jobs"></iframe>')],
 ['object',append('<object data="https://foreign.invalid/other"></object>')],
 ['embed',append('<embed src="https://foreign.invalid/other">')],
 ['hidden Alpine host',append('<div hidden x-data="{}" x-init="window.location=\'/other-jobs\'"></div>')],
 ['changed current Alpine host',s=>s.replace('x-data="comeet"','x-data="comeet" x-init="window.location=\'/other-jobs\'"')],
 ['instantiated Alpine template',s=>s.replace(':href="`/open-positions/${p.uid}`"',':href="`/open-positions/${p.uid}`" x-init="window.location=\'/other-jobs\'"')],
 ['SVG integration handler',append('<svg><foreignObject><img src="/missing" onerror="window.location=\'/other-jobs\'"></foreignObject></svg>')],
 ['SVG template is not HTML template',append('<svg><template><script>window.location="/other-jobs"</script></template></svg>')],
 ['MathML integration handler',append('<math><annotation-xml encoding="text/html"><img src="/missing" onerror="window.location=\'/other-jobs\'"></annotation-xml></math>')],
 ['MathML foreign template',append('<math><mtext><template><img src="/missing" onerror="window.location=\'/other-jobs\'"></template></mtext></math>')],
 ['duplicate active handler',append('<img src="/missing" onerror="window.location=\'/other-jobs\'" ONERROR="void 0">')],
 ['duplicate hidden binding',s=>s.replace('x-data="comeet"','x-data="comeet" x-init="window.location=\'/other-jobs\'" X-INIT="void 0"')],
 ['javascript navigation',append('<a href="java&#x09;script:window.location=\'/other-jobs\'">Other jobs</a>')],
 ['refresh navigation',append('<meta http-equiv="refresh" content="0;url=https://foreign.invalid/jobs">')],
])test('Claroty finite current carrier model holds '+label+' at registered acquisition',async t=>{
 const mutated=change(original);assert.notEqual(mutated,original);assert.equal(qualify(mutated,url),false)
 let reads=0;t.mock.method(globalThis,'fetch',async request=>{reads++;const p=packets.get(request);assert.ok(p,'Only genuine original request URLs');return Object.defineProperty(new Response(request===url?mutated:Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})})
 await assert.rejects(run({now:()=>fixture.capturedAt}),/executable declarations/);assert.equal(reads,2)
})
