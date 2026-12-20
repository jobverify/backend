import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const packets=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-proof-20261220.json.gz',import.meta.url)))).packets
const original=()=>packets.map(p=>({status:p.status,url:p.finalURL,html:Buffer.from(p.bodyBase64,'base64').toString('utf8')}))
const visibleVacancy='<article data-job-id="987654"><h2>Senior Software Engineer</h2><p>Hyderabad, India</p><a href="/careers/senior-software-engineer">View role</a></article>'
const recruitingFrame='<iframe title="Enmovil vacancies" src="https://www.enmovil.ai/careers/open-roles"></iframe>'
async function collect(addition){
 const pages=original();let calls=0
 for(const i of[2,4])pages[i].html=pages[i].html.replace('</main>',addition+'</main>')
 assert.equal(pages[2].html,pages[4].html)
 return run({fetchPage:async url=>{const p=pages[calls++];assert(p,'no extra source read');assert.equal(url,p.url);return p}})
}
for(const[name,addition]of[
 ['exact reviewed visible role card',visibleVacancy],
 ['exact reviewed declared recruiting frame',recruitingFrame],
 ['native role identity despite neutral link text',visibleVacancy.replace('View role','Read more')],
 ['role-detail link despite absence of a data-job-id',visibleVacancy.replace(' data-job-id="987654"','')],
 ['published frame route despite neutral title',recruitingFrame.replace('Enmovil vacancies','Enmovil')],
])test('configured empty is withheld for '+name,async()=>{
 await assert.rejects(collect(addition),error=>{
  assert.match(error.message,/unqualified native recruiting declaration/i)
  assert.equal(error.nativeCollectionEvidence.source,'enmovil')
  assert.equal(error.nativeCollectionEvidence.companyScopeComplete,false)
  assert.equal(error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
  assert.equal(error.nativeCollectionEvidence.pages.length,1)
  assert(error.nativeCollectionEvidence.pages[0].html.includes(addition))
  assert(error.nativeCollectionEvidence.unqualifiedRecruitingDeclarations.length>0)
  return true
 })
})
for(const[name,addition]of[
 ['genuine current empty',''],
 ['exact reviewed ordinary culture link','<p><a href="/about">Learn about our culture</a></p>'],
 ['ordinary culture article','<article><h2>Our team</h2><p>Hyderabad, India</p><a href="/about">Learn about our culture</a></article>'],
])test('configured empty still qualifies '+name,async()=>{
 const jobs=await collect(addition)
 assert.equal(readInventoryEvidence(jobs).status,'verified-empty')
 assert.equal(jobs.nativeCollectionEvidence.companyScopeComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})
