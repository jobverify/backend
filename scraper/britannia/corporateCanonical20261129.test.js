import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {hasOfficialCareersSignal,createBritanniaScraper,OFFICIAL_CAREERS_URL,BOARD_URL,NOAUTH_TOKEN_URL} from './script.js'

const current=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/corporate-canonical-20261129.json.gz',import.meta.url))))
const reviewed=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/deployment-20261128.json.gz',import.meta.url))))
const clean=current.originals.find(row=>row.name==='bare-canonical')
const tracked=current.originals.find(row=>row.name==='observed-tracking-canonical')
const suffix='?utm_source=chatgpt.com',canonical=OFFICIAL_CAREERS_URL+suffix
const changeCanonical=value=>tracked.body.replace('rel="canonical" href="'+canonical+'"','rel="canonical" href="'+value+'"')
const prefix=async corporate=>{
 const reads=[],stop=Error('Deliberate token-boundary test sentinel; no HTTP response synthesized')
 let error
 try{await createBritanniaScraper().run({requestIntervalMs:0,
  fetchText:async url=>{reads.push(url);const body=url===OFFICIAL_CAREERS_URL?corporate:url===BOARD_URL?reviewed.board.body:url===reviewed.client.url?reviewed.client.body:null;assert.equal(typeof body,'string','only retained publisher originals may be read');return body},
  fetchJson:async url=>{reads.push(url);assert.equal(url,NOAUTH_TOKEN_URL);throw stop},
 })}catch(failure){error=failure}
 return{reads,error,stop}
}

test('genuine current Britannia corporate originals differ only in the two observed tracking suffixes',()=>{
 for(const row of current.originals){assert.equal(row.status,200);assert.equal(row.url,OFFICIAL_CAREERS_URL);assert.equal(row.finalUrl,OFFICIAL_CAREERS_URL);assert.equal(Buffer.byteLength(row.body),row.bodyBytes);assert.equal(createHash('sha256').update(row.body).digest('hex'),row.bodySHA256)}
 assert.equal(tracked.body.split(suffix).length-1,2)
 assert.equal(tracked.body.replaceAll(suffix,''),clean.body)
 assert.equal(hasOfficialCareersSignal(clean.body),true)
})

test('Britannia accepts the exact currently observed same-page canonical tracking variant',()=>{
 assert.equal(hasOfficialCareersSignal(tracked.body),true)
})

test('current Britannia tracking canonical retains complete publisher/client qualification before native reads',async()=>{
 const result=await prefix(tracked.body)
 assert.equal(result.error,result.stop)
 assert.deepEqual(result.reads,[OFFICIAL_CAREERS_URL,BOARD_URL,reviewed.client.url,NOAUTH_TOKEN_URL])
})

for(const [name,url]of [
 ['foreign canonical host','https://unreviewed.invalid/careers'+suffix],
 ['different canonical path','https://www.britannia.co.in/about-us'+suffix],
 ['unreviewed canonical query',OFFICIAL_CAREERS_URL+'?utm_source=unreviewed'],
 ['additional canonical parameter',canonical+'&orgId=unreviewed'],
])test('Britannia rejects '+name+' before native reads',async()=>{
 const body=changeCanonical(url);assert.notEqual(body,tracked.body)
 const result=await prefix(body)
 assert.match(result.error.message,/official careers page no longer matches/)
 assert.deepEqual(result.reads,[OFFICIAL_CAREERS_URL])
})

test('Britannia rejects ambiguous corporate canonicals',()=>{
 const body=tracked.body.replace('</head>','<link rel="canonical" href="https://unreviewed.invalid/careers"/></head>')
 assert.notEqual(body,tracked.body)
 assert.equal(hasOfficialCareersSignal(body),false)
})

test('Britannia tracking variant cannot supply missing corporate title or heading',()=>{
 for(const text of ['Explore Britannia Careers: Exciting Job Opportunities Await','WE GROW WHEN OUR PEOPLE GROW']){
  const body=tracked.body.replace(text,'Unreviewed publisher');assert.notEqual(body,tracked.body)
  assert.equal(hasOfficialCareersSignal(body),false)
 }
})
