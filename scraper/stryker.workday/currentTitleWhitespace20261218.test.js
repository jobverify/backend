import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readCurrentListing,readCurrentRole} from './currentNative20261120.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-research-20261120.json.gz',import.meta.url))))
const packet=fixture.responses.find(p=>p.researchName==='stryker-india-query')
const html=Buffer.from(packet.bodyBase64,'base64').toString()
const url='https://careers.stryker.com/jobs?filter%5Bcountry%5D%5B0%5D=India'
const title='Analyst- Field Asset Management',authored='Analyst-  Field Asset Management'

test('Stryker treats collapsed HTML title whitespace as the same native title and preserves authored spacing',()=>{
 const changed=html.replaceAll(title,authored)
 assert.notEqual(changed,html)
 const listing=readCurrentListing(changed,url)
 assert.equal(listing.rows.length,10)
 assert.equal(listing.rows[0].title,authored)
 assert.equal(listing.rows[0].record.title,authored)
})

test('Stryker still rejects different words between visible and native titles',()=>{
 const changed=html.replace('>'+title+'</a>','>Different role</a>')
 assert.notEqual(changed,html)
 assert.throws(()=>readCurrentListing(changed,url),/SSR role\/title differs/)
})

test('Stryker retains a native detail whose heading collapses the same authored title spacing',()=>{
 const row=readCurrentListing(html,url).rows[0]
 const role=Buffer.from(fixture.responses.find(p=>p.researchName==='stryker-current-role-0').bodyBase64,'base64').toString()
 row.title=authored;row.record.title=authored
 const job=readCurrentRole(role.replaceAll(title,authored),row,fixture.observedAt)
 assert.equal(job.title,authored)
 assert.equal(job.sourceNativeRoleRecord.title,authored)
})
