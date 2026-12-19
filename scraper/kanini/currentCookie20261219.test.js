import assert from'node:assert/strict'
import test from'node:test'
import{readFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
import{corporate}from'./currentModels20261117.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-deployment-20261219.json.gz',import.meta.url)))),proof=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/cookie-programs-20261219.json.gz',import.meta.url)))),profile=JSON.parse(readFileSync(new URL('./currentProfile20261117.json',import.meta.url)))
for(const packet of fixture.packets)test('KANINI exact current paired cookie revision retains the complete program graph '+packet.url,()=>{
 const entry=profile.corporate.find(e=>e.url===packet.url),index=profile.corporate.indexOf(entry)
 assert.ok(corporate(Buffer.from(packet.bodyBase64,'base64').toString(),entry,[profile.primaryTitle,profile.careersTitle,profile.listingTitle][index]))
})
test('KANINI current cookie query variants retain both complete previously reviewed script bodies',()=>{
 for(const start of [0,2]){assert.equal(proof[start].status,200);assert.equal(proof[start+1].status,200);assert.equal(proof[start].sha256,proof[start+1].sha256);assert.equal(proof[start].bodyBase64,proof[start+1].bodyBase64)}
})
for(const [label,edit]of [['mixed versions',html=>html.replace('cookie-law-info-public.js?ver=3.6.0','cookie-law-info-public.js?ver=3.5.10')],['unknown version',html=>html.replaceAll('?ver=3.6.0','?ver=3.6.1')],['extra attributes',html=>html.replace('cookie-law-info-public.js?ver=3.6.0"','cookie-law-info-public.js?ver=3.6.0" defer')]])test('KANINI current cookie cohort rejects '+label,()=>{
 const packet=fixture.packets[0],html=Buffer.from(packet.bodyBase64,'base64').toString();assert.notEqual(edit(html),html)
 assert.throws(()=>corporate(edit(html),profile.corporate[0],profile.primaryTitle),/program attributes/)
})

test('KANINI current listing metadata cannot admit an unreviewed featured image or program change',()=>{
 const packet=fixture.packets.find(p=>p.url==='https://kanini.com/careers/open-positions/'),html=Buffer.from(packet.bodyBase64,'base64').toString()
 const altered=html.replace('KANINI-LOGO--1024x576.png','unreviewed.png');assert.notEqual(altered,html)
 assert.throws(()=>corporate(altered,profile.corporate[2],profile.listingTitle),/whole current program changed/)
})
