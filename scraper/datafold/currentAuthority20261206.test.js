import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {currentDatafoldAuthority,BOARD} from './currentOwnConsumer20261121.js'

const packet=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-careers-20261206.json.gz',import.meta.url))))
const original=Buffer.from(packet.bodyBase64,'base64').toString('utf8')
const qualify=html=>currentDatafoldAuthority(html,packet.observedAt)
const exact=(before,after)=>{assert.equal(original.split(before).length,2,'Unique original mutation');return original.replace(before,()=>after)}
const organization=edit=>{
 const match=[...original.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].find(m=>JSON.parse(m[1])['@type']==='Organization')
 assert(match);const value=JSON.parse(match[1]);edit(value);return exact(match[1],JSON.stringify(value))
}

test('Current Datafold careers publisher and same-record native job program qualify without executing code',()=>{
 const result=qualify(original)
 assert.equal(result.publisher,'Datafold');assert.equal(result.board,BOARD)
 assert.equal(result.programme.connected,true)
 assert.equal(result.programme.requestEndpoint,'https://jobs.ashbyhq.com/api/non-user-graphql')
 assert.equal(result.nativeProgramsExecuted,false)
 assert.deepEqual(result.programme.browserScriptDeclarations,[{url:'https://www.googletagmanager.com/gtag/js?id=G-Y2WJ1FSBEC',programmeIndex:1,executed:false},{url:'https://snap.licdn.com/li.lms-analytics/insight.min.js',programmeIndex:2,executed:false}])
})

for(const[name,edit]of[
 ['another company social profile',org=>org.sameAs[2]='https://github.com/other-company'],
 ['social account substituted for primary publisher URL',org=>org.url='https://github.com/datafold'],
 ['foreign legal employer name',org=>org.name='Other Company'],
 ['social identity with an unrelated query',org=>org.sameAs[0]+='?employer=other'],
])test('Current Datafold publisher rejects '+name,()=>assert.throws(()=>qualify(organization(edit))))

for(const[name,before,after]of[
 ['another native board','const ASHBY_URL = "https://jobs.ashbyhq.com/datafold";','const ASHBY_URL = "https://jobs.ashbyhq.com/other";'],
 ['another query account','const ASHBY_ORG = "datafold";','const ASHBY_ORG = "other";'],
 ['different role URL identity','applyUrl: `${ASHBY_URL}/${job.id}`','applyUrl: `${ASHBY_URL}/${job.title}`'],
 ['filtered board inventory','(board?.jobPostings ?? []).map','(board?.jobPostings ?? []).slice(1).map'],
 ['replaced role title','${esc(job.title)}</h3>','${esc("Different")}</h3>'],
 ['unconditional redirect','if (jid && /^[0-9a-f-]{36}$/i.test(jid))','if (true)'],
 ['hidden recruitment mount','id="careers-jobs-root"','id="careers-jobs-root" hidden'],
 ['location object escaping to unknown code',String.raw`live: /^(www\.)?datafold\.com$/.test(location.hostname)`, 'live: unknownLocationConsumer(location)'],
 ['navigation property mutation','window.dataLayer = window.dataLayer || [];','location.hostname = "other.invalid"; window.dataLayer = window.dataLayer || [];'],
 ['request function replacement in neighboring page code','window.dataLayer = window.dataLayer || [];','window.fetch = function () {}; window.dataLayer = window.dataLayer || [];'],
])test('Current Datafold authority rejects '+name,()=>assert.throws(()=>qualify(exact(before,after))))

test('External browser script declarations remain unexecuted provenance rather than native inventory authority',()=>{
 const result=qualify(exact('https://www.googletagmanager.com/gtag/js?id=G-Y2WJ1FSBEC','https://assets.example.invalid/new-analytics.js'))
 assert.equal(result.board,BOARD)
 assert.equal(result.rendererOrUIActivationVerified,false)
 assert.equal(result.programme.browserScriptDeclarations[0].url,'https://assets.example.invalid/new-analytics.js')
 assert.equal(result.programme.browserScriptDeclarations[0].executed,false)
})
