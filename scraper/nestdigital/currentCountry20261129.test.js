import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {createNestDigitalScraper,CAREERS_URL,CONFIG_URL,FILTER_PARAMS_URL,buildJobsApiUrl,buildJobDetailUrl} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'

const originals=JSON.parse(gunzipSync(readFileSync(new URL('./test-inputs/current-country-20261129.json.gz',import.meta.url))))
const html=url=>Buffer.from(originals.find(p=>p.url===url).bodyBase64,'base64').toString()
const model=url=>JSON.parse(html(url))
const genuineDetail=model(buildJobDetailUrl(2815))
const genuineHit=model(buildJobsApiUrl()).results.hits.find(hit=>hit._source.job===2815)
// A controlled one-record test view of complete original entities; this is not
// a claim that the genuine106-record current listing contains only one role.
function controls(change=()=>{}){
 const detail=structuredClone(genuineDetail),hit=structuredClone(genuineHit)
 change(detail,hit)
 return {detail,options:{
  fetchText:async url=>{assert.equal(url,CAREERS_URL);return html(url)},
  fetchJson:async url=>{
   if(url===CONFIG_URL||url===FILTER_PARAMS_URL)return model(url)
   if(url===buildJobsApiUrl())return {status:1,errors:'',results:{total:{value:1,relation:'eq'},hits:[hit]}}
   assert.equal(url,buildJobDetailUrl(2815));return detail
  },
 }}
}
const run=async change=>{const c=controls(change);return {jobs:await createNestDigitalScraper().run(c.options),detail:c.detail}}

test('complete original entities retain exact body hashes and native null country',()=>{
 for(const p of originals){const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(bytes.length,p.bodyBytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.bodySHA256)}
 assert.equal(genuineDetail.results.location[0].country_code,null)
})

test('a native city with null country is retained without assigning India',async()=>{
 const {jobs,detail}=await run()
 assert.equal(jobs.length,1)
 assert.equal(jobs[0].country,null)
 assert.equal(jobs[0].location,'Bangalore-Karnataka')
 assert.equal(jobs[0].sourceCountryScopeUnresolved,true)
 assert.deepEqual(jobs[0].sourceNativeRecord,detail.results)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
})

test('remote or absent native locations cannot become India',async()=>{
 for(const location of [[{city:'Remote',country_code:null}],[]]){
  const {jobs}=await run((d,h)=>{d.results.location=location;h._source.location=location.length?'Remote':null})
  assert.equal(jobs[0].country,null)
  assert.equal(jobs[0].sourceCountryScopeUnresolved,true)
  assert.ok(!String(jobs[0].location).includes('India'))
 }
})

test('an explicit native IN code qualifies India in a synthetic country-code control',async()=>{
 const {jobs}=await run(d=>{d.results.location[0].country_code='IN'})
 assert.equal(jobs[0].country,'India')
 assert.equal(jobs[0].sourceCountryScopeUnresolved,false)
 assert.match(jobs[0].location,/India$/)
})

test('plain country-only native India labels do not become a city or duplicate country',async()=>{
 for(const city of ['India','Pan India']){
  const {jobs}=await run(d=>{d.results.location=[{city,country_code:null}]})
  assert.equal(jobs[0].country,'India')
  assert.equal(jobs[0].location,'India')
  assert.equal(jobs[0].city,null)
 }
})

test('markup, arrays and malformed native code tokens cannot manufacture India',async()=>{
 for(const value of ['<b>IN</b>',['IN'],{value:'IN'},'IN,US']){
  const {jobs}=await run(d=>{d.results.location[0].country_code=value})
  assert.equal(jobs[0].country,null)
  assert.equal(jobs[0].sourceCountryScopeUnresolved,true)
 }
 const {jobs}=await run(d=>{d.results.location=[{city:'<script>India</script>',country_code:null}]})
 assert.equal(jobs[0].country,null)
})

test('a native foreign country code remains foreign despite an Indian city name in the listing',async()=>{
 const {jobs}=await run(d=>{d.results.location=[{city:'New York',country_code:'US'}]})
 assert.equal(jobs[0].country,'US')
 assert.equal(jobs[0].location,'New York')
 assert.ok(!jobs[0].location.includes('India'))
})

test('an unrelated detail record cannot lend its country to the requested role',async()=>{
 for(const change of [d=>{d.results.id=2814},d=>{d.results.title='Unrelated native role'},d=>{d.status=0}]){
  const c=controls(change)
  await assert.rejects(createNestDigitalScraper().run(c.options),/detail.*(?:identity|status)|native.*detail/i)
 }
})

test('real catalog decoration and runner assessment preserve unresolved country and disable cleanup',async()=>{
 const c=controls(),provider=getScraperCatalog().find(p=>p.source==='nestdigital')
 const jobs=await createCatalogScraper(provider).run({...c.options,softFailureRecovery:false})
 assert.equal(jobs[0].country,null)
 assert.equal(jobs[0].sourceCountryScopeUnresolved,true)
 const assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(assessment.indiaJobs,0)
 assert.equal(assessment.eligibleJobs,0)
 assert.equal(assessment.cleanupOptions.replaceExisting,false)
 assert.equal(assessment.inventoryEvidence.listingComplete,false)
})

test('caller cancellation keeps its exact reason when the audit observer throws or rejects',async()=>{
 for(const asyncObserver of [false,true]){
  const c=controls(),controller=new AbortController()
  const reason=new Error('caller cancelled during audit'),observerError=new Error('observer failed')
  const observe=()=>{controller.abort(reason);throw observerError}
  c.options.signal=controller.signal
  c.options.onNativeAudit=asyncObserver?async()=>observe():observe
  await assert.rejects(createNestDigitalScraper().run(c.options),error=>error===reason)
 }
})

test('an audit observer error keeps its identity when the caller is not cancelled',async()=>{
 const c=controls(),reason=new Error('audit observer failed without cancellation')
 c.options.onNativeAudit=async()=>{throw reason}
 await assert.rejects(createNestDigitalScraper().run(c.options),error=>error===reason)
})
