import test from 'node:test'
import assert from 'node:assert/strict'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {CAREERS_URL} from './script.js'

test('registered current role-card rejection cannot be replaced by generic acquisition',async t=>{
  const controller=new AbortController(),requests=[]
  const html='<title>Join - Brainstorm Force</title><link rel="canonical" href="'+CAREERS_URL+'"><h1>Let\'s Build the Future of Digital Business Together</h1><h2>Work Remotely From Anywhere</h2>'
    +'<style>#hidden-india-title{display:none!important}</style><div class="role-card"><p id="hidden-india-title" style="color:#000f32">Current Role</p><p>Build products.</p><p>Remote (India)</p><p>Full-time</p><a href="'+CAREERS_URL+'current-role/" aria-label="Apply Now">Apply Now</a></div>'
  t.mock.method(globalThis,'fetch',async url=>{
    requests.push(String(url))
    if(requests.length>1){controller.abort(0);throw 0}
    assert.equal(url,CAREERS_URL)
    return Object.defineProperty(new Response(html,{status:200,headers:{'content-type':'text/html'}}),'url',{value:url})
  })
  let error,returned=false
  try{await createCatalogScraper(getScraperCatalog().find(row=>row.source==='brainstormforce')).run({signal:controller.signal});returned=true}catch(value){error=value}
  t.diagnostic(JSON.stringify({requests,returned,error:error?.message??error}))
  assert.equal(returned,false);assert.deepEqual(requests,[CAREERS_URL]);assert.match(error.message,/role-card contract/)
})
