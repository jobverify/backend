import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {currentAtosDocument,currentAtosRole} from './currentNative20261115.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-deployment-20261207.json.gz',import.meta.url))))
const socialPreviewFixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-corporate-social-preview-20261207.json.gz',import.meta.url))))
const profile=JSON.parse(fs.readFileSync(new URL('./currentProfile20261207.json',import.meta.url)))
const firstRole=profile.currentRoleContracts.find(contract=>contract.row.routeID===fixture.expectedPositiveNativeRouteIDs[0]).row
const originalBody=url=>Buffer.from(fixture.packets.find(packet=>packet.requestedUrl===url).bodyBase64,'base64').toString('utf8')
const prependCriterion=(packet,text)=>{
 const marker=/(<span\b[^>]*\bdata-careersite-propertyid="description"[^>]*>)/
 assert.ok(marker.test(packet.body),'The own description opening tag must be present')
 packet.body=packet.body.replace(marker,(_match,start)=>start+'<p>'+text+'</p>')
}

// Both algorithmic passes reuse genuine original responses. This verifies the
// source's guards, not two independent physical observations of the publisher.
async function replay(t,change,{registered=false,recoveryOptions={}}={}){
 const calls=[],counts=new Map(),mutations=[]
 t.mock.method(globalThis,'fetch',()=>{throw Error('Only retained original Atos responses are permitted')})
 try{
  const scraper=registered?createCatalogScraper(getScraperCatalog().find(provider=>provider.source==='atos')):null
  const invoke=scraper?scraper.run.bind(scraper):run
  const jobs=await invoke({...recoveryOptions,now:()=>fixture.capturedAt,requestIntervalMs:0,fetchImpl:async(value,init)=>{
   const url=String(value),index=counts.get(url)??0
   counts.set(url,index+1);calls.push(url)
   const original=fixture.packets.find(packet=>packet.requestedUrl===url)
   assert.ok(original,'No guessed or current external response: '+url)
   assert.equal(init.method??'GET',original.method)
   assert.equal(init.body??null,original.body)
   assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
   assert.equal(init.cache,'no-store')
   assert.ok(![...new Headers(init.headers).keys()].some(name=>/^(cookie|authorization|proxy-authorization)$/i.test(name)))
   if(original.method==='POST')assert.equal(new Headers(init.headers).get('x-csrf-token'),original.requestHeaders['x-csrf-token'])
   const packet={...structuredClone(original),body:Buffer.from(original.bodyBase64,'base64').toString('utf8')}
   const before=JSON.stringify(packet);change?.(packet,url,index)
   if(JSON.stringify(packet)!==before)mutations.push({url,index})
   const response=new Response(Buffer.from(packet.body,'utf8'),{status:packet.status,headers:packet.headers})
   Object.defineProperty(response,'url',{value:packet.url});return response
  }})
  return{jobs,calls,mutations}
 }catch(error){return{error,calls,mutations}}
}

test('Atos current deployment returns all 24 qualifying native India roles',async t=>{
 const result=await replay(t)
 assert.ifError(result.error)
 assert.equal(result.jobs.length,24)
 assert.deepEqual(result.jobs.map(job=>job.sourceNativeIdentity.routeID),fixture.expectedPositiveNativeRouteIDs)
 const audit=result.jobs.nativeCollectionEvidence
 assert.equal(audit.nativeRows.length,26)
 assert.equal(audit.observedVacancyCount,25)
 assert.equal(audit.unqualifiedNativeRowCount,1)
 assert.equal(audit.holds.length,2)
 assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.equal(audit.renderedApplicationQualified,false)
 assert.equal(audit.reviewedDeploymentId,'20261207')
 assert.equal(audit.observedRootCorporateURL,'https://www.atos.ai/')
 assert.deepEqual(audit.holds.map(hold=>hold.routeID).sort(),fixture.expectedHeldNativeRouteIDs.slice().sort())
 for(const job of result.jobs){
  assert.equal(job.country,'India');assert.equal(job.sourceDetailComplete,true)
  assert.equal(job.sourceNativeClosingReconciled,true);assert.equal(job.lifecycleCleanupAllowed,false)
  assert.equal(job.sourceScopeComplete,false);assert.equal(job.sourceRenderedApplicationQualified,false)
  assert.deepEqual(job.sourceNativeRecord,job.sourceNativeClosingRecord)
  assert.equal(job.sourceNativeCountryProof.nativeCountryCode,'IN')
  assert.equal(job.sourceNativeCountryProof.countryInferredFromCity,false)
  assert.equal(job.city,null);assert.equal(job.state,null);assert.equal(job.nativeLegalEmployer,null)
  assert.equal(job.sourceNativeOriginalHTML,originalBody(job.sourceUrl))
  assert.equal(job.sourceNativeFullCriteria,job.sourceNativeRecord.criteria)
  assert.deepEqual(job.sourceNativeAuthoredLinks,job.sourceNativeRecord.links)
  assert.equal(job.sourceNativePublishedApplication.operationQualified,false)
 }
 assert.equal(result.calls.length,64)
 assert.ok(!result.calls.some(url=>/\/talentcommunity\/apply\/|sharepoint\.com/i.test(url)))
})

