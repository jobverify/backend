import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {currentPublisher} from './currentPublisher20261121.js'
import {qualifyCurrentConsumer} from './currentConsumer20261121.js'
import {LISTING,PROXY} from './currentConfiguredProjection20261121.js'

const packet=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-jobs-20261219.json.gz',import.meta.url))))
const bytes=Buffer.from(packet.bodyBase64,'base64'),html=bytes.toString('utf8')
const qualify=value=>qualifyCurrentConsumer(currentPublisher(value,LISTING,packet.at),packet.at,LISTING,PROXY)
const replace=(before,after)=>{assert.equal(html.split(before).length,2,'Exactly one original carrier');const changed=html.replace(before,()=>after);assert.notEqual(changed,html);return changed}
test('Current genuine listing keeps its complete native producer and page traversal',()=>{
 assert.equal(packet.url,LISTING);assert.equal(packet.status,200);assert.equal(bytes.length,packet.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.sha256)
 const result=qualify(html)
 assert.equal(result.connected,true);assert.equal(result.defaultUnfiltered,true);assert.equal(result.proxyURL,PROXY)
 assert.equal(result.templateConsumer.defaultRenderPageSize,12);assert.equal(result.templateConsumer.loadMorePreservesMembership,true)
 assert.equal(result.nativeProgramsExecuted,false);assert.equal(result.rendererOrUIActivationVerified,undefined)
})
for(const[name,before,after]of[
 ['hidden list','jobs-list=""','jobs-list="" hidden'],
 ['hidden list CSS','</head>','<style>[jobs-list]{display:none!important}</style></head>'],
 ['new prototype mutation','</head>','<script>Promise.prototype.then=function(){return this}</script></head>'],
 ['neighbour rewrites jobs','window.dataLayer.push(arguments);','window.dataLayer.push(arguments); document.querySelector("[jobs-list]").textContent="";'],
 ['widget root changes jobs','document.body.appendChild(root);','document.querySelector("[jobs-list]").replaceWith(root);'],
 ['native data discarded','return data.jobs || [];','return [];'],
 ['proxy replaced',PROXY,'https://different.invalid/jobs'],
 ['CSS declaration changes','checkout-x-flow-ninja-rebrand.shared.030439996.min.css','checkout-x-flow-ninja-rebrand.shared.unknown.css'],
 ['mixed old runtime','checkout-x-flow-ninja-rebrand.db09e325.8a4ad76c992620e1.js','checkout-x-flow-ninja-rebrand.c5ccbf58.0fdcf8fc565bc85f.js'],
 ['runtime integrity changes','sha384-WWhbpAVRbdtJHgEzpF9WXEM7g3LsomPVUAtOSuFjEy5rCA6y7mierU7Cn0P+X+vY','sha384-unreviewed'],
 ['CSS integrity changes','sha384-AwQ5mWeCU9CIatYqhodXFeV+NHT5+Z/0YPVduD0R6S5fw4CxJQCunFYw0yel+Rbq','sha384-unreviewed'],
])test('Current genuine deployment rejects '+name,()=>assert.throws(()=>qualify(replace(before,after)),e=>e.nativeContradiction===true))
