import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {HOMEPAGE_URL,CAREERS_URL} from './script.js'
const packets=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-documents-20261219.json.gz',import.meta.url)))).packets
function transport(t,transform=(_url,body)=>body){const calls=[];t.mock.method(globalThis,'fetch',async(url,init)=>{calls.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');const packet=packets.find(packet=>packet.url===url);assert.ok(packet,'No undeclared recovery read');return Object.defineProperty(new Response(transform(url,Buffer.from(packet.bodyBase64,'base64').toString()),{status:200,headers:packet.headers}),'url',{value:url})});return calls}
test('actual registered default preserves current audit and forbids generic empty recovery',async t=>{
 const calls=transport(t),provider=getScraperCatalog().find(row=>row.source==='kaizeninstitute'),jobs=await createCatalogScraper(provider).run()
 assert.deepEqual(calls,[HOMEPAGE_URL,CAREERS_URL,HOMEPAGE_URL,CAREERS_URL]);assert.ok(jobs.nativeCollectionEvidence);assert.equal(Object.hasOwn(jobs,'emptyOnlyRecruitmentRecovery'),false);assert.equal(provider.authoritativeCurrentPublication,true);assert.equal(jobs.nativeCollectionEvidence.vacancyInventoryCount,null);assert.equal(assessSoftFailureAcquisition(provider,jobs).runnerOutcome.success,false)
})
test('actual default identity rejection stops without generic recovery',async t=>{
 const calls=transport(t,(_url,body)=>body.replace('Operational Excellence and Lean Consulting | KAIZEN™ India','Unreviewed title')),provider=getScraperCatalog().find(row=>row.source==='kaizeninstitute')
 await assert.rejects(createCatalogScraper(provider).run(),error=>/identity|homepage/i.test(error.message)&&!Object.hasOwn(error,'softFailureRecruitmentRecovery'));assert.deepEqual(calls,[HOMEPAGE_URL])
})
test('explicit nested recovery cannot replace current held evidence',async t=>{
 const calls=transport(t),provider=getScraperCatalog().find(row=>row.source==='kaizeninstitute');let recovery=0
 const denied=async()=>{recovery++;throw Error('Current source owns its evidence')},jobs=await createCatalogScraper(provider).run({softFailureRecovery:{fetchImpl:denied},emptyOnlyRecovery:{fetchImpl:denied}})
 assert.equal(recovery,0);assert.equal(calls.length,4);assert.equal(Object.hasOwn(jobs,'emptyOnlyRecruitmentRecovery'),false);assert.equal(jobs.nativeCollectionEvidence.browserQualified,false)
})
test('default current streaming response cannot silently select the legacy parser',async t=>{
 const legacyHome=fs.readFileSync(new URL('../../scraper-support/tests/fixtures/kaizeninstitute/homepage.html',import.meta.url),'utf8'),legacyCareers=fs.readFileSync(new URL('../../scraper-support/tests/fixtures/kaizeninstitute/careers-in.html',import.meta.url),'utf8'),calls=transport(t,url=>url===HOMEPAGE_URL?legacyHome:legacyCareers),provider=getScraperCatalog().find(row=>row.source==='kaizeninstitute')
 await assert.rejects(createCatalogScraper(provider).run(),/identity|homepage/i);assert.deepEqual(calls,[HOMEPAGE_URL])
})
