import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {qualifyCurrentConsumer} from './currentConsumer20261121.js'
import {currentPublisher} from './currentPublisher20261121.js'

const packet=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-jobs-20261206.json.gz',import.meta.url))))
const original=Buffer.from(packet.bodyBase64,'base64').toString('utf8')
const LISTING='https://www.checkout.com/jobs',PROXY='https://ashby-careers-checkout-production.up.railway.app/api/jobs'
const qualify=html=>qualifyCurrentConsumer(currentPublisher(html,LISTING,packet.observedAt),packet.observedAt,LISTING,PROXY)
const exact=(before,after)=>{assert.equal(original.split(before).length,2);return original.replace(before,after)}

test('Current published asset release keeps the declared unfiltered native inventory and complete paging',()=>{
 const result=qualify(original)
 assert.equal(result.proxyURL,PROXY)
 assert.equal(result.connected,true)
 assert.equal(result.defaultUnfiltered,true)
 assert.equal(result.templateConsumer.loadMorePreservesMembership,true)
 assert.equal(result.templateConsumer.dummyActive,false)
 assert.equal(result.nativeProgramsExecuted,false)
})

for(const[name,before,after]of[
 ['unreviewed script release','checkout-x-flow-ninja-rebrand.c5ccbf58.0fdcf8fc565bc85f.js','checkout-x-flow-ninja-rebrand.unknown.js'],
 ['conflicting script integrity','sha384-t906toCZPQaSvXwHKa3Swhpbs5i4mVCs+t7UjDQdGz6yPYcCWAer3KL/A8TOzUrZ','sha384-incorrect'],
 ['mixed historical and current stylesheet cohort','checkout-x-flow-ninja-rebrand.shared.c1d225a53.min.css','checkout-x-flow-ninja-rebrand.shared.65270f1cc6df9b25d8538fb1.a316b2e2a.min.css'],
 ['hidden current list','jobs-list=""','jobs-list="" hidden'],
 ['filtered native input','return data.jobs || [];','return (data.jobs || []).slice(1);'],
])test('Current asset release still rejects '+name,()=>assert.throws(()=>qualify(exact(before,after))))
