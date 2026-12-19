import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {run} from './script.js'
import {extractCurrentListings,extractCurrentDetail} from './currentNative.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const load=name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/'+name,import.meta.url))))
const historical=load('deployment-20261125.json.gz'),current=load('deployment-20261208-programs.json.gz')
const decode=packet=>Buffer.from(packet.bodyBase64,'base64').toString('utf8')
const inline=html=>readNativeDocument(html).nodes(node=>node.tag==='script'&&!node.attrs.src)
const original=decode(historical.packets[1]),oldPrograms=inline(original)
const update=html=>{
 const scripts=inline(html)
 for(const change of current.declarationChanges){assert.ok(html.includes(change.before));html=html.replaceAll(change.before,change.after)}
 return html.replace(scripts[0].raw,current.programs.consent).replace(scripts[2].raw,current.programs.assetMap)
}
const native=update(original),listings=extractCurrentListings(decode(historical.packets[0]))
const replay=(change=()=>{})=>{
 let reads=0
 return{get reads(){return reads},promise:run({now:()=>historical.capturedAt,fetchImpl:async(url,init)=>{
  const packet=historical.packets[reads++];assert.ok(packet,'Only the six retained historical public request positions')
  assert.equal(url,packet.url);assert.equal(init.method,'GET')
  const response={text:packet.url.startsWith('https://e2logy.zohorecruit.com/')?update(decode(packet)):decode(packet)}
  change(response,reads)
  return Object.defineProperty(new Response(response.text,{status:packet.status,headers:packet.headers}),'url',{value:packet.finalURL})
 }})}
}
function editData(html,binding,change){
 const carrier=inline(html)[5],ast=parse(carrier.raw,{ecmaVersion:'latest'})
 const node=binding==='jobs'?ast.body[3].declarations[0].init.arguments[0]:ast.body[8].declarations[0].init
 const literal=value=>{
  if(value.type==='Literal')return value.value
  if(value.type==='ArrayExpression')return value.elements.map(literal)
  assert.equal(value.type,'ObjectExpression')
  return Object.fromEntries(value.properties.map(property=>[property.key.name??property.key.value,literal(property.value)]))
 }
 const data=binding==='jobs'?JSON.parse(node.value):literal(node);change(data)
 const replacement=binding==='jobs'?JSON.stringify(JSON.stringify(data)):JSON.stringify(data)
 return html.replace(carrier.raw,carrier.raw.slice(0,node.start)+replacement+carrier.raw.slice(node.end))
}
const editJob=(html,change)=>editData(html,'jobs',change)

test('E2logy current complete programs retain their genuine response hashes and explicit historical-data policy',()=>{
 assert.equal(current.kind,'derived-current-deployment-with-explicit-historical-role-payloads')
 for(const name of ['consent','assetMap'])assert.equal(createHash('sha256').update(current.programs[name]).digest('hex'),current.programSHA256[name])
 assert.equal(current.declarationChanges.length,2)
 assert.match(current.rolePayloadPolicy,/not observations of current native jobs/)
})

test('E2logy current deployment recovers both historical India role records with complete closing checks',async()=>{
 const io=replay(),jobs=await io.promise
 assert.deepEqual(jobs.map(job=>job.jobId),['424443000011711102','424443000011711171'])
 assert.ok(jobs.every(job=>job.country==='India'&&job.sourceDescriptionHTML.length>1000&&job.sourceDetailComplete))
 assert.ok(jobs.every(job=>!job.sourceScopeComplete&&!job.lifecycleCleanupAllowed))
 assert.equal(jobs.nativeCollectionEvidence.nativeOpeningClosingCriteriaMatch,true)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(io.reads,6)
})

for(const [name,change]of [
 ['changed complete consent configuration',html=>html.replace(current.programs.consent,current.programs.consent.replace('enabled: true','enabled: false'))],
 ['changed complete asset map',html=>html.replace(current.programs.assetMap,current.programs.assetMap+';window.unreviewed=true;')],
 ['current declarations with historical consent',html=>html.replace(current.programs.consent,oldPrograms[0].raw)],
 ['current declarations with historical map',html=>html.replace(current.programs.assetMap,oldPrograms[2].raw)],
 ['current programs with historical declarations',html=>current.declarationChanges.reduce((value,row)=>value.replaceAll(row.after,row.before),html)],
 ['additional inline authority',html=>html.replace('</head>','<script>window.unreviewedCriteria=true</script></head>')],
])test('E2logy current deployment rejects '+name,()=>{
 const changed=change(native);assert.notEqual(changed,native)
 assert.throws(()=>extractCurrentDetail(changed,listings[0]),/program|declaration|authority|fragment|charset/)
})

test('E2logy current deployment retains exact nonliteral carrier syntax checks',()=>{
 const carrier=inline(native)[5]
 assert.throws(()=>extractCurrentDetail(native.replace(carrier.raw,carrier.raw+';jobs.length=0;'),listings[0]),/carrier.*authority.*structure/)
})

test('E2logy current deployment rejects native country and full-description country contradictions',()=>{
 assert.throws(()=>extractCurrentDetail(editJob(native,rows=>{rows[0].Country='Canada'}),listings[0]),/metadata|country/)
 assert.throws(()=>extractCurrentDetail(editJob(native,rows=>{rows[0].Job_Description+='<p>Work Country: Canada.</p>'}),listings[0]),/country/)
})

test('E2logy current deployment rejects a changed native legal employer',()=>{
 const changed=editData(native,'meta',meta=>{meta.org_info.company_name='Unrelated Software Solutions Private Limited'})
 assert.notEqual(changed,native)
 assert.throws(()=>extractCurrentDetail(changed,listings[0]),/employer|title/)
})

test('E2logy current deployment rejects a changed complete closing criterion',async()=>{
 await assert.rejects(replay((packet,read)=>{if(read===4)packet.text=editJob(packet.text,rows=>{rows[0].Job_Description+='<p>Additional mandatory native qualification.</p>'})}).promise,/Closing native role criteria/)
})
