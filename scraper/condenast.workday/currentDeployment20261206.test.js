import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {publisherAssets,readPublisher,BOARD,CORPORATE} from './nativeModels.js'
import {runCondeNastNative} from './nativeRun.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/deployment-20261206.json.gz',import.meta.url))))
const APP='https://www.condenast.com/_next/static/chunks/pages/_app-155fa92c1a9e7ef3.js'
const PAGE='https://www.condenast.com/_next/static/chunks/pages/careers-8504f5719bd45b77.js'
const CSS='https://www.condenast.com/_next/static/css/a4d0ee7c6a37b337.css'

test('current captured Condé publisher keeps the literal India handoff under its reviewed deployment',()=>{
 assert.equal(fixture.synthetic,false)
 for(const r of fixture.responses)assert.equal(createHash('sha256').update(Buffer.from(r.bodyBase64,'base64')).digest('hex'),r.sha256)
 assert.deepEqual(publisherAssets(fixture.html),[APP,PAGE,CSS])
 const publisher=readPublisher(fixture.html,fixture.assets)
 assert.equal(publisher.country,'India')
 assert.equal(publisher.boardURL,BOARD)
 assert.equal(publisher.initialSSRVisible,false)
 assert.equal(publisher.publisherProgramsExecuted,false)
 assert.equal(publisher.assetSHA256[APP],'4bce28dc33a149742912017db2fd77dd6fe2a29d7a415c00c8fcb15834739f63')
})

test('current Condé deployment preserves changed-asset, script, country and tenant holds',()=>{
 const changed=structuredClone(fixture.assets)
 changed.find(a=>a.url===APP).rawText+=';'
 assert.throws(()=>readPublisher(fixture.html,changed),/authored publisher asset/)
 assert.throws(()=>readPublisher(fixture.html.replace('</head>','<script src="/other.js"></script></head>'),fixture.assets),/unreviewed declared publisher/)
 assert.throws(()=>readPublisher(fixture.html.replaceAll('condenast.wd115.myworkdayjobs.com','other.wd115.myworkdayjobs.com'),fixture.assets),/India country\/account/)
 assert.throws(()=>readPublisher(fixture.html.replaceAll('c4f78be1a8f14da0ab49ce1162348a5e','54c5b6971ffb4bf0b116fe7651ec789a'),fixture.assets),/India country\/account/)
})

test('current collector qualifies publisher before reading its same declared Workday account',async()=>{
 const calls=[],reachedBoard=new Error('publisher reviewed before board')
 await assert.rejects(runCondeNastNative({minIntervalMs:0,fetchImpl:async url=>{
  calls.push(url)
  if(url===BOARD)throw reachedBoard
  const r=fixture.responses.find(r=>r.url===url)
  assert.ok(r,'unexpected URL '+url)
  const response=new Response(Buffer.from(r.bodyBase64,'base64'),{status:r.status,headers:r.headers})
  Object.defineProperty(response,'url',{value:url});return response
 }}),error=>error.cause===reachedBoard)
 assert.deepEqual(calls,[CORPORATE,APP,PAGE,CSS,BOARD])
})

test('current captured Workday 429 remains unknown inventory and stops before native API reads',async()=>{
 const calls=[]
 assert.equal(fixture.currentDeniedBoard.status,429)
 await assert.rejects(runCondeNastNative({minIntervalMs:0,fetchImpl:async url=>{
  calls.push(url)
  const packet=url===BOARD?fixture.currentDeniedBoard:fixture.responses.find(r=>r.url===url)
  assert.ok(packet,'unexpected request after denial '+url)
  const response=new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers})
  Object.defineProperty(response,'url',{value:url});return response
 }}),error=>error.status===429&&error.inventoryEvidence.status==='coverage-gap'&&error.inventoryEvidence.listingComplete===false)
 assert.deepEqual(calls,[CORPORATE,APP,PAGE,CSS,BOARD])
})
