import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readCurrentIqviaListing,runCurrentIqvia} from './currentNative.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-declarations-20261206.json.gz',import.meta.url))))
const listing=fixture.responses[0],client=fixture.responses[1]
const html=Buffer.from(listing.rawBodyBase64,'base64').toString('utf8'),program=Buffer.from(client.rawBodyBase64,'base64').toString('utf8')

test('IQVIA current declared JobCard module preserves all 3591 native instances and its reviewed route client',()=>{
 assert.equal(createHash('sha256').update(program).digest('hex'),client.sha256)
 const current=readCurrentIqviaListing(html)
 assert.equal(current.rows.length,3591);assert.equal(current.rows.filter(row=>row.job_location.address.country==='India').length,40)
 assert.equal(current.routeClient,client.url);assert.equal(current.routeClientSha256,client.sha256)
})

test('IQVIA cannot replace its current native route client with an unreviewed executable',()=>{
 const changed=html.replaceAll(new URL(client.url).pathname,new URL(client.url).pathname.replace('b5eb14b8e234e7a3','unreviewed'))
 assert.notEqual(changed,html);assert.throws(()=>readCurrentIqviaListing(changed),/route client identity/)
})

test('IQVIA rejects ambiguous simultaneous reviewed route clients',()=>{
 const changed=html.replace('</head>','<script src="/_next/static/chunks/6245-24d5a5525a17fb26.js"></script></head>')
 assert.throws(()=>readCurrentIqviaListing(changed),/route client identity/)
})

test('IQVIA validates the complete current route programme before requesting any native detail',async()=>{
 const opening=readCurrentIqviaListing(html),calls=[]
 await assert.rejects(runCurrentIqvia({opening,signal:new AbortController().signal,normalize:()=>assert.fail('No detail may be normalized'),read:async url=>{
  calls.push(url);assert.equal(url,client.url)
  return program.replaceAll('href:"/jobs/".concat(a.instance_id)','href:"/other/".concat(a.instance_id)')
 }}),/route client program changed/)
 assert.deepEqual(calls,[client.url])
})
