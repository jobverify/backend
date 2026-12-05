import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {runSolugenixNative} from './currentNative20261119.js'
const current=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-program-20261129.json.gz',import.meta.url))))
const historical=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-20261119.json.gz',import.meta.url))))
const program='https://jobsapi.ceipal.com/APISource/v2/js/app.min.js'
const bytes=p=>Buffer.from(p.bodyBase64,'base64'),sha=b=>createHash('sha256').update(b).digest('hex')
const text=p=>bytes(p).toString('utf8')
function headers(packet){let result=new Headers();for(const line of Buffer.from(packet.rawHeadersBase64,'base64').toString('latin1').split(/\r?\n/)){if(line.startsWith('HTTP/'))result=new Headers();else{const at=line.indexOf(':');if(at>0)result.append(line.slice(0,at),line.slice(at+1).trim())}}return result}
async function execute(mutate=(s)=>s){
 let calls=0,listingReads=0;const stopped=Error('intentional end of original four-packet client contract check')
 try{await runSolugenixNative({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const packet=current.packets[calls++]
  if(!packet){listingReads++;assert.equal(calls,5);assert.equal(init.method,'POST');assert.equal(new URL(url).pathname.endsWith('/CareerPortalJobPostings/'),true);assert.equal(new URLSearchParams(init.body).get('method'),'CareerPortalJobPostings');throw stopped}
  assert.equal(url,packet.url);assert.equal(init.method,packet.method);assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual')
  const response=new Response(mutate(text(packet),url),{status:packet.status,headers:headers(packet)});Object.defineProperty(response,'url',{value:packet.finalUrl});return response
 }})}catch(error){return{error,calls,listingReads,stopped}}
 assert.fail('a four-packet client contract check cannot produce inventory')
}
test('complete original current iframe-sizing client passes only the reviewed program gate',async()=>{
 for(const p of current.packets){assert.equal(sha(bytes(p)),p.bodySHA256);assert.equal(sha(Buffer.from(p.rawHeadersBase64,'base64')),p.headerSHA256)}
 const {error,stopped,calls,listingReads}=await execute();assert.equal(error,stopped);assert.equal(calls,5);assert.equal(listingReads,1)
})
test('the sole current client change is the complete iframe-sizing declaration; all other program bytes match',()=>{
 const before=text(historical.responses.find(p=>p.requestedUrl===program)),after=text(current.packets.find(p=>p.url===program)),proof=current.programProof
 assert.equal(sha(before),proof.oldProgram.sha256);assert.equal(sha(after),proof.currentProgram.sha256)
 assert.equal(before.split(proof.functionBefore).length,2);assert.equal(after.split(proof.functionAfter).length,2)
 const left=before.replace(proof.functionBefore,''),right=after.replace(proof.functionAfter,'');assert.equal(left,right);assert.equal(sha(left),proof.completeOutsideChangedFunction.sha256)
})
for(const [name,change] of [
 ['appended bytes',s=>s+'\n'],
 ['changed anonymous listing operation',s=>s.replace('"CareerPortalJobPostings"','"OtherCareerPortalJobPostings"')],
 ['another iframe-sizing change',s=>s.replace("'min-height': '200px'","'min-height': '201px'")],
])test('unknown complete current program is rejected before native listing: '+name,async()=>{
 const original=text(current.packets.find(p=>p.url===program));assert.notEqual(change(original),original)
 const {error,calls,listingReads}=await execute((s,url)=>url===program?change(s):s)
 assert.match(error.message,/whole native full-detail program changed/);assert.equal(error.abortRetries,true);assert.equal(calls,4);assert.equal(listingReads,0)
})
test('a reviewed current program cannot confer authority on a changed employer portal account',async()=>{
 const portal=current.packets[1],match=text(portal).match(/data-ceipal-career-portal-id="[^"]+"/);assert.ok(match)
 const {error,calls,listingReads}=await execute((s,url)=>url===portal.url?s.replace(match[0],'data-ceipal-career-portal-id="different-account"'):s)
 assert.match(error.message,/own CEIPAL portal binding changed/);assert.equal(calls,3);assert.equal(listingReads,0)
})
test('the complete original current listing bot denial preserves HTTP400 and stops every further read',async()=>{
 const packets=[...current.packets,current.listingDenial];let calls=0
 await assert.rejects(runSolugenixNative({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const packet=packets[calls++];assert.ok(packet,'terminal denial must not trigger pages, details, login or application reads');assert.equal(url,packet.url);assert.equal(init.method,packet.method)
  assert.equal(sha(bytes(packet)),packet.bodySHA256);assert.equal(sha(Buffer.from(packet.rawHeadersBase64,'base64')),packet.headerSHA256)
  if(init.method==='POST'){assert.equal(String(init.body),packet.requestBody);assert.equal(sha(String(init.body)),packet.requestBodySHA256);assert.deepEqual(JSON.parse(text(packet)),{status:400,success:0,message:'Bot access is not allowed'})}
  const response=new Response(bytes(packet),{status:packet.status,headers:headers(packet)});Object.defineProperty(response,'url',{value:packet.finalUrl});return response
 }}),error=>{assert.equal(error.status,400);assert.equal(error.abortRetries,true);assert.match(error.message,/HTTP 400/);return true})
 assert.equal(calls,5)
})
