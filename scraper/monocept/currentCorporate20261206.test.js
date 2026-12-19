import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {corporateContract,CAREER_PAGE_URL,BOARD_URL} from './nativeContract.js'
import {run} from './script.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-inputs/current-corporate-20261206.json.gz',import.meta.url))))
const body=row=>Buffer.from(row.rawBodyBase64,'base64').toString('utf8')
const html=body(fixture.responses.find(row=>row.url===CAREER_PAGE_URL))
const styles=fixture.responses.filter(row=>row.url!==CAREER_PAGE_URL),css=styles.map(body).join('\n')
const replay=change=>{
 const calls=[]
 return {calls,fetchImpl:async(url,init)=>{
  calls.push(url);assert.equal(init.method??'GET','GET')
  if(url===BOARD_URL)throw Error('Verified corporate handoff reached native board')
  const row=fixture.responses.find(row=>row.url===url)
  assert.ok(row,'Uncaptured network forbidden: '+url)
  const response=new Response(change?.(body(row),url)??body(row),{status:row.status,headers:row.headers})
  Object.defineProperty(response,'url',{value:row.finalUrl})
  return response
 }}
}

test('current Webflow inactive-lightbox pointer rule preserves the visible Monocept delegation',()=>{
 const contract=corporateContract(html,css)
 assert.ok(contract.hiringLinks.includes(BOARD_URL))
 assert.deepEqual(contract.styles,fixture.styles)
 assert.ok(css.includes('.w-lightbox-inactive:hover{opacity:0;pointer-events:none'))
})

test('production acquisition validates both current CSS responses before proceeding to the native board',async()=>{
 const io=replay()
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/Verified corporate handoff reached native board/)
 for(const row of styles)assert.equal(io.calls.filter(url=>url===row.url).length,1)
})

test('unknown CSS bytes cannot establish the current corporate handoff',async()=>{
 const io=replay((value,url)=>url===styles[1].url?value+'\n.fda-button.careers{display:none}':value)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/unreviewed current corporate CSS bytes/)
 assert.equal(io.calls.includes(BOARD_URL),false)
})

test('current hidden handoff and unreviewed stylesheet URL remain rejected',()=>{
 const hidden=html.replaceAll('href="'+BOARD_URL+'"','hidden href="'+BOARD_URL+'"')
 assert.notEqual(hidden,html)
 assert.throws(()=>corporateContract(hidden,css),/visible official careers delegation/)
 const changed=html.replaceAll('shared.44c2a7700.min.css','shared.unreviewed.min.css')
 assert.notEqual(changed,html)
 assert.throws(()=>corporateContract(changed,css),/stylesheet visibility/)
})
