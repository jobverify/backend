import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
import {inspectAavasSelector} from './selectorContract.js'
import {parse} from 'acorn'

globalThis.fetch=async()=>{throw Error('Network forbidden in Aavas recorded-response tests')}
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-selector-20261206.json.gz',import.meta.url))))
const selector=fixture.packets.find(p=>p.url.includes('/multiselect-dropdown.min.js'))
const sentinel=Object.freeze({test:'first declared role reached'})
async function reachRole(transform=body=>body){
 const reads=[]
 await assert.rejects(run({now:()=>fixture.capturedAt,fetchPage:async url=>{
  reads.push(url)
  const packet=fixture.packets.find(p=>p.url===url)
  if(!packet){assert.match(url,/^https:\/\/www\.aavas\.in\/job-description\/[A-Za-z0-9=]+\/[A-Za-z0-9=,]+$/);throw sentinel}
  const html=Buffer.from(packet.bodyBase64,'base64').toString()
  assert.equal(createHash('sha256').update(html).digest('hex'),packet.sha256)
  return {status:packet.status,finalUrl:packet.url,html:packet===selector?transform(html):html}
 }}),error=>error===sentinel)
 assert.equal(reads.length,4)
}

test('current published selector reaches native role details after serializing selected city IDs',async()=>{
 assert.equal(fixture.synthetic,false)
 await reachRole()
})

test('equivalent direct array conversion remains a supported selector contract',async()=>{
 await reachRole(body=>{
  const changed=body.replace('let n=i.toString();$(`#country${t}`).attr("href",`/job-description/${l}/${n}`)', '$(`#country${t}`).attr("href",`/job-description/${l}/${i}`)')
  assert.notEqual(changed,body);return changed
 })
})

test('local city-controller variable renaming and whitespace do not change its meaning',()=>{
 const body=Buffer.from(selector.bodyBase64,'base64').toString()
 const fn=parse(body,{ecmaVersion:'latest'}).body.find(n=>n.type==='FunctionDeclaration'&&n.id.name==='handleChangeCityJoinTeam')
 const names={e:'selectedOptions',t:'rowIndex',l:'nativeJobId',i:'selectedCities',c:'option',n:'cityPath'}
 const renamed=body.slice(fn.start,fn.end).replace(/\b[etlicn]\b/g,word=>names[word]??word)
 const changed=body.slice(0,fn.start)+'\n/* equivalent local names */\n'+renamed+body.slice(fn.end)
 assert.notEqual(changed,body)
 assert.deepEqual(inspectAavasSelector(changed),inspectAavasSelector(body))
})

for(const [label,before,after] of [
 ['foreign destination','`/job-description/${l}/${n}`','`https://other.example/job-description/${l}/${n}`'],
 ['wrong job identity','`/job-description/${l}/${n}`','`/job-description/${t}/${n}`'],
 ['wrong row control','$(`#country${t}`).attr','$(`#country${l}`).attr'],
 ['unselected cities','c.selected&&i.push(c.value)','!c.selected&&i.push(c.value)'],
 ['city labels replacing native IDs','c.selected&&i.push(c.value)','c.selected&&i.push(c.text)'],
 ['changed branch serialization','let n=i.toString();','let n=i.join("|");'],
 ['changed state association','e.includes(String(t.branch_state))','e.includes(String(t.branch_city))'],
])test('selector rejects '+label,()=>{
 const body=Buffer.from(selector.bodyBase64,'base64').toString(),changed=body.replace(before,after)
 assert.notEqual(changed,body)
 assert.throws(()=>inspectAavasSelector(changed),error=>error.code==='AAVAS_NATIVE_CONTRACT_UNAVAILABLE')
})

test('a later event handler override cannot retain authority from an earlier definition',()=>{
 const body=Buffer.from(selector.bodyBase64,'base64').toString()
 assert.throws(()=>inspectAavasSelector(body+';handleChangeCityJoinTeam = function(){};'),/reassigned/)
 assert.throws(()=>inspectAavasSelector(body+';window.handleChangeCityJoinTeam = function(){};'),/reassigned/)
})
