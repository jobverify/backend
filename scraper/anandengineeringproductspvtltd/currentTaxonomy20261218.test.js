import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readHome,readListing,readRoleDeclaration} from './currentDeclarations.js'
import {readRole,mapRole} from './currentModels.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-taxonomy-prefix-20261218.json.gz',import.meta.url))))
const text=url=>Buffer.from(fixture.packets.find(p=>p.requestedUrl===url).bodyBase64,'base64').toString('utf8')
const org=readHome(text('https://anandengg.in/')).organization
const card=readListing(text('https://anandengg.in/open-positions/'),'https://anandengg.in/open-positions/',1,org).cards[0]
const html=text(card.url),raw=text('https://anandengg.in/wp-json/wp/v2/job-opening/'+card.postID)
test('genuine new native taxonomy metadata is retained without a country or complete-criteria claim',()=>{
 const declaration=readRoleDeclaration(html,card,org),model=readRole(html,raw,card,org)
 assert.equal(declaration.jsonURL,'https://anandengg.in/wp-json/wp/v2/job-opening/991698')
 assert.deepEqual(model.nativeCMSRecord.department,[100]);assert.deepEqual(model.nativeCMSRecord.experience,[53]);assert.deepEqual(model.nativeCMSRecord.location,[83])
 assert.deepEqual(model.nativeTaxonomyAssignments,{department:{ids:[100],classNames:['department-finance']},experience:{ids:[53],classNames:['experience-5-8']},location:{ids:[83],classNames:['location-unit-1']}})
 const job=mapRole(card,model,model,'2026-12-18T20:31:39.803Z')
 assert.equal(job.country,null);assert.equal(job.location,null);assert.equal(job.sourceDetailComplete,false);assert.equal(job.lifecycleCleanupAllowed,false)
 assert.equal(job.nativeSourceRecord.nativeRoleScopeTree.attrs.class.includes('location-unit-1'),true)
 assert.match(job.sourceDescription,/Checking of daily invoice postings/)
})
for(const [name,mutate]of[
 ['unknown added root class',s=>s.replace('hentry department-finance','hentry unreviewed-hidden-class department-finance')],
 ['changed native location class',s=>s.replace('hentry department-finance experience-5-8 location-unit-1','hentry department-finance experience-5-8 location-unit-j')],
 ['changed outside-column content',s=>s.replace('Apply Now','Unreviewed eligibility')],
])test('whole original role context still rejects '+name,()=>{const changed=mutate(html);assert.notEqual(changed,html);assert.throws(()=>readRole(changed,raw,card,org),/Anand|native|template|taxonomy/)})
for(const [name,mutate]of[
 ['partial taxonomy fields',c=>{delete c.location}],
 ['invalid term identifier',c=>{c.location=[-1]}],
 ['duplicate term identifiers',c=>{c.location=[83,83]}],
 ['term count mismatch',c=>{c.location=[83,84]}],
 ['class association mismatch',c=>{c.class_list[c.class_list.indexOf('location-unit-1')]='location-unit-j'}],
 ['new unreviewed metadata',c=>{c.workplaceCountry='India'}],
])test('native taxonomy assignments reject '+name,()=>{const cms=JSON.parse(raw);mutate(cms);assert.throws(()=>readRole(html,JSON.stringify(cms),card,org),/Anand|native|CMS|taxonomy/)})
test('unreviewed taxonomy cannot be admitted by changing both the card and native class',()=>{
 const altered=structuredClone(card);altered.listingTree.attrs.class=altered.listingTree.attrs.class.replace('department-finance','department-unreviewed')
 assert.throws(()=>readRole(html.replaceAll('department-finance','department-unreviewed'),raw.replaceAll('department-finance','department-unreviewed'),altered,org),/taxonomy|native/)
})
