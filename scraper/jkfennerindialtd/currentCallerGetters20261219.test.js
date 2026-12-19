import test from 'node:test'
import assert from 'node:assert/strict'
import {run} from './script.js'
import {runCurrentObservedJkFenner} from './currentObserved20261219.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const provider=getScraperCatalog().find(p=>p.source==='jkfennerindialtd')
for(const [entry,invoke]of [['public',run],['direct',runCurrentObservedJkFenner],['registered',options=>createCatalogScraper(provider).run(options)]])for(const trigger of ['fetchText','fetchImpl','maxRequests'])for(const reason of [null,Object.freeze({owner:'caller',trigger})])test(`${entry} stops all later option getters after ${trigger} abort (${reason===null?'null':'frozen'})`,async()=>{
 const caller=new AbortController(),visited=[],after=[],counts={signal:0,HTTP:0}
 const get=key=>{visited.push(key);if(caller.signal.aborted)after.push(key);if(key===trigger)caller.abort(reason)}
 const options={get signal(){counts.signal++;return caller.signal},get fetchText(){get('fetchText');return undefined},get fetchImpl(){get('fetchImpl');return async()=>{counts.HTTP++;throw Error('No HTTP after abort')}},get maxRequests(){get('maxRequests');return 64},get onAudit(){get('onAudit');return()=>{throw Error('No audit after abort')}}}
 await assert.rejects(invoke(options),e=>e===reason)
 assert.equal(counts.HTTP,0);assert.deepEqual(after,[]);assert.equal(visited.at(-1),trigger)
 assert.equal(counts.signal,entry==='registered'?2:1)
})
