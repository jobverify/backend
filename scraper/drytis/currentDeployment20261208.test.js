import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {deploymentReplay,registerDeploymentTests} from '../../scraper-support/tests/fixtures/publisherDeployment20261208.js'

const load=name=>JSON.parse(gunzipSync(readFileSync(new URL(name,import.meta.url))))
const fixture=load('./test-data/current-deployment-20261208.json.gz'),historical=load('./test-data/current-native-20261117.json.gz').originals
registerDeploymentTests({source:'drytis',run,fixture,historical,firstParty:true,
 expectedModel:rows=>rows.map(row=>({url:row.requestedURL,body:Buffer.from(row.bodyBase64,'base64').toString('utf8')}))})

test('Drytis current homepage cannot select the historical careers page from another supported cohort',async()=>{
 const io=deploymentReplay(fixture.originals,{edit:(row,index)=>{if(index===2)row.bodyBase64=historical[1].bodyBase64}})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/profile changed/)
 assert.equal(io.reads.length,2)
})
