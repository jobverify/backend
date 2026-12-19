import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFactSetPublisherDeclaration} from './currentPublisher.js'
const fixture=name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/'+name+'.json.gz',import.meta.url))))
const current=fixture('current-publisher-20261219'),historical=fixture('current-publisher-20261114')
async function declaration(t,change=()=>{},base=current){
 t.mock.method(globalThis,'fetch',()=>{throw Error('No network in current-profile boundary controls')})
 const captures=structuredClone(base.captures);change(captures)
 const read=async url=>{const p=captures.find(p=>p.requestUrl===url);assert.ok(p,'Captured declared authority only');return{url:p.finalUrl,status:p.status,html:p.body}}
 const p=captures[0]
 return readFactSetPublisherDeclaration({page:{url:p.finalUrl,status:p.status,html:p.body},readRenderer:read,readJson:async url=>JSON.parse((await read(url)).html),readDeclaredBoardPage:read})
}
const mainTag=/<script\b[^>]*src="\/assets\/index-DvoMELWW\.js"[^>]*><\/script>/
for(const [name,change]of[
 ['inert template module',html=>html.replace(mainTag,'<template>$&</template>')],
 ['foreign namespace module',html=>html.replace(mainTag,'<math>$&</math>')],
 ['SVG module',html=>html.replace(mainTag,'<svg>$&</svg>')],
 ['foreign integration context module',html=>html.replace(mainTag,'<svg><foreignObject>$&</foreignObject></svg>')],
 ['non-JavaScript module',html=>html.replace('type="module"','type="application/json"')],
 ['nomodule attribute',html=>html.replace('type="module"','type="module" nomodule')],
 ['duplicate exact module',html=>html.replace('</head>',html.match(mainTag)[0]+'</head>')],
 ['duplicate masked source attribute',html=>html.replace('/assets/index-DvoMELWW.js"','/assets/index-DvoMELWW.js" src="https://unreviewed.example/main.js"')],
 ['altered nonce shim',html=>html.replace('if (!nonce || rules.length === 0) return;','if (!nonce || rules.length === 0) window.location="/jobs";')],
 ['reordered existing scripts',html=>{const tag=html.match(mainTag)[0];return html.replace(tag,'').replace('</head>',tag+'</head>')}],
 ['new inherited hidden style',html=>html.replace('</head>','<style>html { display:none }</style></head>')],
 ['hidden mount stylesheet',html=>html.replace('</head>','<style>#app { visibility:hidden }</style></head>')],
 ['unpaired metadata nonce',html=>html.replace(/("nonce":")[^"]+/, '$1'+Buffer.alloc(16,3).toString('base64'))],
 ['missing all issued nonces',html=>html.replace(/ nonce="[^"]*"/g,'').replace(/,"nonce":"[^"]*"/,'')],
 ['extra metadata executable statement',html=>{const index=html.lastIndexOf('</script>');return html.slice(0,index)+';window.location="/jobs";'+html.slice(index)}],
])test('current exact publisher does not admit '+name,async t=>{
 await assert.rejects(declaration(t,p=>{const before=p[0].body;p[0].body=change(before);assert.notEqual(p[0].body,before,'Control must alter the genuine carrier')}))
})
test('current profile admits only a fully paired fresh public nonce and retains passive release provenance',async t=>{
 const result=await declaration(t,p=>{
  const nonce=p[0].body.match(/ nonce="([^"]+)"/)[1]
  const replacement=Buffer.alloc(16,5).toString('base64')
  assert.notEqual(nonce,replacement);p[0].body=p[0].body.replaceAll(nonce,replacement)
  const release=p[0].body.match(/"release":"([a-f0-9]{40})"/)[1]
  p[0].body=p[0].body.replace(release,'1234567890123456789012345678901234567890')
 })
 assert.equal(result.context.publisherShell.nonceSlots,15)
 assert.equal(result.evidence.publisherMetadata.spark.nonce,'[paired-public-CSP-nonce]')
 assert.equal(result.evidence.publisherMetadata.spark.sentry.release,'1234567890123456789012345678901234567890')
})
test('current empty ordinary-node data allowance does not broaden a historical renderer',async t=>{
 await assert.rejects(declaration(t,p=>{const model=JSON.parse(p[2].body);assert.equal(model.content.sections[0].headline.content[0].data,undefined);model.content.sections[0].headline.content[0].data={};p[2].body=JSON.stringify(model)},historical),/CMS RichText envelope changed/)
})
