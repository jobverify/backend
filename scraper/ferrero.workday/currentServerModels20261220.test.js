import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readCountryForm,readIndiaListing,readFerreroRole,JOBS} from './nativeModels.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261220/current-http.json.gz',import.meta.url)))),page=p=>({status:p.status,url:p.finalURL,contentType:p.headers['content-type'],html:Buffer.from(p.bodyBase64,'base64').toString('utf8')}),form=readCountryForm(page(fixture.packets.find(p=>p.url===JOBS))),listing=readIndiaListing(page(fixture.packets.find(p=>p.url===form.indiaURL)),form),selected=listing.rows.filter(row=>fixture.packets.some(p=>p.url===row.url)),first=selected[0],original=page(fixture.packets.find(p=>p.url===first.url))
for(const row of selected)test('genuine current full server role retains original criteria/country/lifecycle '+row.id,()=>{
 const p=page(fixture.packets.find(p=>p.url===row.url)),model=readFerreroRole(p,row,fixture.observedAt)
 assert.equal(model.modelComplete,true);assert.equal(model.modelScope,'complete-server-published-role');assert.equal(model.externalClientRuntimeReviewed,false)
 assert.equal(model.id,row.id);assert.equal(model.country,'India');assert.equal(model.nativeCountry,'IN')
 assert.equal(model.criteriaText,model.schema.description);assert(model.criteriaText.length>150);assert(model.fullCriteriaHTML.length>150)
 assert.equal(model.originalRawHTML,p.html);assert.deepEqual(model.issues,['native-validThrough-is-past']);assert.equal(model.activeApplyVerified,false)
 assert(model.applicationProcess.text.includes('upload your CV'));assert(model.applicationProcess.html.includes('Our Application Process'));assert.equal(model.applicationProcess.applicationVisited,false)
})
test('unreviewed additional external display client does not disqualify complete native server data',()=>{
 const html=original.html.replace('</head>','<script src="/int/display/unknown-release.js"></script></head>'),model=readFerreroRole({...original,html},first,fixture.observedAt)
 assert.equal(model.modelComplete,true);assert.equal(model.externalClientRuntimeReviewed,false);assert(model.originalRawHTML.includes('/int/display/unknown-release.js'))
 assert.equal(model.criteriaText,model.schema.description);assert.deepEqual(model.issues,['native-validThrough-is-past'])
})
for(const[name,mutate]of[
 ['typed foreign country',s=>s.replace('"addressCountry": "IN"','"addressCountry": "US"')],
 ['foreign renderer edition',s=>s.replace('"countryCode":"int"','"countryCode":"US"')],
 ['hidden country metadata',s=>s.replace('</head>','<meta hidden name="country" content="US"></head>')],
 ['hidden employer authority',s=>s.replace('</head>','<link hidden itemprop="hiringOrganization" href="https://unrelated.invalid/"></head>')],
 ['hidden raw base',s=>s.replace('</head>','<base hidden href="https://unrelated.invalid/"></head>')],
 ['hidden mandatory prose outside own role',s=>s.replace('</head>','<div hidden>Additional mandatory security clearance.</div></head>')],
 ['additional inline authority program',s=>s.replace('</head>','<script>document.country="US"</script></head>')],
 ['hidden mandatory criteria',s=>s.replace('class="ac-panel"','class="ac-panel" hidden')],
 ['inline CSS hiding criteria',s=>s.replace('</head>','<style>.ac-panel{display:none!important}</style></head>')],
 ['additional criteria outside bound body',s=>s.replace('<div class="node__content">','<div class="node__content"><p>Additional mandatory security clearance.</p>')],
])test('current server qualification retains native authority hold: '+name,()=>{
 const html=mutate(original.html);assert.notEqual(html,original.html,name)
 assert.throws(()=>readFerreroRole({...original,html},first,fixture.observedAt))
})
test('own share node binding is relational and never substitutes native job identity',()=>{
 const d=readNativeDocument(original.html),settings=JSON.parse(d.nodes(n=>n.tag==='script'&&n.attrs['data-drupal-selector']==='drupal-settings-json')[0].raw),node=settings.path.currentPath.slice(5)
 const html=original.html.replaceAll(node,'90000001'),model=readFerreroRole({...original,html},first,fixture.observedAt)
 assert.notEqual(html,original.html);assert.equal(model.id,first.id);assert.equal(model.schema.title,first.title)
 const broken=original.html.replace('"currentPath":"node\\/'+node+'"','"currentPath":"node\\/90000001"')
 assert.notEqual(broken,original.html);assert.throws(()=>readFerreroRole({...original,html:broken},first,fixture.observedAt),/share-dialog|renderer/i)
})
