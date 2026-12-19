import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'

const fixture=name=>JSON.parse(gunzipSync(readFileSync(new URL('./test-data/'+name,import.meta.url))))
const current=fixture('current-publisher-20261129.json.gz')
const prior=fixture('current-declared-20261119.json.gz')
const native=fixture('current-native-20261119.json.gz')
const official='https://kumaran.com/careers/',board='https://careers.kumaran.com/jobs/Careers'
const prefix=async(change=()=>{})=>{
 const reads=[],stop=Error('Deliberate native portal boundary; no HTTP response synthesized')
 let error
 try{await run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  reads.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  if(url===board)throw stop
  const packet=structuredClone(current.packets.find(row=>row.url===url));assert.ok(packet,'only genuine current tuple URLs may be read')
  change(packet)
  return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:Object.fromEntries(packet.rawHeaders.split(/\r?\n/).filter(line=>line.includes(':')).map(line=>{const at=line.indexOf(':');return[line.slice(0,at),line.slice(at+1).trim()]}))}),'url',{value:packet.finalUrl})
 }})}catch(failure){error=failure}
 return{reads,error,stop}
}

test('genuine current Kumaran publisher differs only by its exact stylesheet href',()=>{
 const corporate=current.packets.find(row=>row.url===official),old=prior.packets.find(row=>row.url===official).text
 for(const row of current.packets){assert.equal(row.status,200);assert.equal(row.bodyComplete,true);assert.equal(createHash('sha256').update(row.body).digest('hex'),row.bodySHA256);assert.equal(Buffer.byteLength(row.body),row.bodyBytes)}
 assert.equal(corporate.body.replace('/_astro/about-us.3eA1gkhh.css','/_astro/about-us.CiTPPCMO.css'),old)
 assert.equal(current.packets[1].bodySHA256,'cb2af185ceb139efa158d3a07dca9c7ac52eb1b9c4ce7a45cddd62af33f8d789')
 assert.equal(current.packets[2].bodySHA256,'854825e083f61b7d9e413473a57be237bc6d54b615b4317ac9f754e596696c5f')
})

test('current exact Kumaran corporate tuple reaches native portal with full existing component/loader checks',async()=>{
 const result=await prefix();assert.equal(result.error,result.stop)
 assert.deepEqual(result.reads,[official,current.packets[1].url,current.packets[2].url,board])
})

for(const [name,change]of[
 ['future stylesheet',packet=>{if(packet.url===official)packet.body=packet.body.replace('about-us.3eA1gkhh.css','about-us.unreviewed.css')}],
 ['foreign stylesheet',packet=>{if(packet.url===official)packet.body=packet.body.replace('/_astro/about-us.3eA1gkhh.css','https://foreign.invalid/style.css')}],
 ['changed employer text',packet=>{if(packet.url===official)packet.body=packet.body.replace('Jobs at Kumaran Systems Pvt Ltd','Jobs at Unreviewed Employer')}],
 ['changed complete Careers program',packet=>{if(packet.url===current.packets[1].url)packet.body+=';unreviewedOverride()'}],
 ['changed complete Zoho loader',packet=>{if(packet.url===current.packets[2].url)packet.body+=';unreviewedOverride()'}],
])test('Kumaran current tuple rejects '+name+' before native enumeration',async()=>{
 const result=await prefix(change);assert.match(result.error.message,/tuple changed|widget program changed/)
 assert.ok(!result.reads.includes(board))
})

test('two individually reviewed Kumaran corporate versions cannot cross the closing publisher boundary',async()=>{
 const visits=new Map()
 await assert.rejects(run({requestIntervalMs:0,now:native.capturedAt,fetchImpl:async(url,init)=>{
  const at=visits.get(url)||0;visits.set(url,at+1)
  const packet=structuredClone(native.packets.filter(row=>row.requestedUrl===url)[at]);assert.ok(packet,'only genuine retained native response URLs may be read')
  if(url===official&&at===0)packet.text=current.packets[0].body
  return Object.defineProperty(new Response(packet.text,{status:packet.status,headers:packet.headers}),'url',{value:packet.finalUrl})
 }}),/publisher tuple changed.*closing/)
})

