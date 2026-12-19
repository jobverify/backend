import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFactSetPublisherDeclaration} from './currentPublisher.js'
const captured=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-publisher-20261219.json.gz',import.meta.url))))
const renderer='https://www.factset.com/assets/index-DvoMELWW.js'
async function declaration(t,change=()=>{}){
 t.mock.method(globalThis,'fetch',()=>{throw Error('No live requests in original declaration replay')})
 const captures=structuredClone(captured.captures);change(captures)
 const calls=[],read=async url=>{calls.push(url);const p=captures.find(p=>p.requestUrl===url);assert.ok(p,'Only captured declared reads');return{url:p.finalUrl,status:p.status,html:p.body}}
 const p=captures[0],result=await readFactSetPublisherDeclaration({page:{url:p.finalUrl,status:p.status,html:p.body},readRenderer:read,readJson:async url=>JSON.parse((await read(url)).html),readDeclaredBoardPage:read})
 return{result,calls}
}
const edit=(p,fn)=>{const value=JSON.parse(p.body);fn(value);p.body=JSON.stringify(value)}
test('five genuine current entities retain the declared legal employer and Workday authority',async t=>{
 const {result,calls}=await declaration(t)
 assert.equal(result.context.rendererURL,renderer)
 assert.equal(result.context.rendererSHA256,'001bfa8b74efd66a3c1cfdf04e10a5453a0b7d3074d49fadd5c2b832a0e9fddc')
 assert.equal(result.context.publisherShell.stylesheet,'/assets/index-B2MK84ks.css')
 assert.deepEqual(result.context.publisherShell.anonymous,true)
 assert.equal(result.evidence.publisherMetadata.spark.gtm.id,'GTM-5HLSMD9')
 assert.equal(result.context.publisherShell.nonceSlots,15)
 assert.equal(result.context.nativeConfig.tenant,'factset')
 assert.equal(result.url,'https://factset.wd108.myworkdayjobs.com/FactSetCareers')
 assert.equal(calls.length,4)
 assert.deepEqual(result.payloads.careers,JSON.parse(captured.captures[2].body))
 assert.deepEqual(result.payloads.legal,JSON.parse(captured.captures[3].body))
})
for(const[name,change]of[
 ['new active script',p=>{p[0].body=p[0].body.replace('</head>','<script>window.location="https://unreviewed.example/jobs"</script></head>')}],
 ['changed existing inline script',p=>{p[0].body=p[0].body.replace('return false;','return true;')}],
 ['changed external script',p=>{p[0].body=p[0].body.replace('https://app.spara.co/embed-FiWNvekL6.js','https://unreviewed.example/application.js')}],
 ['moved active script',p=>{p[0].body=p[0].body.replace('type="module"','type="module" onload="window.location=\'/jobs\'"')}],
 ['unreviewed stylesheet',p=>{p[0].body=p[0].body.replace('index-B2MK84ks.css','index-unreviewed.css')}],
 ['new stylesheet',p=>{p[0].body=p[0].body.replace('</head>','<link rel="stylesheet" href="/hidden.css"></head>')}],
 ['changed active module entity',p=>{p[1].body+='\nwindow.location="/jobs";'}],
 ['foreign telemetry container',p=>{p[0].body=p[0].body.replace('GTM-5HLSMD9','GTM-UNREVIEWED')}],
 ['personalized publisher state',p=>{p[0].body=p[0].body.replace('"isAnonymous":true','"isAnonymous":false')}],
 ['unknown telemetry field',p=>{p[0].body=p[0].body.replace('"spark":{','"spark":{"unknown":true,')}],
 ['foreign native tenant',p=>{p[4].body=p[4].body.replace('tenant: "factset"','tenant: "other"')}],
 ['competing hero route',p=>edit(p[2],v=>{v.content.sections[0].cta.to='/other'})],
 ['competing hero scroll action',p=>edit(p[2],v=>{v.content.sections[0].cta.scrollToComponent='Faq'})],
 ['hidden hero prop',p=>edit(p[2],v=>{v.content.sections[0].hidden=true})],
 ['personalized component variant',p=>edit(p[2],v=>{v.content.sections[0].nt_experiences=[]})],
 ['nonempty ordinary rich-text data',p=>edit(p[2],v=>{v.content.sections[0].headline.content[0].data={hidden:true}})],
 ['nonempty text rich-text data',p=>edit(p[2],v=>{v.content.sections[0].headline.content[0].content[0].data={hidden:true}})],
 ['null text rich-text data',p=>edit(p[2],v=>{v.content.sections[0].headline.content[0].content[0].data=null})],
 ['array text rich-text data',p=>edit(p[2],v=>{v.content.sections[0].headline.content[0].content[0].data=[]})],
 ['unknown rich-text node',p=>edit(p[2],v=>{v.content.sections[0].headline.content[0].nodeType='unreviewed'})],
 ['new text mark',p=>edit(p[2],v=>{v.content.sections[0].headline.content[0].content[0].marks=[{type:'unreviewed'}]})],
 ['legal data changes render behavior',p=>edit(p[3],v=>{v.content.sections[1].pairs[0].answer.content[0].data={style:'display:none'}})],
])test('current publisher holds '+name,async t=>{await assert.rejects(declaration(t,change),/FactSet current publisher/)})
test('reviewed current renderer also accepts the already reviewed ordinary-node shape without data',async t=>{
 const {result}=await declaration(t,p=>{for(const i of[2,3])edit(p[i],value=>{const visit=x=>{if(!x||typeof x!=='object')return;if(x.nodeType&&x.nodeType!=='document'&&!x.nodeType.includes('hyperlink')&&JSON.stringify(x.data)==='{}')delete x.data;for(const v of Object.values(x))if(Array.isArray(v))v.forEach(visit);else visit(v)};visit(value)})})
 assert.equal(result.url,'https://factset.wd108.myworkdayjobs.com/FactSetCareers')
})
