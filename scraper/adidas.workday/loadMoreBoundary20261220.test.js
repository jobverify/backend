import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readListing,CAREERS,JOBS,INDIA} from './nativeModels.js'
import {run} from './script.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/load-more-boundary-20261220.json.gz',import.meta.url))))
const original=fixture.packets.find(p=>p.requestedURL===INDIA).bodyText
const grid=original.match(/<ul\b[^>]*id="jobs"[^>]*>[\s\S]*?<\/ul>/)?.[0]
assert.ok(grid,'captured native listing grid')
const cards=[...grid.matchAll(/<li\b[^>]*class="job-list__job"[^>]*>[\s\S]*?<\/li>/g)].map(m=>m[0])
assert.equal(cards.length,20)
const count=value=>original.replace('data-count-to="20"',`data-count-to="${value}"`)
const hidden=html=>html.replace(/(id="search-result__load-more"[^>]*class=")([^"]*)"/,'$1$2 is-invisible"')
const fewer=html=>html.replace(cards.at(-1),'')

test('Adidas preserves the original current 20-row boundary response without altering its visible button',()=>{
 for(const p of fixture.packets){assert.equal(p.status,200);assert.equal(p.replayed,false);assert.equal(createHash('sha256').update(p.bodyText).digest('hex'),p.bodySHA256)}
 const listing=readListing(original)
 assert.equal(listing.observedCount,20);assert.equal(listing.rows.length,20)
 assert.equal(new Set(listing.rows.map(row=>row.sourceUrl)).size,20)
 assert.equal(listing.observedCountIsCompanyTotal,false)
})

test('Adidas 19-row initial page requires the declared hidden button',()=>{
 const nineteen=fewer(count(19))
 assert.equal(readListing(hidden(nineteen)).rows.length,19)
 assert.throws(()=>readListing(nineteen),/load more state contradicts count/)
})

test('Adidas preserves acceptance of a hidden button once all 20 declared rows are present',()=>{
 const listing=readListing(hidden(original))
 assert.equal(listing.observedCount,20);assert.equal(listing.rows.length,20)
})

test('Adidas 21-result first page retains its visible button and 20-row page bound',()=>{
 assert.equal(readListing(count(21)).observedCount,21)
 assert.throws(()=>readListing(hidden(count(21))),/load more state contradicts count/)
})

test('Adidas zero counts, short pages and duplicate identities cannot establish inventory',()=>{
 assert.throws(()=>readListing(count(0)),/row\/count\/offset mismatch/)
 const empty=cards.reduce((html,card)=>html.replace(card,''),count(0))
 assert.throws(()=>readListing(empty),/row\/page bound/)
 assert.throws(()=>readListing(fewer(original)),/row\/count\/offset mismatch/)
 assert.throws(()=>readListing(original.replace(cards[1],cards[0])),/duplicate canonical native role identity/)
 assert.throws(()=>readListing(original,{offset:20}),/row\/count\/offset mismatch/)
})

test('Adidas reads a declared role after 20 rows without requesting a spurious next page',async()=>{
 const requests=[]
 await assert.rejects(run({minIntervalMs:0,fetchImpl:async url=>{
  requests.push(url)
  const packet=fixture.packets.find(p=>p.requestedURL===url)
  const response=packet?new Response(packet.bodyText,{status:packet.status,headers:packet.headers}):new Response('Unavailable',{status:503,headers:{'content-type':'text/html'}})
  return Object.defineProperty(response,'url',{value:packet?.finalURL??url})
 }}),error=>{
  assert.equal(error.status,503)
  assert.match(error.message,/Adidas native HTTP 503/)
  return true
 })
 assert.deepEqual(requests.slice(0,4),[CAREERS,JOBS,fixture.packets[2].requestedURL,INDIA])
 assert.equal(requests.length,5)
 assert.equal(requests[4],'https://jobs.adidas-group.com/job/Bangalore-Retail-Associate-KA/1467767933/?feedId=301201&utm_source=j2w')
 assert.ok(requests.every(url=>!url.includes('offset=')))
})
