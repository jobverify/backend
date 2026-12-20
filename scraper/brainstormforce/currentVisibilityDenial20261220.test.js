import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {extractCareersListings,run,CAREERS_URL} from './script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
const packet=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-careers-20261220.json.gz',import.meta.url)))),genuine=Buffer.from(packet.bodyBase64,'base64').toString('utf8')

test('a stylesheet-hidden title in the original current document is not a visible role',()=>{
  const document=readNativeDocument(genuine,{sourceRanges:true}),title=document.nodes(node=>node.tag==='p'&&document.text(node)==='WordPress Video Educator').find(node=>/color\s*:\s*#000f32/i.test(node.attrs.style??''))
  assert(title?.sourceStart>0)
  const html=(genuine.slice(0,title.sourceStart+2)+' id="independent-hidden-title"'+genuine.slice(title.sourceStart+2)).replace('</head>','<style>#independent-hidden-title{display:none!important}</style></head>')
  assert.deepEqual(extractCareersListings(html),[])
})
test('stylesheet-hidden India title cannot cause a detail request or an emitted India job',async()=>{
  const html='<title>Join - Brainstorm Force</title><link rel="canonical" href="'+CAREERS_URL+'"><h1>Let\'s Build the Future of Digital Business Together</h1><h2>Work Remotely From Anywhere</h2>'
    +'<style>#hidden-india-title{display:none!important}</style><div class="role-card"><p id="hidden-india-title" style="color:#000f32">Current Role</p><p>Build products.</p><p>Remote (India)</p><p>Full-time</p><a href="'+CAREERS_URL+'current-role/" aria-label="Apply Now">Apply Now</a></div>'
  const requests=[]
  await assert.rejects(run({fetchPage:async url=>{requests.push(url);return{url,html:url===CAREERS_URL?html:'<h1>Current Role</h1><h2>Job Summary</h2><h3>About the Role</h3><a href="https://forms.brainstormforce.com/apply/" aria-label="Apply Now">Apply Now</a>'}}}),/role-card contract/)
  assert.deepEqual(requests,[CAREERS_URL])
})

const denied=(url,cancel,onReader)=>{
  const response=Object.defineProperty(new Response(new ReadableStream({cancel},{highWaterMark:0}),{status:403,headers:{'content-type':'text/html'}}),'url',{value:url})
  response.body.getReader=onReader
  return response
}
const scaledTimeout=t=>{const timeout=AbortSignal.timeout.bind(AbortSignal);t.mock.method(AbortSignal,'timeout',milliseconds=>{assert.equal(milliseconds,15000);return timeout(25)})}
test('timely denied headers survive stalled body disposal and remain unread',async t=>{
  scaledTimeout(t);let calls=0,readers=0,cancels=0
  // Construct the response before the deliberately shortened request deadline.
  // Lazy platform initialization is test setup, not delayed HTTP headers.
  const response=denied(CAREERS_URL,()=>{cancels++;return new Promise(()=>{})},()=>{readers++;throw Error('Denied body must stay unread')})
  t.mock.method(globalThis,'fetch',async url=>{calls++;assert.equal(url,CAREERS_URL);return response})
  await assert.rejects(run(),error=>error.httpStatus===403&&error.failureKind==='blocked_or_access_denied')
  assert.equal(calls,1);assert.equal(readers,0);assert.equal(cancels,1)
})
test('headers arriving after the local request timeout do not become a timely denied status',async t=>{
  scaledTimeout(t);let calls=0,readers=0,cancels=0
  t.mock.method(globalThis,'fetch',async url=>{calls++;const start=performance.now();while(performance.now()-start<60){/* Simulate headers delayed past the native deadline. */}return denied(url,()=>{cancels++;return new Promise(()=>{})},()=>{readers++;throw Error('Denied body must stay unread')})})
  await assert.rejects(run(),error=>error.name==='TimeoutError')
  assert.equal(calls,1);assert.equal(readers,0);assert.equal(cancels,1)
})
test('caller cancellation during denied-body cleanup retains the exact caller reason',async t=>{
  for(const reason of [Object.freeze({cancelled:true}),null,0]){
    const controller=new AbortController();let calls=0,readers=0,cancels=0
    t.mock.method(globalThis,'fetch',async url=>{calls++;return denied(url,()=>{cancels++;controller.abort(reason)},()=>{readers++;throw Error('Denied body must stay unread')})})
    let error,returned=false
    try{await run({signal:controller.signal});returned=true}catch(value){error=value}
    assert.equal(returned,false);assert.equal(error,reason);assert.equal(calls,1);assert.equal(readers,0);assert.equal(cancels,1);t.mock.restoreAll()
  }
})

test('caller cancellation while headers await deadline delivery owns cleanup without an unhandled rejection',async t=>{
  const controller=new AbortController();let cancels=0
  const response=denied(CAREERS_URL,()=>{cancels++},()=>{throw Error('Denied body must stay unread')})
  t.mock.method(globalThis,'fetch',async()=>{setTimeout(()=>controller.abort(0),0);return response})
  let thrown=false
  try{await run({signal:controller.signal})}catch(error){thrown=true;assert.equal(error,0)}
  assert.equal(thrown,true)
  await new Promise(resolve=>setTimeout(resolve,40))
  assert.equal(cancels,1)
})
