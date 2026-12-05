import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {parseCheckmarxBoard} from './nativeContract.js'
import {readNativeData} from './nativeData.js'

const capture=JSON.parse(gunzipSync(readFileSync(new URL('./test-inputs/current-referral-20261129.json.gz',import.meta.url))))
const packet=capture.packet,bytes=Buffer.from(packet.bodyBase64,'base64'),html=bytes.toString('utf8')
const digest=value=>createHash('sha256').update(value).digest('hex')
assert.equal(bytes.length,packet.bodyBytes)
assert.equal(digest(bytes),packet.bodySHA256)
assert.equal(digest(Buffer.from(packet.rawHeadersBase64,'base64')),packet.headerSHA256)
assert.equal(packet.bodyComplete,true)
const rows=readNativeData(html,'COMPANY_POSITIONS_DATA'),options={now:capture.capturedAt}
const changed=mutate=>html.replace(/(\bCOMPANY_POSITIONS_DATA\s*=\s*)([^\r\n]+)/,(_match,prefix,line)=>{
  const next=structuredClone(rows)
  mutate(next.find(row=>row.uid==='BF.475'),next)
  return prefix+JSON.stringify(next).replaceAll('<','\\u003C').replaceAll('>','\\u003E')+(line.match(/[,;]\s*$/)?.[0]||'')
})
const official=(row,mutate)=>{const url=new URL(row.url_active_page);mutate(url);row.url_active_page=url.href;row.url_detected_page=url.href}

test('complete current original foreign referral retains22 native records and both unchanged India identities',()=>{
  const board=parseCheckmarxBoard(html,options)
  assert.deepEqual(board.rows,rows)
  assert.equal(board.rows.length,22)
  assert.deepEqual(board.rows.filter(row=>row.location.country==='IN').map(row=>row.uid),['5D.474','C7.471'])
  const foreign=board.rows.find(row=>row.uid==='BF.475')
  assert.equal(foreign.location.country,'SG')
  assert.equal(foreign.is_internal,false)
  assert.equal(digest(new URL(foreign.url_active_page).search.slice(1)),'d550e87e39bbd1f447c234f9238f6ee37e23d7e2087596b1aa856dff8f7702a5')
  assert.equal(new URL(foreign.url_comeet_hosted_page).search,'')
  assert.equal(new URL(foreign.url_comeet_hosted_page).hash,'')
  assert.equal(board.companyGlobalTotal,null)
  assert.equal(board.companyIndiaTotal,null)
})

for(const[label,mutate]of[
  ['changed referral bytes',row=>official(row,url=>{url.search+='&unqualified=true'})],
  ['a truncated referral',row=>official(row,url=>{url.search='?pms_email=changed'})],
  ['a trailing slash path',row=>official(row,url=>{url.pathname+='/'})],
  ['another employer host',row=>official(row,url=>{url.hostname='foreign.invalid'})],
  ['another role path',row=>official(row,url=>{url.pathname='/job-openings/position/00.000'})],
  ['URL credentials',row=>official(row,url=>{url.username='unqualified'})],
  ['an unreviewed fragment',row=>official(row,url=>{url.hash='#Hiring'})],
  ['a public native URL query',row=>{row.url_comeet_hosted_page+='?country=IN';row.url_recruit_hosted_page=row.url_comeet_hosted_page}],
  ['a public native URL fragment',row=>{row.url_comeet_hosted_page+='#Hiring';row.url_recruit_hosted_page=row.url_comeet_hosted_page}],
  ['employee-only visibility',row=>{row.is_internal=true}],
  ['another native foreign country',row=>{row.location.country='IL'}],
  ['an India country substitution',row=>{row.location.country='IN'}],
  ['a missing native country',row=>{row.location.country=''}],
  ['conflicting detected URL',row=>{row.url_detected_page+='?changed'}],
])test('current foreign referral still rejects '+label,()=>{
  assert.throws(()=>parseCheckmarxBoard(changed(mutate),options),/Checkmarx native contract:/)
})
