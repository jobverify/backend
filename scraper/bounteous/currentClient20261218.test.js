import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {validateBounteousClient} from './nativeScriptContract.js'
const packet=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-careers-client-20261218.json.gz',import.meta.url))))
const current=Buffer.from(packet.bodyBase64,'base64').toString('utf8')
const historical=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/native-20261103.json.gz',import.meta.url)))).find(row=>row.requestedUrl.includes('/components-CareersHero-')).body
test('genuine current CareersHero26 retains the entire reviewed component after its numeric chunk reassignment',()=>{
 assert.equal(packet.status,200)
 assert.equal(packet.requestedUrl,packet.responseUrl)
 assert.equal(current.replace('.push([[26],','.push([[29],'),historical)
 assert.doesNotThrow(()=>validateBounteousClient(current))
 assert.doesNotThrow(()=>validateBounteousClient(historical))
})
for(const chunks of ['[129]','[290]','[29,26]','[29,7]','[26,26]','["29"]','[27]','[]'])test('only the exact reviewed public chunk IDs are admitted: '+chunks,()=>{
 const changed=current.replace('.push([[26],','.push(['+chunks+',')
 assert.notEqual(changed,current)
 assert.throws(()=>validateBounteousClient(changed),/chunk/)
})
for(const [label,mutate] of [
 ['changed feed origin',s=>s.replace('https://api.lever.co/v0/postings/bounteous/','https://api.lever.co/v0/postings/other/')],
 ['changed full-array merge',s=>s.replace('(t||[]).concat','(t||[]).slice(0,1).concat')],
 ['inactive current registration',s=>'if(false){'+s+'}'],
 ['replaced native feed helper',s=>s.replace('m=r("v//W")','m={f:()=>[]}')],
])test('current26 retains existing semantic rejection: '+label,()=>assert.throws(()=>validateBounteousClient(mutate(current)),/AST|dataflow|component|registration/))
