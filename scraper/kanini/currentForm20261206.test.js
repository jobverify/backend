import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {run} from './script.js'
import {sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const historical=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/deployment-20261125.json.gz',import.meta.url))))
const previous=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-form-20261128.json.gz',import.meta.url))))
const current=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-form-20261206.json.gz',import.meta.url))))
const profile=JSON.parse(readFileSync(new URL('./currentProfile20261117.json',import.meta.url),'utf8'))
const renderer=current.assets.find(packet=>packet.url.endsWith('.js'))
const oldRenderer=previous.assets.find(packet=>packet.url.endsWith('.js'))
const sha=body=>createHash('sha256').update(body).digest('hex')

function publicFormBuilders(body){
  const stack=[{node:parse(body,{ecmaVersion:'latest'}),functions:[]}],sources=new Set()
  while(stack.length){
    const {node,functions}=stack.pop()
    const parents=['FunctionExpression','FunctionDeclaration','ArrowFunctionExpression'].includes(node.type)?[...functions,node]:functions
    if(node.type==='Literal'&&node.value==='public/forms/'){
      assert.ok(parents.length)
      const parent=parents.at(-1);sources.add(body.slice(parent.start,parent.end))
    }
    for(const value of Object.values(node)){
      if(Array.isArray(value)){for(const child of value)if(child?.type)stack.push({node:child,functions:parents})}
      else if(value?.type)stack.push({node:value,functions:parents})
    }
  }
  return [...sources]
}

function replay(edit=(_packet,body)=>body){
  const counts=new Map(),reads=[]
  return {reads,options:{requestIntervalMs:0,fetchImpl:async(url,init)=>{
    assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
    const key=JSON.stringify([url,init.method,init.body]),index=counts.get(key)??0;counts.set(key,index+1)
    let packet,body
    if(url===current.form.url){packet=current.form;body=packet.body}
    else if(url===renderer.url){packet=renderer;body=packet.body}
    else{
      // Simulate the new final census with the recorded opening membership.
      const finalCensus=index===2&&(profile.corporate.some(row=>row.url===url)||url===profile.listingClient.endpoint)
      packet=historical.packets.filter(packet=>packet.requestedUrl===url&&packet.method===init.method&&(packet.requestBody??'')===(init.body??''))[finalCensus?0:index]
      assert.ok(packet,'only the retained historical inventory and genuine current form may be read')
      body=Buffer.from(packet.bodyBase64,'base64').toString()
    }
    reads.push({url,method:init.method})
    return Object.defineProperties(new Response(edit(packet,body,index),{status:packet.status,headers:packet.headers}),{url:{value:packet.url},redirected:{value:false}})
  }}}
}

test('current KANINI form changes only the exact CSS and renderer asset names',()=>{
  assert.equal(current.form.bytes,10070)
  assert.equal(sha(current.form.body),'912c46c59ad00cf0cd23bc2ff8eeb7637db2d6b86575ace14519d872eefc53f8')
  assert.equal(previous.form.body
    .replace('new-webform-render.acce4863325a692a744cfe524a95ce7c.css','new-webform-render.edacd8c5e9dd74df1d80ab8f9e8d4708.css')
    .replace('new-webform-render.082690d8aba11ae76b52f8df164b9068.js','new-webform-render.40680f39d03a32d7e131a7a4aab66f7c.js'),current.form.body)
  for(const packet of current.assets){assert.equal(packet.status,200);assert.equal(packet.url,packet.responseUrl);assert.equal(sha(packet.body),packet.sha256)}
})

test('current renderer retains the complete public form URL builder while rendering and validation remain unqualified',()=>{
  const builders=publicFormBuilders(renderer.body)
  assert.equal(builders.length,1)
  assert.deepEqual(builders,publicFormBuilders(oldRenderer.body))
})

test('genuine current form recovers historical role extraction with all native questions and independent holds preserved',async()=>{
  const r=replay(),jobs=await run(r.options)
  assert.equal(jobs.length,11)
  assert.equal(jobs.nativeCollectionEvidence.closingFullNativeInventoryMatch,true)
  assert.equal(jobs.nativeCollectionEvidence.nativeOpeningInventory.nativeApplicationDeclarations.fullNativeHTML,current.form.body)
  assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
  for(const job of jobs){
    assert.equal(job.country,'India')
    assert.equal(job.sourceScopeComplete,false)
    assert.equal(job.applicationValidationQualified,false)
    assert.equal(job.lifecycleCleanupAllowed,false)
    assert.ok(job.nativeApplicationModel.webforms[0].sections.flatMap(section=>section.fields??[]).some(field=>field.api_name==='Applied_Job_ID'&&field.required===true))
  }
  assert.equal(r.reads.filter(row=>row.url===renderer.url).length,2)
  assert.equal(r.reads.filter(row=>row.url===profile.formAPI).length,2)
})

for(const [name,edit] of [
  ['changed form ID',(packet,body)=>packet.url===current.form.url?body.replace(profile.formId,'2887000000000000'):body],
  ['added inline application code',(packet,body)=>packet.url===current.form.url?body.replace('</body>','<script>window.unreviewedApplication=true</script></body>'):body],
  ['unknown renderer reference',(packet,body)=>packet.url===current.form.url?body.replace('new-webform-render.40680f39d03a32d7e131a7a4aab66f7c.js','new-webform-render.unreviewed.js'):body],
  ['old renderer at the current URL',(packet,body)=>packet.url===renderer.url?oldRenderer.body:body],
  ['added renderer code',(packet,body)=>packet.url===renderer.url?body+';window.unreviewedApplication=true':body],
])test('current form rejects '+name,async()=>{
  let changed=false
  const r=replay((packet,body,index)=>{const altered=edit(packet,body,index);changed||=altered!==body;return altered})
  await assert.rejects(run(r.options),error=>error.failureKind==='parser_or_contract_error')
  assert.equal(changed,true,'the mutation must reach its intended live-form boundary')
})