const orderOriginals=fixture('native-order-20261129.json.gz')
const listingURL='https://careers.kumaran.com/recruit/v2/public/Job_Openings?source=CareerSite&pagename=Careers'
const orderBoundary=async(change=()=>{})=>{
 const visits=new Map(),reads=[],stop=Error('Genuine72 originals end at first closing detail; no closing response synthesized')
 let error
 try{await run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const at=visits.get(url)||0;visits.set(url,at+1);reads.push(url)
  const packet=orderOriginals.filter(row=>row.url===url)[at]
  if(!packet&&at===1&&/^https:\/\/careers\.kumaran\.com\/recruit\/v2\/public\/Job_Openings\/\d+\?/.test(url))throw stop
  assert.ok(packet,'native order replay must use a genuine original URL/visit')
  let body=Buffer.from(packet.bodyBase64,'base64').toString('utf8')
  if(url===listingURL){const model=JSON.parse(body);change(model,at);body=JSON.stringify(model)}
  const raw=Buffer.from(packet.rawHeadersBase64,'base64').toString('latin1').trim().split(/\r?\n\r?\n/).at(-1)
  const headers=Object.fromEntries(raw.split(/\r?\n/).slice(1).map(line=>{const colon=line.indexOf(':');return[line.slice(0,colon),line.slice(colon+1).trim()]}))
  return Object.defineProperty(new Response(body,{status:packet.status,headers}),'url',{value:packet.finalUrl})
 }})}catch(failure){error=failure}
 return{reads,error,stop}
}

test('genuine reordered complete Kumaran inventories retain every field and advance to the uncaptured closing-detail boundary',async()=>{
 const listing=orderOriginals.filter(row=>row.url===listingURL).map(row=>JSON.parse(Buffer.from(row.bodyBase64,'base64')))
 assert.equal(listing.length,2)
 assert.notDeepEqual(listing[0],listing[1])
 const order=model=>({...model,data:[...model.data].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)})
 assert.deepEqual(order(listing[0]),order(listing[1]))
 const result=await orderBoundary();assert.equal(result.error,result.stop);assert.equal(result.reads.length,71)
})

const completeCurrent=fixture('configured-current-20261206.json.gz')
async function completeOrderReplay(change){
 const visits=new Map();let error
 try{await run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const at=visits.get(url)??0;visits.set(url,at+1)
  const p=completeCurrent.responses.filter(p=>p.requestedUrl===url)[at];assert.ok(p,'Only genuine complete current originals')
  let body=p.body
  if(url===listingURL){const model=JSON.parse(body);change(model,at);body=JSON.stringify(model)}
  return Object.defineProperty(new Response(body,{status:p.status,headers:p.headers}),'url',{value:p.url})
 }})}catch(failure){error=failure}
 return{error}
}

for(const[name,change]of[
 ['full role criteria',model=>{model.data[0].Job_Description+='<p>Additional mandatory closing criteria.</p>'}],
 ['role employer',model=>{model.data[0].Entity='Unreviewed Employer'}],
 ['native country',model=>{model.data[0].Country='Unreviewed Country'}],
 ['native application identity',model=>{model.data[0].$url='https://foreign.invalid/jobs/role'}],
 ['complete metadata',model=>{model.info.additionalRequirement='Unreviewed current requirement'}],
 ['duplicate native ID',model=>{model.data[0].id=model.data[1].id}],
 ['invalid native ID',model=>{model.data[0].id='not-a-valid-native-id'}],
])test('Kumaran inventory order handling still rejects changed '+name,async()=>{
 const result=await completeOrderReplay((model,at)=>{if(at===1)change(model)})
 assert.ok(result.error);assert.match(result.error.message,/closing native listing|Zoho native inventory:/)
})

test('Kumaran inventory order handling cannot sort nested metadata arrays',async()=>{
 // Explicit parser controls, not observations of publisher-supplied fields.
 const result=await completeOrderReplay((model,at)=>{model.info.controlledArray=at===0?['first','second']:['second','first']})
 assert.ok(result.error);assert.match(result.error.message,/whole closing native listing model changed/)
})
