import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {BOARD,collectionListing,collectionRole} from './collectionFacts20261206.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {isCompleteScraperAttempt} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/collection-20261206.json.gz',import.meta.url))))
const INDIA_ROLE='https://www.island.io/positions/position-1d_c58'
const NOW='2026-12-06T06:00:00.000Z'
const body=url=>Buffer.from(fixture.packets.find(p=>p.url===url).bodyBase64,'base64').toString('utf8')
const board=body(BOARD),listing=collectionListing(board)
const ownRole=(change=html=>html,location='India')=>{
 const row=collectionListing(board.replaceAll('Florida',location)).published.find(r=>r.url===INDIA_ROLE)
 return collectionRole(change(body(INDIA_ROLE).replaceAll('Florida',location)),row,NOW)
}
const appendCriteria=(html,text)=>{
 const doc=readNativeDocument(html,{sourceRanges:true}),block=doc.nodes(n=>(n.attrs.class??'').split(/\s+/).includes('w-richtext'))[0]
 assert.ok(block);return html.slice(0,block.sourceOpenEnd)+'<p>'+text+'</p>'+html.slice(block.sourceOpenEnd)
}
const india=(result)=>{result.body=result.body.replaceAll('Florida','India')}
const cardAttribute=(html,attribute)=>{
 const doc=readNativeDocument(html,{sourceRanges:true}),card=doc.nodes(n=>n.tag==='a'&&n.attrs.href==='/positions/position-1d_c58')[0]
 assert.ok(card);return html.slice(0,card.sourceOpenEnd-1)+' '+attribute+html.slice(card.sourceOpenEnd-1)
}
// All source bodies are genuine. Repeated rounds and mutations are simulated.
const transport=(mutate=()=>{})=>{
 const calls=[],counts=new Map()
 return{calls,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  calls.push(url);const count=(counts.get(url)??0)+1;counts.set(url,count)
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const p=fixture.packets.find(p=>p.url===url);assert.ok(p,'Only declared own public documents: '+url)
  const result={body:Buffer.from(p.bodyBase64,'base64').toString('utf8'),status:p.status,headers:p.headers}
  mutate({url,count,result})
  return Object.defineProperties(new Response(result.body,{status:result.status,headers:result.headers}),{url:{value:url},redirected:{value:false}})
 }}
}
test('default collector verifies all 43 current foreign roles and returns a complete zero-India inventory',async()=>{
 const io=transport(),jobs=await run(io),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,0);assert.equal(audit.observedListingCount,43)
 assert.equal(audit.qualifiedPublishedRoles.length,43)
 assert.ok(audit.qualifiedPublishedRoles.every(r=>r.geography.includesIndia===false&&r.fullCriteria.length>500))
 assert.equal(audit.closingInventoryAfterDetails,true);assert.equal(audit.finalNativeInventoryMatch,true)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(readInventoryEvidence(jobs).reportedTotal,43);assert.equal(readInventoryEvidence(jobs).indiaFacetCount,0)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(io.calls.at(-1),'https://www.island.io/careers')
 assert.equal(io.calls.length,92)
 const emea=audit.qualifiedPublishedRoles.find(r=>r.location==='EMEA - Remote; Reading, UK')
 assert.equal(emea.geography.country,null);assert.equal(emea.geography.includesIndia,false)
 assert.deepEqual(emea.geography.nativeRegions,['EMEA'])
 assert.deepEqual(emea.geography.nativeNamedCountries,['United Kingdom'])
 const dallas=audit.qualifiedPublishedRoles.find(r=>r.location==='Dallas HQ')
 assert.equal(dallas.geography.country,'United States');assert.equal(dallas.nativeCountry,null)
 assert.equal(dallas.geography.inferred,true)
})
test('a newly published India role is collected through the same complete native path',async()=>{
 const jobs=await run(transport(({result})=>india(result)))
 assert.equal(jobs.length,1);assert.equal(jobs[0].country,'India');assert.equal(jobs[0].sourceDetailComplete,true)
 assert.equal(jobs[0].jobId,'1D.C58');assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})
