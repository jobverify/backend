import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {hasOfficialHomepageSignal,hasOfficialCareersPageSignal,hasVerifiedEmptyCareersState,pageExposesPublicJobListings} from './script.js'

const packets=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-public-20261220.json.gz',import.meta.url)))).packets
const html=url=>Buffer.from(packets.find(p=>p.url===url).bodyBase64,'base64').toString('utf8')
const home=html('https://www.enmovil.ai/'),careers=html('https://www.enmovil.ai/careers')

test('genuine current Enmovil planning-platform homepage retains employer identity after title change',()=>{
 assert.equal(hasOfficialHomepageSignal(home),true)
})
test('genuine current careers retains the authored explicit empty state and general-interest email',()=>{
 assert.equal(hasOfficialCareersPageSignal(careers),true)
 assert.equal(hasVerifiedEmptyCareersState(careers),true)
 assert.equal(pageExposesPublicJobListings(careers),false)
 assert.match(careers,/mailto:careers@enmovil\.ai\?subject=Careers%20at%20Enmovil/)
})
for(const[description,mutate]of[
 ['unknown platform title',s=>s.replaceAll('AI Supply Chain Planning &amp; Logistics Platform | Enmovil','Unreviewed Planning Platform | Enmovil').replaceAll('AI Supply Chain Planning & Logistics Platform | Enmovil','Unreviewed Planning Platform | Enmovil')],
 ['removed CADDIE identity',s=>s.replace(/CADDIE/g,'UNKNOWN')],
 ['removed ERP identity',s=>s.replace(/erp/gi,'unknown')],
 ['removed TMS identity',s=>s.replace(/tms/gi,'unknown')],
 ['removed demo identity',s=>s.replace(/book a demo/gi,'Unreviewed Action')],
])test('current title admission preserves existing fail-closed '+description,()=>{
 assert.notEqual(mutate(home),home)
 assert.equal(hasOfficialHomepageSignal(mutate(home)),false)
})
