import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run,HOMEPAGE_URL,CAREERS_PAGE_URL,CAREERS_PORTAL_URL} from './script.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-challenge-20261129.json.gz',import.meta.url))))
const packet=fixture.packet,body=Buffer.from(packet.bodyBase64,'base64'),html=body.toString()
const urls=[HOMEPAGE_URL,CAREERS_PAGE_URL,CAREERS_PORTAL_URL]
const positive=[
 '<title>Accelerated Software &amp; Development Company | MulticoreWare</title><meta property="og:url" content="https://multicorewareinc.com/"><meta property="og:site_name" content="MulticoreWare"><a href="https://multicorewareinc.com/careers/">Careers</a>',
 '<title>Careers at MulticoreWare | Global Technology &amp; IT Jobs</title><meta property="og:url" content="https://multicorewareinc.com/careers/"><meta property="og:site_name" content="MulticoreWare"><script>rec_embed_js.load({page_name:"Careers",source:"CareerSite",site:"https://multicorewareinc.zohorecruit.in"})</script>',
 '<title>Careers at MulticoreWare Inc Pvt Ltd</title><meta property="og:url" content="https://multicorewareinc.zohorecruit.in/jobs/Careers"><meta property="og:site_name" content="MulticoreWare Pvt Ltd"><input id="pageJson"><input id="moduleMeta"><input id="jobs">',
]
const challengeError=(error,url,status)=>error?.code==='MULTICOREWARE_PUBLIC_CHALLENGE'&&error.requestedUrl===url&&error.status===status&&error.abortRetries===true&&error.softFailure===true&&error.failureKind==='public_access_denied'&&error.sourceScopeComplete===false&&error.lifecycleCleanupAllowed===false
test('Multicoreware current fixture retains the complete genuine200 captcha body with explicit redacted-header limits',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.challengeExecutedOrSubmitted,false);assert.equal(fixture.nativeInventoryRecovered,false)
 assert.equal(packet.status,200);assert.equal(packet.bodyBytes,1972);assert.equal(body.length,1972);assert.equal(createHash('sha256').update(body).digest('hex'),packet.bodySHA256)
 assert.equal(packet.bodySHA256,'4d5378500128feb8a20a90ef0e9bff90a61b6738bc06f9240a2b80e7dc88da01')
 assert.equal(packet.headerOriginalRetained,false);assert.equal(packet.rawHeadersBase64,null);assert.match(packet.headerRetentionLimitation,/not retained/)
})
test('Multicoreware exact default classifies the actual200 active captcha before any careers, native listing or verification request',async()=>{
 const original=globalThis.fetch,calls=[];let reads=0
 globalThis.fetch=async url=>{calls.push(url);return {ok:true,status:200,url:packet.finalUrl,headers:new Headers({'content-type':'text/html'}),text:async()=>{reads++;return html}}}
 try{await assert.rejects(run(),error=>challengeError(error,HOMEPAGE_URL,200))}finally{globalThis.fetch=original}
 assert.deepEqual(calls,[HOMEPAGE_URL]);assert.equal(reads,1)
})
for(const stage of [0,1,2])test('Multicoreware metadata-free active captcha at stage'+stage+' stays terminal with unknown HTTP status',async()=>{
 const calls=[];let api=0
 await assert.rejects(run({fetchText:async url=>{calls.push(url);const index=urls.indexOf(url);assert.ok(index>=0&&index<=stage);return index===stage?html:positive[index]},fetchJson:async()=>{api++;return {code:'success',data:[]}}}),error=>challengeError(error,urls[stage],null))
 assert.deepEqual(calls,urls.slice(0,stage+1));assert.equal(api,0)
})
test('Multicoreware inactive captcha text and absent native challenge form retain the original identity failure',async()=>{
 for(const text of ['<title>Unqualified current page</title><template>'+html+'</template>','<title>Bot Verification</title><p>Unreviewed text without form/widget</p>']){
  let calls=0
  await assert.rejects(run({fetchText:async()=>{calls++;return text}}),error=>error?.code!=='MULTICOREWARE_PUBLIC_CHALLENGE'&&/verified official Multicoreware homepage/.test(error.message))
  assert.equal(calls,1)
 }
})
test('Multicoreware changed or hidden verification controls cannot borrow the known current captcha contract',async()=>{
 for(const text of [html.replace('method="POST"','method="GET"'),html.replace('action="/.lsrecap/recaptcha?"','action="https://foreign.invalid/verify"'),html.replace('<altcha-widget','<altcha-widget hidden')]){
  assert.notEqual(text,html)
  await assert.rejects(run({fetchText:async()=>text}),error=>error?.code!=='MULTICOREWARE_PUBLIC_CHALLENGE'&&/verified official Multicoreware homepage/.test(error.message))
 }
})
for(const cleanup of ['resolve','reject','hang'])test('Multicoreware known403 preserves metadata before unread body and bounded '+cleanup+' disposal',{timeout:5000},async()=>{
 const original=globalThis.fetch,calls=[];let cancelled=0,reads=0
 globalThis.fetch=async url=>{calls.push(url);return {ok:false,status:403,url:'https://foreign.invalid/blocked',body:{cancel:()=>{cancelled++;if(cleanup==='reject')return Promise.reject(Error('Cleanup replacement'));if(cleanup==='hang')return new Promise(()=>{});return Promise.resolve()}},text:async()=>{reads++;throw Error('Unread denial body')}}}
 try{await assert.rejects(run(),error=>error?.code==='MULTICOREWARE_PUBLIC_HTTP'&&error.status===403&&error.abortRetries===true&&error.lifecycleCleanupAllowed===false)}finally{globalThis.fetch=original}
 assert.deepEqual(calls,[HOMEPAGE_URL]);assert.equal(cancelled,1);assert.equal(reads,0)
})