test('the registered Atos provider preserves the current native roles and all source holds',async t=>{
 const result=await replay(t,undefined,{registered:true})
 assert.ifError(result.error)
 assert.deepEqual(result.jobs.map(job=>job.sourceNativeIdentity.routeID),fixture.expectedPositiveNativeRouteIDs)
 assert.equal(result.jobs.nativeCollectionEvidence.holds.length,2)
 assert.equal(result.jobs.nativeCollectionEvidence.sourceScopeComplete,false)
 assert.equal(result.jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
 assert.equal(result.calls.length,64)
})

const useOriginalSocialPreviewPacket=packet=>{
 const original=structuredClone(socialPreviewFixture.packet)
 Object.assign(packet,original,{body:Buffer.from(original.bodyBase64,'base64').toString('utf8')})
}

test('the complete genuine corporate social-preview variant preserves current native roles and holds',async t=>{
 const result=await replay(t,(packet,url)=>{if(url===profile.corporate)useOriginalSocialPreviewPacket(packet)})
 assert.ifError(result.error)
 assert.equal(result.mutations.length,2)
 assert.deepEqual(result.jobs.map(job=>job.sourceNativeIdentity.routeID),fixture.expectedPositiveNativeRouteIDs)
 assert.equal(result.jobs.nativeCollectionEvidence.openingCorporateAuthority.corporate.modelSHA256,'24bed5b7c1100986c0068673386dcf9a3f59350cee5840248004ccb020a27367')
 assert.deepEqual(result.jobs.nativeCollectionEvidence.openingCorporateAuthority,result.jobs.nativeCollectionEvidence.closingCorporateAuthority)
 assert.equal(result.jobs.nativeCollectionEvidence.holds.length,2)
 assert.equal(result.jobs.nativeCollectionEvidence.sourceScopeComplete,false)
 assert.equal(result.jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
 assert.equal(result.calls.length,64)
})

test('closing rejects a switch between individually reviewed whole corporate variants',async t=>{
 const result=await replay(t,(packet,url,index)=>{if(url===profile.corporate&&index===1)useOriginalSocialPreviewPacket(packet)})
 assert.equal(result.mutations.length,1)
 assert.equal(result.calls.filter(url=>url===profile.corporate).length,2)
 assert.equal(result.error?.message,'Atos current native: fresh current authored corporate recruitment authority changed')
 assert.equal(result.jobs,undefined)
})

test('the registered current rejection never invokes explicitly offered recovery transports',async t=>{
 let alternateAcquisitions=0
 const forbidden=async()=>{alternateAcquisitions++;throw Error('Unreviewed alternate acquisition is forbidden')}
 const recovery={fetchImpl:forbidden,fetchPage:forbidden,fetchJson:forbidden}
 const result=await replay(t,(packet,url)=>{if(url===profile.root)packet.headers.location='https://another.example/'},{
  registered:true,recoveryOptions:{softFailureRecovery:recovery,emptyOnlyRecovery:recovery},
 })
 assert.equal(getScraperCatalog().find(provider=>provider.source==='atos').authoritativeCurrentPublication,true)
 assert.match(result.error?.message??'',/native effective header\/navigation\/MIME\/CSP context changed/)
 assert.deepEqual(result.calls,[profile.root]);assert.equal(result.mutations.length,1)
 assert.equal(alternateAcquisitions,0)
})

for(const[name,mutate]of[
 ['an unknown redirect destination',packet=>{packet.headers.location='https://another.example/'}],
 ['an unreviewed redirect query',packet=>{packet.headers.location+='?unreviewed=1'}],
 ['a changed critical redirect header',packet=>{packet.headers['content-type']='application/json'}],
])test('the first root response rejects '+name+' before following it',async t=>{
 const result=await replay(t,(packet,url)=>{if(url===profile.root)mutate(packet)})
 assert.equal(result.mutations.length,1)
 assert.match(result.error?.message??'',/native effective header\/navigation\/MIME\/CSP context changed/)
 assert.deepEqual(result.calls,[profile.root])
})

test('closing cannot switch the selected current deployment back to the historical root route',async t=>{
 const old=JSON.parse(fs.readFileSync(new URL('./currentProfile20261115.json',import.meta.url)))
 const result=await replay(t,(packet,url,index)=>{if(url===profile.root&&index===1)packet.headers.location=old.corporate})
 assert.equal(result.mutations.length,1)
 assert.match(result.error?.message??'',/native effective header\/navigation\/MIME\/CSP context changed/)
 assert.equal(result.calls.filter(url=>url===profile.root).length,2)
 assert.ok(!result.calls.includes(old.corporate))
})

for(const name of['corporate','careers'])test('the current '+name+' declaration rejects newly authored hiring restrictions',async t=>{
 const result=await replay(t,(packet,url)=>{if(url===profile[name])packet.body=packet.body.replace('</body>','<p>Applications are restricted to residents of an unreviewed country.</p></body>')})
 assert.ok(result.mutations.length>0)
 assert.match(result.error?.message??'',/Atos current native/)
 assert.equal(result.calls.filter(url=>url===profile[name]).length,1)
})

test('the current careers declaration rejects a foreign canonical owner',async t=>{
 const result=await replay(t,(packet,url)=>{if(url===profile.careers)packet.body=packet.body.replace('rel="canonical" href="https://www.atos.ai/en/careers"','rel="canonical" href="https://another.example/en/careers"')})
 assert.ok(result.mutations.length>0)
 assert.match(result.error?.message??'',/current corporate canonical owner changed/)
})

for(const[name,mutate]of[
 ['a new native stylesheet declaration',packet=>{packet.body=packet.body.replace('e20a38ea-9fb4-4ea9-955a-a.css','unreviewed.css')}],
 ['a changed native corporate footer route',packet=>{packet.body=packet.body.replace('https://atos.ai/en/','https://another.example/en/')}],
])test('the current native board rejects '+name,async t=>{
 const result=await replay(t,(packet,url)=>{if(url===profile.board)mutate(packet)})
 assert.ok(result.mutations.length>0)
 assert.match(result.error?.message??'',/Atos current native/)
 assert.ok(!result.calls.includes(profile.optionsClientURL))
})

test('the current selected listing rejects an unknown executable program',async t=>{
 const result=await replay(t,(packet,url)=>{if(url===profile.selectedURL)packet.body=packet.body.replace('</head>','<script>window.unreviewedListingPolicy=true</script></head>')})
 assert.ok(result.mutations.length>0)
 assert.match(result.error?.message??'',/Atos current native/)
 assert.ok(!result.calls.includes(firstRole.url))
})

for(const[name,mutate]of[
 ['an unknown executable program',packet=>{packet.body=packet.body.replace('</head>','<script>window.unreviewedRolePolicy=true</script></head>')}],
 ['a changed own Apply route program',packet=>{packet.body=packet.body.replace(/(\bjobID\s*:\s*)1445634533\b/,(_match,prefix)=>prefix+'1445634534')}],
 ['a foreign canonical publisher',packet=>{packet.body=packet.body.replace('rel="canonical" href="https://jobs.atos.net/','rel="canonical" href="https://another.example/')}],
 ['a foreign structured work country',packet=>{packet.body=packet.body.replaceAll('Karnat, IN','Karnat, ID')}],
 ['a changed native hiring organization',packet=>{packet.body=packet.body.replace('content="Atos"','content="Another Employer"')}],
 ['a changed original publication date',packet=>{packet.body=packet.body.replaceAll('Sat Dec 05 02:01:00 UTC 2026','Fri Dec 04 02:01:00 UTC 2026')}],
 ['an executable criterion carrier',packet=>{packet.body=packet.body.replace('data-careersite-propertyid="description"','data-careersite-propertyid="description" onclick="unreviewed()"')}],
 ['newly authored application restrictions',packet=>prependCriterion(packet,'Applications are restricted to residents of an unreviewed country.')],
])test('a current native role rejects '+name,async t=>{
 const result=await replay(t,(packet,url)=>{if(url===firstRole.url)mutate(packet)})
 assert.ok(result.mutations.length>0,'The negative control must change the retained original response')
 assert.match(result.error?.message??'',/Atos current native/)
 assert.equal(result.calls.filter(url=>url===firstRole.url).length,1)
})

test('a complete neutral criterion change between opening and closing rejects the result',async t=>{
 const result=await replay(t,(packet,url,index)=>{
  if(url===firstRole.url&&index===1)prependCriterion(packet,'Additional technical review skills.')
 })
 assert.equal(result.mutations.length,1)
 assert.match(result.error?.message??'',/fresh current original full native closing changed/)
})

test('a changed full publication tuple stays held without borrowing a reviewed role contract',async t=>{
 const result=await replay(t,(packet,url)=>{if(url===profile.selectedURL)packet.body=packet.body.replaceAll('Dec 5, 2026','Dec 6, 2026')})
 assert.ifError(result.error);assert.equal(result.mutations.length,2)
 const changed=profile.rows.filter(row=>row.publishDate==='Dec 5, 2026')
 assert.ok(changed.some(row=>row.url===firstRole.url))
 const expected=fixture.expectedPositiveNativeRouteIDs.filter(id=>!changed.some(row=>row.routeID===id))
 assert.deepEqual(result.jobs.map(job=>job.sourceNativeIdentity.routeID),expected)
 assert.ok(!result.calls.includes(firstRole.url))
 assert.equal(result.jobs.nativeCollectionEvidence.holds.find(hold=>hold.url===firstRole.url).originalNativeRecord.nativeListingPublishDate,'Dec 6, 2026')
 assert.equal(result.jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})

test('an original publisher denial aborts the current role without retry or a closing pass',async t=>{
 const result=await replay(t,(packet,url)=>{if(url===firstRole.url)packet.status=403})
 assert.equal(result.mutations.length,1)
 assert.match(result.error?.message??'',/Atos current native/)
 assert.equal(result.calls.filter(url=>url===firstRole.url).length,1)
 assert.equal(result.calls.filter(url=>url===profile.root).length,1)
 assert.equal(result.error.abortRetries,true)
 assert.equal(result.error.lifecycleCleanupAllowed,false)
})

test('the current deployment rejects a historical filled shell for the same exact native row',async t=>{
 const historical=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-filled-20261116.json.gz',import.meta.url))))
 const target=profile.rows.find(row=>row.routeID==='1446494433')
 const original=historical.packets.find(packet=>packet.requestedURL===target.url)
 assert.ok(original,'The control must use a genuine historical original for the same exact current role URL')
 const body=Buffer.from(original.bodyBase64,'base64').toString('utf8')
 const oldRole=currentAtosRole(currentAtosDocument(body,{url:original.url,headers:original.headers}),original.url)
 assert.equal(oldRole.nativeObservationKind,'explicit-unavailable-without-JobPosting')
 const result=await replay(t,(packet,url)=>{if(url===target.url)Object.assign(packet,{
  status:original.status,url:original.url,headers:structuredClone(original.headers),body,
 })})
 assert.ok(result.mutations.length>0)
 assert.match(result.error?.message??'',/Atos current native: whole current authored publication\/control\/style context changed/)
})
