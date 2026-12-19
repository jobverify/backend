import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {parse} from 'acorn'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {runIkeaNative} from './currentNative.js'
import {KEYWORD,PROFILE} from './nativeContract.js'
import {declaredSearchClients,deriveIkeaSearchProfile,requestFor,readIkeaSelectedPage} from './searchContract.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261107/current-mixed-channel-20261219.json.gz',import.meta.url)))),pages=new Map(fixture.packets.map(p=>[p.url,{status:p.status,url:p.finalUrl,contentType:p.headers['content-type'],html:Buffer.from(p.bodyBase64,'base64').toString()}])),initial=pages.get(KEYWORD),clients=Object.fromEntries(declaredSearchClients(initial).map(u=>[u,pages.get(u).html])),profile=deriveIkeaSearchProfile(initial,clients),selected=Array.from({length:profile.pages},(_,i)=>pages.get(requestFor(profile,i+1).url))
test('genuine current27rows retain exact unknown metadata and unfamiliar channel as unqualified observations',()=>{
 const rows=selected.flatMap((p,i)=>readIkeaSelectedPage(p,profile,i+1).rows)
 assert.equal(rows.length,27);assert.equal(rows.filter(r=>r.qualificationIssues?.length).length,27);assert.equal(rows.filter(r=>r.qualificationIssues.includes('unreviewed-native-publication-channel')).length,1)
 const inter=rows.find(r=>r.id==='104676759088');assert.equal(inter.Job.CompanyName,'Inter External');assert.equal(inter.JobModel.CompanyName,'Inter External')
 for(const row of rows){assert.ok(row.qualificationIssues.includes('unreviewed-native-additional-fields'));if(row.Job.CompanyName==='Ingka External'){assert.ok(row.Job.AdditionalFields.some(f=>f.Name==='ExternalClosingDateFalg'&&f.RawValue==='false'));assert.ok(row.Job.AdditionalFields.some(f=>f.Name==='FeedCategoriesCount'))}else{assert.ok(row.Job.AdditionalFields.some(f=>f.Name==='refNumber'&&f.RawValue==='R0015305'));assert.ok(row.Job.AdditionalFields.some(f=>f.Name==='ReferralUrl'))}assert.equal(row.JobModel.AdditionalFields.length,row.Job.AdditionalFields.length)}
})
const response=(packet,html=Buffer.from(packet.bodyBase64,'base64'))=>Object.defineProperty(new Response(html,{status:packet.status,headers:packet.headers}),'url',{value:packet.finalUrl})
test('actual unsupported metadata closes27listing models and retains unknown totals without hydrating or claiming zero',async()=>{
 const calls=[]
 await assert.rejects(runIkeaNative({fetchImpl:async input=>{const url=String(input);calls.push(url);const packet=fixture.packets.find(p=>p.url===url);assert.ok(packet,'Unexpected read outside exact original prefix: '+new URL(url).pathname);return response(packet)}}),e=>{
  assert.match(e.message,/all selected native roles lack complete corroborated mandatory proof/);const a=e.recruitmentObservations;assert.equal(a.opening.rows.length,27);assert.equal(a.closing.rows.length,27);assert.equal(a.heldListingRoles.length,27);assert.equal(a.observedRecordCount,27);assert.equal(a.returnedIndiaJobs,0);assert.equal(a.companyIndiaZeroProven,false);assert.equal(a.companyGlobalTotal,null);assert.equal(a.companyIndiaTotal,null);assert.equal(a.sourceScopeComplete,false);assert.equal(a.lifecycleCleanupAllowed,false);assert.ok(a.heldListingRoles.every(r=>r.nativeListingRow.Job.AdditionalFields.length>0));return true
 });assert.equal(calls.length,16);assert.ok(calls.every(u=>!u.includes('/en/job/')))
})
function withoutUnreviewedFields(page){const payload=JSON.parse(page.html),d=readNativeDocument(payload.results),script=d.nodes(n=>n.tag==='script'&&!n.attrs.src&&n.raw?.includes('console.log(')).find(n=>{try{return parse(n.raw,{ecmaVersion:'latest'}).body[0].expression.arguments[0].type==='ObjectExpression'}catch{return false}}),object=parse(script.raw,{ecmaVersion:'latest'}).body[0].expression.arguments[0],model=JSON.parse(script.raw.slice(object.start,object.end));for(const job of [...model.Jobs,...model.JobModels]){job.AdditionalFields=job.AdditionalFields.filter(f=>PROFILE.fieldSets.additionalNames.includes(f.Name));job.Facetables=Object.fromEntries(Object.entries(job.Facetables).filter(([key])=>PROFILE.fieldSets.facetables.includes(key)))}const changed=script.raw.slice(0,object.start)+JSON.stringify(model).replaceAll('<',String.fromCharCode(92)+'u003C')+script.raw.slice(object.end);return{...page,html:JSON.stringify({...payload,results:payload.results.replace(script.raw,changed)})}}
test('synthetic reviewed14field control retains26established listing siblings and quarantines unfamiliar channel without alias',()=>{
 const rows=selected.flatMap((p,i)=>readIkeaSelectedPage(withoutUnreviewedFields(p),profile,i+1).rows),held=rows.filter(r=>r.qualificationIssues?.length)
 assert.equal(held.length,1);assert.equal(held[0].Job.CompanyName,'Inter External');assert.deepEqual(held[0].qualificationIssues,['unreviewed-native-publication-channel']);assert.equal(rows.filter(r=>!r.qualificationIssues).length,26)
})
test('incompatible native listed channel copies remain fatal instead of becoming a matching-account hold',()=>{
 const page=selected[0],at=page.html.indexOf('Inter External');assert.ok(at>=0);assert.throws(()=>readIkeaSelectedPage({...page,html:page.html.slice(0,at)+'Other External'+page.html.slice(at+'Inter External'.length)},profile,1),/listed employer\/channel/)
})
test('changed closing unknown-field model cannot pass whole listing cohort equality',async()=>{
 const counts=new Map()
 await assert.rejects(runIkeaNative({fetchImpl:async input=>{const url=String(input),packet=fixture.packets.find(p=>p.url===url);assert.ok(packet);const count=(counts.get(url)??0)+1;counts.set(url,count);const html=url===requestFor(profile,1).url&&count===2?Buffer.from(packet.bodyBase64,'base64').toString().replaceAll('Inter External','Unknown External'):Buffer.from(packet.bodyBase64,'base64');return response(packet,html)}}),e=>{assert.match(e.message,/changed selected native listing\/model\/country facet at closing/);assert.equal(e.recruitmentObservations.lifecycleCleanupAllowed,false);return true})
})
for(const status of [401,403,429])test('late listing HTTP'+status+' stays fatal and unread despite per-row quarantine',async()=>{
 let readers=0,denials=0,afterDenial=0
 await assert.rejects(runIkeaNative({fetchImpl:async(input,init)=>{const url=String(input);if(denials)afterDenial++;if(url===requestFor(profile,1).url){denials++;return{status,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){readers++;throw Error('Denied body must remain unread')},async cancel(){}}}}if(url===requestFor(profile,2).url)return await new Promise((resolve,reject)=>{init.signal.addEventListener('abort',()=>reject(init.signal.reason),{once:true});if(init.signal.aborted)reject(init.signal.reason)});const packet=fixture.packets.find(p=>p.url===url);assert.ok(packet);return response(packet)}}),e=>{assert.equal(e.status,status);assert.equal(e.lifecycleCleanupAllowed,false);return true});assert.equal(readers,0);assert.equal(denials,1);assert.ok(afterDenial<=1,'At most already-scheduled sibling acquisition before fatal signal')
})
