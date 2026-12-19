import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import profile from './currentPublication20261218.json' with {type:'json'}
import {qualifyAmantraHome,qualifyAmantraCareers,qualifyAmantraDetail} from './currentNative20261218.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/discovery-20261218.json.gz',import.meta.url))))
const bodies=new Map(fixture.packets.map(packet=>[packet.requestedUrl,Buffer.from(packet.bodyBase64,'base64').toString('utf8')]))
const home=bodies.get(profile.home),careers=bodies.get(profile.careers),cards=qualifyAmantraCareers(careers).cards
const qa=cards.find(card=>card.title==='QA Manual'),qaHTML=bodies.get(qa.url),stamp='2026-12-18T22:00:00.000Z'
const inject=(html,value)=>html.replace('</body>',value+'</body>')
const dataOnlyMain=html=>{
 const node=readNativeDocument(html,{sourceRanges:true}).nodes(node=>node.tag==='script'&&node.attrs.src===profile.main)[0]
 const original=html.slice(node.sourceStart,node.sourceOpenEnd),changed=original.replace('type="module"','type="application/json"')
 assert.notEqual(original,changed);return html.slice(0,node.sourceStart)+changed+html.slice(node.sourceOpenEnd)
}

test('five original detail models preserve every published criteria section and native date absence',()=>{
 for(const card of cards){const job=qualifyAmantraDetail(bodies.get(card.url),card,stamp);assert.equal(job.sourceNativeRole.criteria.length,5);assert.equal(job.sourceNativeRole.card.title,card.title);assert.equal(job.postingDate,card===qa?'2026-02-12':null)}
})
for(const [name,mutate]of [
 ['hidden executable',html=>inject(html,'<div hidden><script src="https://example.invalid/other.js"></script></div>')],
 ['foreign script carrier',html=>inject(html,'<math><script src="https://example.invalid/other.js"></script></math>')],
 ['object fallback',html=>inject(html,'<object data="https://example.invalid/widget"></object>')],
 ['active event handler',html=>inject(html,'<img src="/x.png" onerror="unknown()">')],
 ['CSS-hidden handoff',html=>html.replace('href="./careers"','style="opacity:0" href="./careers"')],
 ['data-only main instead of executable',dataOnlyMain],
 ['extra active stylesheet',html=>inject(html,'<style>a { display:none }</style>')],
])test('publisher admission rejects '+name,()=>{const changed=mutate(home);assert.notEqual(changed,home);assert.throws(()=>qualifyAmantraHome(changed))})
test('true HTML template scripts and CSS remain inert',()=>{
 assert.deepEqual(qualifyAmantraHome(inject(home,'<template><style>a{display:none}</style><script src="https://example.invalid/ignored.js"></script></template>')),qualifyAmantraHome(home))
})
for(const [name,mutate]of [
 ['criteria image',html=>html.replace('data-framer-name="Requirements"','data-framer-name="Requirements"').replace('class="framer-mygboc"','class="framer-mygboc"').replace('</ul></div></div><div class="framer-1kyjfm9"','<img src="/requirements.png"></ul></div></div><div class="framer-1kyjfm9"')],
 ['criteria inline background',html=>html.replace('class="framer-mygboc" data-framer-name="Requirements" data-framer-component-type="RichTextContainer" style="transform:none"','class="framer-mygboc" data-framer-name="Requirements" data-framer-component-type="RichTextContainer" style="transform:none;background-image:url(/criteria.png)"')],
 ['criteria wrapper background',html=>html.replace('class="framer-x1qc4k" data-framer-name="03"','class="framer-x1qc4k" data-framer-name="03" style="background-image:url(/criteria.png)"')],
 ['hidden required criteria',html=>html.replace('class="framer-mygboc"','hidden class="framer-mygboc"')],
 ['invalid original calendar date',html=>html.replaceAll('February 12, 2026','February 31, 2026')],
 ['future original posting date',html=>html.replaceAll('February 12, 2026','February 12, 2027')],
 ['structured date conflict',html=>html.replace('"datePosted":"February 12, 2026"','"datePosted":"February 13, 2026"')],
 ['different collection item',html=>html.replace('FbIC0xJQe','NotTheOwnRole')],
 ['changed apply destination',html=>html.replaceAll('mailto:careers@amantra.ai','mailto:elsewhere@example.invalid')],
])test('detail qualification holds '+name,()=>{const changed=mutate(qaHTML);assert.notEqual(changed,qaHTML,'Mutation must reach original bytes');assert.throws(()=>qualifyAmantraDetail(changed,qa,stamp))})
test('unqualified native locality does not inherit India from employer or other roles',()=>{
 const altered=qualifyAmantraCareers(careers.replaceAll('Indore','Swindon')).cards.find(card=>card.id===qa.id)
 assert.throws(()=>qualifyAmantraDetail(qaHTML.replaceAll('Indore','Swindon'),altered,stamp),/country remains unknown/)
})
test('native title conflict is held',()=>assert.throws(()=>qualifyAmantraDetail(qaHTML,{...qa,title:'Different QA title'},stamp),/title identity/))
test('zero limit returns no acquired rows, never verified empty or cleanup',async()=>{
 let calls=0;const jobs=await run({maxJobs:0,fetchImpl:()=>{calls++;throw Error('No acquisition')},now:()=>stamp})
 assert.equal(calls,0);assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const maxJobs of [-1,0.5,Infinity,NaN,'5'])test('invalid maxJobs rejected without acquisition: '+String(maxJobs),async()=>{
 let calls=0;await assert.rejects(run({maxJobs,fetchImpl:()=>{calls++;throw Error('No acquisition')}}),/invalid maxJobs/);assert.equal(calls,0)
})
test('unadvertised index page cannot be requested as an advertised vacancy',async()=>{
 let calls=0;await assert.rejects(run({roleUrlsToFetch:[profile.careers+'/hr-executive'],fetchImpl:()=>{calls++;throw Error('No acquisition')}}),/unbound requested role subset/);assert.equal(calls,0)
})
test('body-only callback cannot certify original HTTP metadata',async()=>{
 let calls=0;await assert.rejects(run({fetchText:()=>{calls++;return home}}),/Original HTTP metadata/);assert.equal(calls,0)
})
test('caller abort reason is retained by identity before any acquisition',async()=>{
 const reason=Error('caller stopped'),controller=new AbortController();controller.abort(reason)
 await assert.rejects(run({signal:controller.signal,fetchImpl:()=>{throw Error('No acquisition')}}),error=>error===reason)
})
for(const status of [401,403,429])test('known HTTP '+status+' stops without reading even a rejected disposal body',async()=>{
 let calls=0,reads=0,cancels=0
 await assert.rejects(run({fetchImpl:async()=>{calls++;return{status,url:profile.home,headers:new Headers({'content-type':'text/html'}),body:{getReader(){reads++;throw Error('must not read')},cancel(){cancels++;throw Error('disposal failure')}}}}}),error=>error.status===status)
 assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})
test('source timeout bounds a never-settling original fetch',async()=>{
 let calls=0;const began=performance.now()
 await assert.rejects(run({sourceTimeoutMs:40,fetchImpl:()=>{calls++;return new Promise(()=>{})}}),error=>error.name==='TimeoutError')
 assert.equal(calls,1);assert.ok(performance.now()-began<1000)
})
