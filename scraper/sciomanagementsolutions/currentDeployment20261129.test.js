import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'

const captured=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-deployment-20261129.json.gz',import.meta.url))))
const legacy=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-20261117.json.gz',import.meta.url))))
const root='https://scioms.com/',main='https://scioms.com/main-FWQLTA32.js',client='https://scioms.com/assets/js/script.js',careers='https://scioms.com/careers'
const boundary=Object.freeze({owner:'actual-current-bootstrap-regression'})
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const headers=raw=>{
 const result=new Headers()
 for(const line of raw.trim().split(/\r?\n\r?\n/).at(-1).split(/\r?\n/).slice(1)){
  const at=line.indexOf(':');if(at>0)result.append(line.slice(0,at),line.slice(at+1).trim())
 }
 return result
}
for(const packet of captured.packets){
 assert.equal(packet.status,200);assert.equal(packet.bodyComplete,true)
 assert.equal(digest(Buffer.from(packet.bodyBase64,'base64')),packet.bodySHA256)
 assert.equal(digest(Buffer.from(packet.rawHeadersBase64,'base64')),packet.headerSHA256)
}
function replay(change=(_packet,body)=>body){
 const calls=[]
 return{calls,options:{requestIntervalMs:0,fetchImpl:async(url,init)=>{
  calls.push(url);assert.equal(init.method,'GET');assert.equal(init.body,undefined)
  if(url===careers)throw boundary
  const packet=captured.packets.find(packet=>packet.url===url);assert.ok(packet,'Only complete captured public entities before native page boundary')
  return Object.defineProperty(new Response(change(packet,Buffer.from(packet.bodyBase64,'base64').toString()),{status:packet.status,headers:headers(Buffer.from(packet.rawHeadersBase64,'base64').toString('latin1'))}),'url',{value:packet.finalUrl})
 }}}
}

test('exact current bootstrap and complete reviewed programmes resolve all three renamed native components',async()=>{
 const {calls,options}=replay()
 await assert.rejects(run(options),error=>error===boundary)
 assert.deepEqual(calls,[root,main,client,careers])
})

for(const [label,change]of [
 ['unreviewed asset name',(packet,body)=>packet.url===root?body.replace('main-FWQLTA32.js','main-UNREVIEWED.js'):body],
 ['additional active programme',(packet,body)=>packet.url===root?body.replace('</body>','<script>self.unreviewed=true</script></body>'):body],
 ['foreign employer title',(packet,body)=>packet.url===root?body.replace('SCIO Management Solutions','Other Employer'):body],
 ['new main body mutation',(packet,body)=>packet.url===main?body+'\nself.unreviewed=true;':body],
 ['legacy client body mutation',(packet,body)=>packet.url===client?body+'\nself.unreviewed=true;':body],
])test('current deployment still rejects '+label,async()=>{
 const {calls,options}=replay(change)
 await assert.rejects(run(options),error=>error!==boundary&&error.failureKind==='parser_or_contract_error')
 assert.equal(calls.includes(careers),false)
})

test('current bootstrap cannot be paired with a legacy programme body',async()=>{
 const oldMain=legacy.responses.find(packet=>packet.requestedURL==='https://scioms.com/main-B4TMAJLM.js')
 const {calls,options}=replay((packet,body)=>packet.url===main?Buffer.from(oldMain.bodyBase64,'base64').toString():body)
 await assert.rejects(run(options),/finite whole native programme bytes/)
 assert.equal(calls.includes(careers),false)
})

test('a native round cannot mix current and legacy bootstrap deployments',async()=>{
 const oldCareers=legacy.responses.find(packet=>packet.requestedURL===careers),{options}=replay(),original=options.fetchImpl
 options.fetchImpl=async(url,init)=>url===careers?Object.defineProperty(new Response(Buffer.from(oldCareers.bodyBase64,'base64'),{status:oldCareers.status,headers:oldCareers.headers}),'url',{value:oldCareers.url}):original(url,init)
 await assert.rejects(run(options),/one complete native deployment per round/)
})
