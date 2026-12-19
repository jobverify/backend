import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {inspectPublicMain} from './publicClientContract.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-router-20261218.json.gz',import.meta.url))))
const main=fixture.packets.find(p=>/\/main\./.test(p.url)),text=p=>Buffer.from(p.bodyBase64,'base64').toString()
async function prefix(change=(_url,body)=>body){const calls=[];let error;try{await createCatalogScraper(getScraperCatalog().find(p=>p.source==='alkemlaboratories')).run({fetchPage:async(url,init)=>{calls.push(url);assert.equal(init.method,'GET');const p=fixture.packets.find(p=>p.url===url);if(!p)throw Error('CONTROLLED_UNCAPTURED '+url);return{status:p.status,url:p.finalUrl,headers:p.headers,contentType:p.headers['content-type'],body:change(url,text(p))}}})}catch(e){error=e}assert.ok(error,'A public-client prefix cannot establish unobserved native inventory');return{calls,error}}
test('genuine current Alkem main resolves the published module3992 bootstrap',()=>{const p=inspectPublicMain(text(main));assert.equal(p.entryId,1902);assert.deepEqual(p.publicChunkIds,[14,17,25,38,40])})
test('current Alkem qualifies the COPY origin actually used by anonymous visitor and public listing methods',()=>{assert.equal(inspectPublicMain(text(main)).publicCopyApiBase,'https://thapi-stage2.azurewebsites.net')})
test('genuine current Alkem whole client graph reaches only the uncaptured anonymous native visitor read',async()=>{const r=await prefix();assert.equal(r.error.message,'CONTROLLED_UNCAPTURED https://thapi-stage2.azurewebsites.net/api/token/noauth');assert.ok(r.calls.some(url=>url.includes('/40.ca0ddf4e21ab0031cfb7.chunk.js')))})
for(const kind of ['bootstrap','api','default','router','whole-main','inactive'])test('current Alkem rejects changed '+kind+' before native API facts',async()=>{let changed=false;const r=await prefix((url,body)=>{let next=body;if(url===main.url){if(kind==='bootstrap')next=body.replace('a.bind(null,3992)','a.bind(null,3993)');if(kind==='api')next=body.replaceAll('/api/careerpagev2/filteredjobs?','/api/careerpagev2/otherjobs?');if(kind==='whole-main')next=body+';globalThis.unreviewedPublicContext=true'}if(url.includes('/40.')){if(kind==='default')next=body.replace('Keyword:"",ClientIds:','Keyword:"India",ClientIds:');if(kind==='router')next=body.replace('3992:function(','3993:function(')}if(url==='https://alkem.turbohire.co/'&&kind==='inactive')next=body.replace('src="/main.38595f697ef45c80ca17.chunk.js"','type="application/json" src="/main.38595f697ef45c80ca17.chunk.js"');if(next!==body)changed=true;return next});assert.equal(changed,true,'The authentic counterfactual changed actual bytes');assert.equal(r.calls.some(url=>url.startsWith('https://thapi-stage2.azurewebsites.net/api/')),false,r.error.message)})

const extraCarriers={
 'hidden base':'<base hidden href="https://foreign.invalid/">',
 'hidden ancestor base':'<div hidden><base href="https://foreign.invalid/"></div>',
 'hidden external program':'<script hidden src="https://foreign.invalid/extra.js"></script>',
 'hidden ancestor external program':'<div hidden><script src="https://foreign.invalid/extra.js"></script></div>',
 'hidden inline program':'<script hidden>globalThis.unreviewedNativeContext=true</script>',
 'hidden ancestor inline program':'<div hidden><script>globalThis.unreviewedNativeContext=true</script></div>',
 'visible inline program':'<script>globalThis.unreviewedNativeContext=true</script>'
}
for(const [name,markup] of Object.entries(extraCarriers))for(const position of ['head','root'])test('current Alkem holds '+name+' in '+position+' before native facts',async()=>{
 let changed=false
 const r=await prefix((url,body)=>{if(url!=='https://alkem.turbohire.co/')return body;const next=body.replace(position==='head'?'<head>':'<div id="root">',m=>m+markup);changed=next!==body;return next})
 assert.equal(changed,true,'The original current native shell carrier was changed')
 assert.equal(r.calls.some(url=>url.startsWith('https://thapi-stage2.azurewebsites.net/api/')),false,r.error.message)
})
test('current Alkem keeps real template carrier content inert',async()=>{
 const r=await prefix((url,body)=>url==='https://alkem.turbohire.co/'?body.replace('<head>','<head><template>'+Object.values(extraCarriers).join('')+'</template>'):body)
 assert.equal(r.error.message,'CONTROLLED_UNCAPTURED https://thapi-stage2.azurewebsites.net/api/token/noauth')
})
