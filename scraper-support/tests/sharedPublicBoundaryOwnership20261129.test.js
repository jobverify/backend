import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as turn} from 'node:timers/promises'
import {createLegacySkyscannerScraper} from '../../scraper/skyscanner/script.js'
import {createCanvaScraper} from '../../scraper/canva/script.js'
import {createAtherEnergyScraper} from '../../scraper/atherenergy/script.js'
import {createBnppScraper} from '../../scraper/bnpparibas/script.js'
import {createAvasoftScraper} from '../../scraper/avasoft/script.js'
import {createAurobindoPharmaScraper} from '../../scraper/aurobindopharma/script.js'
import {createByjusScraper} from '../../scraper/byjus/script.js'
import {createAffordmedScraper} from '../../scraper/affordmed/script.js'
import {getScraperCatalog,createCatalogScraper} from '../providers/index.js'
import {runPublicCollection} from '../../scraper/skyscanner/publicBoundary.js'
import {withCurrentPublicProbe} from '../../scraper/aurobindopharma/publicProbe.js'

const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done});return{promise,resolve}}
const rejected=async promise=>{try{return{rejected:false,value:await promise}}catch(error){return{rejected:true,error}}}
const factories=[['skyscanner',createLegacySkyscannerScraper],['canva',createCanvaScraper],['atherenergy',createAtherEnergyScraper],['bnpparibas',createBnppScraper],['avasoft',createAvasoftScraper],['aurobindopharma',createAurobindoPharmaScraper],['byjus',createByjusScraper],['affordmed',createAffordmedScraper]]
for(const[source,factory]of factories)for(const registered of(source==='skyscanner'?[false]:[false,true]))for(const[status,header]of[[200,'cf-mitigated'],[200,'x-amzn-waf-action'],[202,'x-amzn-waf-action'],[503,'cf-mitigated']])test(source+' '+(registered?'registered':'native')+(source==='skyscanner'?' legacy':'')+' public boundary retains '+header+' HTTP'+status+' typed denial',async()=>{
 let calls=0,reads=0,cancels=0,requested,audits=0
 const runner=registered?createCatalogScraper(getScraperCatalog().find(row=>row.source===source)):factory()
 const result=await rejected(runner.run({onAudit:()=>{audits++},fetchImpl:async(url,init)=>{
  calls++;requested=url;assert.equal(init.method,'GET');assert.equal(init.redirect,'manual')
  return{url,status,headers:new Headers({'content-type':'image/png',[header]:' CHALLENGE ','retry-after':'11'}),body:{cancel(){cancels++;return Promise.reject(Error('ignored body cleanup rejection'))}},text(){reads++;throw Error('Denied entity must remain unread')},arrayBuffer(){reads++;throw Error('Denied entity must remain unread')}}
 }}))
 assert.equal(result.rejected,true);const error=result.error
 assert.equal(error?.status,status);assert.equal(error?.httpStatus,status);assert.equal(error?.accessChallenge,true);assert.equal(error?.failureKind,source==='skyscanner'?'public_access_denied':'blocked_or_access_denied');assert.equal(error?.abortRetries,true);assert.equal(error?.softFailure,true);assert.equal(error?.upstreamOutage,true);assert.equal(error?.lifecycleCleanupAllowed,false);assert.equal(error?.sourceScopeComplete,false);assert.equal(error?.requestedUrl,requested)
 if(source==='avasoft'||source==='aurobindopharma'||source==='byjus'||source==='affordmed')assert.equal(error?.responseUrl,requested)
 if(status===503)assert.equal(error?.retryDelayMs,11000)
 assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1);assert.equal(audits,0);await turn()
})

for(const family of['collection','probe'])for(const sourceDeadline of[false,true])test(family+' disposes a late unread fetch Response after '+(sourceDeadline?'source':'request')+' deadline',async()=>{
 const url='https://declared-public-careers.example.test/careers',started=deferred(),deliver=deferred();let calls=0,cancels=0,reads=0
 const fetchImpl=async()=>{calls++;started.resolve();return deliver.promise}
 const options={fetchImpl,collectionTimeoutMs:sourceDeadline?100:5000,requestTimeoutMs:sourceDeadline?30000:100}
 const work=family==='collection'?runPublicCollection('canva',options,io=>io.fetchPage(url,fetchImpl)):withCurrentPublicProbe('aurobindopharma',options,io=>io.read(url))
 const pending=rejected(work);await started.promise;const result=await pending;assert.equal(result.rejected,true);assert.equal(result.error?.name,'TimeoutError')
 deliver.resolve({url,status:200,headers:new Headers({'content-type':'text/html'}),body:{cancel(){cancels++}},text(){reads++;return'late'},arrayBuffer(){reads++;return Buffer.from('late')}})
 await turn();await turn();assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})

import {buildHttpError} from '../utils/fetch.js'

for(const registered of[false,true])for(const[status,header]of[[200,'cf-mitigated'],[200,'x-amzn-waf-action'],[202,'x-amzn-waf-action'],[503,'cf-mitigated']])test('Ather '+(registered?'registered':'native')+' wrapper retains already-typed '+header+' HTTP'+status+' independent of header admission',async()=>{
 let calls=0,primary
 const runner=registered?createCatalogScraper(getScraperCatalog().find(row=>row.source==='atherenergy')):createAtherEnergyScraper()
 let caught
 try{await runner.run({fetchImpl:async url=>{calls++;primary=buildHttpError({url,status,headers:new Headers({[header]:'challenge','retry-after':'12'})},url);throw primary}})}catch(error){caught=error}
 assert.equal(calls,1);assert.equal(caught?.cause,primary)
 for(const key of['status','httpStatus','accessChallenge','requestedUrl','responseUrl','abortRetries','softFailure','upstreamOutage','failureKind','lifecycleCleanupAllowed','sourceScopeComplete'])assert.equal(caught?.[key],primary[key],key)
 if(status===503)assert.equal(caught?.retryDelayMs,12000)
})
