import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {fetchAptechPage} from './currentCollection20261206.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/native-current-20261218.json.gz',import.meta.url))))
const provider=getScraperCatalog().find(row=>row.source==='aptech')
const inventoryURL='https://api.aptech-worldwide.com/careers/getlist'
const originals=fixture.packets.filter(p=>p.requestedUrl===inventoryURL).map(p=>JSON.parse(Buffer.from(p.bodyBase64,'base64')))
test('registered current Aptech reconciles all eight full roles with the independent 21-response stream',async()=>{
 let index=0,audit
 const fetchPage=async(url)=>{
  const p=fixture.packets[index++];assert.ok(p,'No extra request');assert.equal(url,p.requestedUrl)
  const body=Buffer.from(p.bodyBase64,'base64');assert.equal(createHash('sha256').update(body).digest('hex'),p.bodySha256)
  return{status:p.status,url:p.responseUrl,headers:p.headers,html:body.toString('utf8')}
 }
 const jobs=await createCatalogScraper(provider).run({fetchPage,now:()=>fixture.capturedAt,onAudit:value=>{audit=value}})
 assert.equal(index,21);assert.equal(index,fixture.packets.length);assert.equal(jobs.length,8)
 assert.equal(originals.length,3)
 assert.deepEqual(audit.opening,originals[0]);assert.deepEqual(audit.closing,originals[1]);assert.deepEqual(audit.finalInventory,originals[2])
 for(const[index,job]of jobs.entries()){
  assert.deepEqual(job.sourceNativeRole,originals[0].Careers[index])
  assert.equal(job.country,'India');assert.equal(job.sourceDetailComplete,true)
  assert.equal(job.sourcePostingDate,job.sourceNativeRole.publish_date)
  assert.equal(job.postingDate,job.sourceNativeRole.publish_date.slice(0,10))
  assert.equal(job.sourceCountryEvidence.countryInferredFromCity,true)
  assert.equal(job.jobDescription,job.sourceDescription)
  assert.equal(job.applyUrl,'mailto:careers@aptech.co.in?subject='+encodeURIComponent('Ref: Application for '+job.title))
 }
 assert.equal(audit.closingInventoryMatches,true);assert.equal(audit.finalInventoryReadAfterDetails,true)
 assert.equal(audit.sourceDeclaredBoardScopeComplete,true);assert.equal(audit.sourceCompanyWideScopeComplete,false)
 assert.deepEqual(audit.failures,[]);assert.equal(readInventoryEvidence(jobs).listingComplete,true)
})

for(const status of [401,403,429,451])for(const disposal of ['throws','rejects','never settles'])test('known '+status+' is preserved when body disposal '+disposal,async t=>{
 let calls=0,cancels=0,readers=0
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  calls++;assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit')
  return{url,status,headers:new Headers(),body:{
   getReader(){readers++;throw Error('Rejected response body must not be read')},
   cancel(){cancels++;if(disposal==='throws')throw Error('Disposal unavailable');if(disposal==='rejects')return Promise.reject(Error('Disposal unavailable'));return new Promise(()=>{})},
  }}
 })
 let timer
 try{
  const result=await Promise.race([fetchAptechPage('https://www.aptech-worldwide.com/').then(()=>({returned:true}),error=>({error})),new Promise(resolve=>{timer=setTimeout(()=>resolve({stalled:true}),500)})])
  assert.equal(result.stalled,undefined,'Known status must not wait for body disposal')
  assert.equal(result.error?.status,status);assert.equal(result.error?.abortRetries,true)
  assert.equal(calls,1);assert.equal(cancels,1);assert.equal(readers,0)
 }finally{clearTimeout(timer)}
})
