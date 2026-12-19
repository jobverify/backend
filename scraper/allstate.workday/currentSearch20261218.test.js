import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {extractSearchConfiguration,run,JOBS_SEARCH_URL} from './script.js'

const html=gunzipSync(readFileSync(new URL('./test-data/current-search-20261218.html.gz',import.meta.url))).toString()
test('Allstate current consent deployment still binds the declared external India feed',()=>{
 assert.deepEqual(extractSearchConfiguration(html),{apiBaseUrl:'https://jobsapi-internal.m-cloud.io/api/',organizationId:'2030',filters:['ats_portalid:Workday-MuleAPI-External','is_internal:allstate_careers'],limit:10})
})
test('Allstate current deployment rejects extra executable configuration and changed employer',()=>{
 for(const altered of [html.replace('</body>','<script>CWS.jobs.set_options({org_id:"9999"})</script></body>'),html.replace('"org":"2030"','"org":"9999"')]){
  assert.notEqual(altered,html)
  assert.throws(()=>extractSearchConfiguration(altered),/Allstate/)
 }
})

test('Allstate reviewed current search client reaches its declared public feed',async()=>{
 const previous=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-collection-20261206.json.gz',import.meta.url))))
 const client=gunzipSync(readFileSync(new URL('./test-data/current-jobs-client-20261218.js.gz',import.meta.url))).toString()
 const boundary=new Error('Declared public feed reached'),requests=[]
 const read=async url=>{
  requests.push(url)
  if(url===JOBS_SEARCH_URL)return html
  if(url.startsWith('https://jobsapi-internal.m-cloud.io/api/job?'))throw boundary
  if(url.includes('/cws.jobs.js?'))return client
  const packet=previous.packets.find(p=>p.url===url)
  assert.ok(packet,'Only declared clients requested')
  return Buffer.from(packet.bodyBase64,'base64').toString()
 }
 await assert.rejects(run({fetchText:read,fetchJsonpText:read}),error=>error===boundary)
 assert.equal(requests.length,5)
})
