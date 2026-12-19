import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {runCurrentAppInventivPublic} from './currentPublic20261219.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261219/current-public.json.gz',import.meta.url))))
const entry='https://appinventiv.com/career/'
const ids=['careerjsold-js','career-apply-js-extra','career-apply-js']

// Mutate the actual declaration in both genuine publisher responses. Never
// manufacture another matching declaration that could hide the original one.
function alteredCarrier(html,id,change){
 const node=readNativeDocument(html,{sourceRanges:true}).nodes(n=>n.tag==='script'&&n.attrs.id===id)
 assert.equal(node.length,1)
 const n=node[0],before=html.slice(n.sourceStart,n.sourceEnd),after=change(before)
 assert.notEqual(after,before)
 return html.slice(0,n.sourceStart)+after+html.slice(n.sourceEnd)
}

for(const id of ids)for(const [name,change]of[
 ['data-only type',s=>s.replace('<script','<script type="application/json"')],
 ['unreviewed module type',s=>s.replace('<script','<script type="module"')],
 ['MathML namespace',s=>'<math>'+s+'</math>'],
 ['SVG namespace',s=>'<svg>'+s+'</svg>'],
 ['foreign integration context',s=>'<svg><foreignObject>'+s+'</foreignObject></svg>'],
 ['real HTML template',s=>'<template>'+s+'</template>'],
 ['template with document-closing tokens',s=>'<template></body></html>'+s+'</template>'],
 ['duplicate source attribute',s=>s.replace('<script','<script src="https://other.example/client.js"')],
 ['changed executable attributes',s=>s.replace('<script','<script nomodule')],
 ['duplicate identity attribute',s=>s.replace('<script','<script id="'+id+'"')],
])test('AppInventiv rejects '+id+' with '+name+' before reading clients',async()=>{
 const reads=[]
 await assert.rejects(runCurrentAppInventivPublic({fetchImpl:async(url,init)=>{
  reads.push(url);assert.equal(init.method||'GET','GET')
  const packet=fixture.packets.find(p=>p.url===url);assert.ok(packet,'uncaptured request '+url)
  let body=Buffer.from(packet.bodyBase64,'base64').toString()
  if(url===entry)body=alteredCarrier(body,id,change)
  return Object.defineProperties(new Response(body,{status:packet.status,headers:packet.headers}),{url:{value:packet.responseURL},redirected:{value:false}})
 }}))
 assert.deepEqual(reads,[entry])
})
