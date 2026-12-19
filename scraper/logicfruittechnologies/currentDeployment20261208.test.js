import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {HOME,MAIN,OLD_MAIN,LIST,current,historical,derivedTransport} from './deploymentFixture20261208.js'

const clock='2026-12-07T23:15:38.917Z'
const execute=(transport,options={})=>run({fetchImpl:transport.fetchImpl,now:clock,...options})

test('current deployment entity provenance cannot certify the historical roles used by derived regression transport',()=>{
  assert.equal(current.synthetic,false);assert.equal(current.validCurrentCheck,false)
  assert.equal(current.registeredCurrentVacancyRun,false);assert.equal(current.publisherProgramsExecuted,false)
  assert.equal(current.responses.length,2)
  for(const row of current.responses) {
    const bytes=Buffer.from(row.bodyBase64,'base64')
    assert.equal(bytes.length,row.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha256)
    assert.deepEqual(Object.keys(row.headers),['content-type'])
  }
})

test('derived current deployment runs the unchanged historical nine-role contract with complete raw models and scope holds',async()=>{
  const transport=derivedTransport(),jobs=await execute(transport)
  assert.equal(jobs.length,9);assert.ok(jobs.every(row=>row.country==='India'&&row.sourceDetailComplete))
  const audit=jobs.nativeCollectionEvidence
  assert.equal(audit.observedNativeBoardTotal,9);assert.equal(audit.wholeObservedNativeBoardClosingReconciled,true)
  assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
  assert.equal(audit.companyScopeComplete,false);assert.equal(audit.companyIndiaZeroProven,false)
  assert.equal(audit.activeApplyVerified,false);assert.equal(audit.applicationInteractions,0)
  assert.equal(audit.nativeOpeningAuthority.homepageSHA256,'fa522c944ce251ecef91a0312a43cc47112a1c015363ec356aecb3efbd152cf4')
  assert.equal(audit.nativeOpeningAuthority.client.sha256,'30ac528375a9f7003c32e5c737e94a9c2fc146f2425ff18b7cd2e98f88aa2c71')
  assert.deepEqual(audit.nativeOpeningAuthority,audit.nativeClosingAuthority)
  for(const row of audit.observations)assert.deepEqual(row.ownOpeningModel,row.ownClosingModel)
  assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
  assert.equal(transport.calls.includes(OLD_MAIN),false)
})

test('current shell cannot authorize a historical client served under the newly declared module URL',async()=>{
  const old=historical.find(row=>row.requestedUrl===OLD_MAIN)
  const transport=derivedTransport({change:(row,url)=>{if(url===MAIN)row.body=Buffer.from(old.bodyBase64,'base64').toString('utf8')}})
  await assert.rejects(execute(transport),/Whole reviewed current public client changed/)
  assert.equal(transport.calls.length,2)
})

test('an undeclared deployment name cannot reach any module or vacancy endpoint',async()=>{
  const transport=derivedTransport({change:(row,url)=>{if(url===HOME)row.body=row.body.replace('index-CfBqCJ9S.js','index-unreviewed.js')}})
  await assert.rejects(execute(transport),/root\/module|HTML identity|deployment/i)
  assert.equal(transport.calls.length,1)
})

test('a complete current programme byte change rejects before native inventory acquisition',async()=>{
  const transport=derivedTransport({change:(row,url)=>{if(url===MAIN)row.body+='\n/* unreviewed complete entity */'}})
  await assert.rejects(execute(transport),/Whole reviewed current public client changed/)
  assert.equal(transport.calls.length,2)
})

test('a fully supported historical closing deployment cannot replace the current opening cohort',async()=>{
  const transport=derivedTransport({historicalClosing:true})
  await assert.rejects(execute(transport),/Opening\/closing whole native employer\/client\/inventory changed/)
  assert.equal(transport.calls.includes(OLD_MAIN),true)
})

test('an arbitrary current role error page cannot qualify as the declared active SPA shell',async()=>{
  const transport=derivedTransport({change:(row,url)=>{if(url.startsWith(HOME+'jobs-current-opening/')&&url!==HOME+'jobs-current-opening/')row.body='<html><body>Not found</body></html>'}})
  await assert.rejects(execute(transport),/exact reviewed active SPA shell/)
  assert.ok(transport.calls.includes(MAIN))
})

test('a current authored stylesheet change cannot silently hide the application',async()=>{
  const transport=derivedTransport({change:(row,url)=>{if(url.endsWith('index-Beph4yMq.css'))row.body+='\n.job-apply-form{display:none!important}'}})
  await assert.rejects(execute(transport),/whole authored or font stylesheet changed/)
  assert.ok(transport.calls.includes(MAIN))
})

test('current module-bound caller cancellation retains the exact frozen owner reason',async()=>{
  const caller=new AbortController(),reason=Object.freeze({opaque:'current-module-caller'})
  const transport=derivedTransport({change:(_row,url)=>{if(url===MAIN)caller.abort(reason)}})
  await assert.rejects(execute(transport,{signal:caller.signal}),error=>error===reason)
  assert.equal(transport.calls.length,2)
})

for(const [label,alter,match] of [
  ['unknown country',row=>({...row,location:'Remote'}),/whole native location is unqualified/],
  ['contradictory criteria country',row=>({...row,qualifications:row.qualifications+'\nWork Country: Canada.'}),/criteria country contradicts native location/],
])test('current deployment retains the '+label+' qualification hold',async()=>{
  const transport=derivedTransport({change:(row,url)=>{
    if(url===LIST) {const value=JSON.parse(row.body);value.data[0]=alter(value.data[0]);row.body=JSON.stringify(value)}
    else if(url.startsWith('https://api.logic-fruit.com/api/jobs/')) {const value=JSON.parse(row.body);const first=JSON.parse(Buffer.from(historical.find(row=>row.requestedUrl===LIST).bodyBase64,'base64')).data[0];if(value.data.id===first.id)value.data=alter(value.data);row.body=JSON.stringify(value)}
  }})
  await assert.rejects(execute(transport),match)
})

test('closing current programme drift rejects with every original opening model still held',async()=>{
  let reads=0
  const transport=derivedTransport({change:(row,url)=>{if(url===MAIN&&++reads===2)row.body+='\n/* closing drift */'}})
  await assert.rejects(execute(transport),/Whole reviewed current public client changed/)
  assert.equal(reads,2)
})