test('an explicitly unavailable closing role is never returned as an active India job',async()=>{
 const jobs=await run(transport(({url,count,result})=>{india(result);if(url===INDIA_ROLE&&count===2){result.status=404;result.body='Not found'}}))
 assert.equal(jobs.length,0);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('a closing-only publication prohibition in the final census removes the affected India role',async()=>{
 const jobs=await run(transport(({url,count,result})=>{india(result);if(url.endsWith('/careers')&&count===3)result.body=cardAttribute(result.body,'data-is-published="false"')}))
 assert.equal(jobs.length,0);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('unknown APAC and generic remote locations cannot silently qualify as India or foreign',()=>{
 for(const location of ['APAC','Remote','Unmapped office'])assert.throws(()=>ownRole(undefined,location),/unknown native workplace/)
 const role=ownRole(html=>appendCriteria(html,'This role will be remotely based in India.'),'APAC - Remote')
 assert.equal(role.geography.includesIndia,true);assert.equal(role.geography.nativeCountry,'India')
})

test('job-owned workplace contradictions and worldwide alternatives retain a coverage hold',()=>{
 for(const statement of ['This role is based in Canada.','The position is located in the United States.','This job may be performed anywhere in the world.'])
  assert.throws(()=>ownRole(html=>appendCriteria(html,statement)),/workplace/)
 const row=listing.published.find(r=>r.url===INDIA_ROLE)
 assert.throws(()=>collectionRole(appendCriteria(body(INDIA_ROLE),'This role will be remotely based in India.'),row,NOW),/workplace conflicts/)
})

test('native role country, employer, expiry and publication fields are authoritative',()=>{
 for(const [field,reason]of [
  ['data-country="US"',/country contradiction/],['data-employer="Other company"',/employer contradiction/],
  ['data-valid-through="2026-01-01"',/expired/],['data-date-posted="2099-01-01"',/future/],
  ['data-is-published="false"',/publication disabled/],
 ])assert.throws(()=>ownRole(html=>html.replace('<main ',`<main ${field} `)),reason)
 const role=ownRole(html=>html.replace('<main ','<main data-country="IN" data-date-posted="2026-12-01" '))
 assert.deepEqual(role.nativeDeclaredCountries,['India']);assert.equal(role.dates.publications[0].calendarDate,'2026-12-01')
})

test('labelled CMS employer and publication fields are not ignored',()=>{
 assert.throws(()=>ownRole(html=>html.replace('</main>','<p data-cms-field="employer">Other company</p></main>')),/employer contradiction/)
 assert.throws(()=>ownRole(html=>html.replace('</main>','<p data-cms-field="is-published">false</p></main>')),/publication disabled/)
})

test('missing criteria and explicit vacancy closure are not treated as qualified inventory',()=>{
 assert.throws(()=>ownRole(html=>html.replaceAll('w-richtext','missing-criteria')),/criteria missing/)
 assert.throws(()=>ownRole(html=>appendCriteria(html,'This position is no longer accepting applications.')),/unavailable/)
})

test('own canonical identity and declared application position/account must match',()=>{
 assert.throws(()=>ownRole(html=>html.replace('rel="canonical"','rel="alternate"')),/canonical/)
 assert.throws(()=>ownRole(html=>html.replace('data-position-uid="1D.C58"','data-position-uid="XX.XXX"')),/position identity/)
 assert.throws(()=>ownRole(html=>html.replace('09.00A','99.XXX')),/employer account/)
 const row=listing.published.find(r=>r.source==='greenhouse'),html=body(row.url)
 assert.throws(()=>collectionRole(html.replaceAll('for=island','for=other'),row,NOW))
})

test('dynamic Comeet configuration cannot borrow an earlier literal employer declaration',()=>{
 assert.throws(()=>ownRole(html=>html.replace('COMEET.init({','COMEET.init({...otherAccount,')),/literal Comeet/)
})

test('unreviewed active criteria outside the primary rich-text block are held with complete evidence',()=>{
 const statement='Additional requirement: availability for the listed on-site working hours.'
 assert.throws(()=>ownRole(html=>html.replace('</main>','<p>'+statement+'</p></main>')),error=>
  error.nativeCriteriaEvidence.fullCriteria.includes(statement)&&error.nativeCriteriaEvidence.fullCriteria.length>1000&&error.nativeCriteriaEvidence.sourceDetailComplete===false)
})

test('native merge program tolerates comments but requires review when collection semantics change',()=>{
 const d=readNativeDocument(board),program=d.nodes(n=>n.tag==='script'&&!n.attrs.src&&n.raw?.includes('[data-jobs-raw]')&&n.raw.includes('jobs-accordion'))[0]
 assert.ok(program)
 assert.equal(collectionListing(board.replace(program.raw,program.raw+'\n/* review-only comment */')).published.length,43)
 assert.throws(()=>collectionListing(board.replace(program.raw,program.raw+'\nfetch("https://example.invalid/more-jobs");')),/contract changed/)
 const ranged=readNativeDocument(board,{sourceRanges:true}),main=ranged.nodes(n=>(n.attrs.class??'').split(/\s+/).includes('main-wrapper'))[0]
 assert.ok(main)
 const paged=board.slice(0,main.sourceOpenEnd)+'<a rel="next" href="?page=2">Next page</a>'+board.slice(main.sourceOpenEnd)
 assert.throws(()=>collectionListing(paged),/pages advertised/)
})

test('native cross-source duplicate rules prefer Comeet while preserving same-source vacancies',()=>{
 const spark=listing.records.filter(r=>r.source==='spark'&&r.displayLocation==='Dallas')
 const greenhouse=listing.records.find(r=>r.source==='greenhouse'&&r.displayLocation==='Dallas')
 assert.ok(spark.length>=2&&greenhouse)
 const cross=collectionListing(board.replaceAll(greenhouse.title,spark[0].title))
 assert.equal(cross.records.length,43);assert.equal(cross.published.length,42)
 assert.equal(cross.suppressed.length,1);assert.equal(cross.suppressed[0].url,greenhouse.url)
 const same=collectionListing(board.replaceAll(spark[1].title,spark[0].title))
 assert.equal(same.records.length,43);assert.equal(same.published.length,43);assert.equal(same.suppressed.length,0)
})

test('final census date facts are applied to the emitted role and changes prohibit complete status',async()=>{
 const jobs=await run({...transport(({url,count,result})=>{
  india(result)
  if(url===BOARD&&count===3)result.body=cardAttribute(result.body,'data-date-posted="2026-12-01"')
 }),now:NOW})
 assert.equal(jobs.length,1);assert.equal(jobs[0].postingDate.slice(0,10),'2026-12-01')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(jobs.nativeCollectionEvidence.coverageReasons.includes('native listing membership or card facts changed'))
})

test('unreviewed closing criteria retain the current description as held evidence and prevent cleanup',async()=>{
 const requirement='Additional requirement: be available during the published office hours.'
 const jobs=await run(transport(({url,count,result})=>{
  india(result);if(url===INDIA_ROLE&&count===2)result.body=appendCriteria(result.body,requirement)
 }))
 assert.equal(jobs.length,0)
 const held=jobs.nativeCollectionEvidence.held.find(h=>h.url===INDIA_ROLE&&h.phase==='closing')
 assert.ok(held.nativeCriteriaEvidence.fullCriteria.includes(requirement))
 assert.equal(held.nativeCriteriaEvidence.application.nativeId,'1D.C58')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(jobs.nativeCollectionEvidence.closingFullDetailsMatch,false)
})

test('unknown current workplace retains a partial result instead of a false verified zero',async()=>{
 const jobs=await run(transport(({result})=>{result.body=result.body.replaceAll('Florida','APAC')}))
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.qualifiedPublishedRoles.length,42)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(jobs.nativeCollectionEvidence.held.some(h=>h.reason.includes('unknown native workplace')))
})

test('caller cap zero never erases the known India inventory or permits cleanup',async()=>{
 const jobs=await run({...transport(({result})=>india(result)),maxJobs:0})
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.qualifiedIndiaJobs,1)
 assert.equal(jobs.nativeCollectionEvidence.observedListingCount,43)
 assert.ok(jobs.nativeCollectionEvidence.coverageReasons.includes('caller-job-limit'))
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('access denial terminates at its first response and never becomes verified empty',async()=>{
 for(const status of [403,429]){
  const io=transport(({url,result})=>{if(url===BOARD){result.status=status;result.body='Unavailable'}})
  await assert.rejects(run(io),error=>error.status===status&&error.abortRetries===true)
  assert.deepEqual(io.calls,['https://www.island.io/',BOARD])
 }
})

test('pre-cancelled caller performs no reads',async()=>{
 const io=transport(),reason=Error('caller cancelled')
 await assert.rejects(run({...io,signal:AbortSignal.abort(reason)}),error=>error===reason)
 assert.equal(io.calls.length,0)
})

test('registered provider retains current complete evidence and caller truncation holds',async()=>{
 const provider=getScraperCatalog().find(p=>p.source==='island');assert.ok(provider)
 const scraper=createCatalogScraper(provider),jobs=await scraper.run(transport())
 assert.equal(jobs.nativeCollectionEvidence.qualifiedPublishedRoles.length,43)
 assert.equal(isCompleteScraperAttempt(assessSoftFailureAcquisition(provider,jobs).runnerOutcome),true)
 const capped=await scraper.run({...transport(({result})=>india(result)),maxJobs:0})
 assert.equal(isCompleteScraperAttempt(assessSoftFailureAcquisition(provider,capped).runnerOutcome),false)
 assert.equal(sourceLifecycleCleanupForbidden(capped),true)
})
