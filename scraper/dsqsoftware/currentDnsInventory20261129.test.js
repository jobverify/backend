import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import {run,CANDIDATE_FIRST_PARTY_HOSTS} from './script.js'

const current=JSON.parse(fs.readFileSync(new URL('./test-data/current-dns-20261129.json',import.meta.url),'utf8'))
test('genuine current wildcard candidate resolution remains unqualified for employer jobs',async()=>{
 assert.equal(current.rows.length,24);assert.equal(current.rows.filter(row=>row.addresses?.length).length,4)
 let calls=0
 await assert.rejects(run({resolveHosts:async hosts=>{calls++;assert.deepEqual(hosts,CANDIDATE_FIRST_PARTY_HOSTS);return current.allAddresses}}),/first-party hosts now resolve/)
 assert.equal(calls,1)
})
test('no DNS answers cannot become a verified zero-job inventory',async()=>{
 let calls=0
 await assert.rejects(run({resolveHosts:async()=>{calls++;return[]}}),error=>error.code==='DSQ_SOFTWARE_DNS_UNAVAILABLE'
  &&error.failureKind==='network_or_timeout'&&error.softFailure===true&&error.sourceScopeComplete===false
  &&error.sourceListingComplete===false&&error.lifecycleCleanupAllowed===false&&error.companyIndiaTotal===null&&error.companyGlobalTotal===null)
 assert.equal(calls,1)
})
test('malformed resolver output is a contract failure rather than DNS absence',async()=>{
 for(const value of [null,{},'', ['not an address'],[null]])await assert.rejects(run({resolveHosts:async()=>value}),/DNS result contract/)
})
test('a pre-cancelled caller cannot admit native DNS work',async()=>{
 const controller=new AbortController(),reason=Error('cancel DNS');controller.abort(reason);let calls=0
 await assert.rejects(run({signal:controller.signal,resolveHosts:async()=>{calls++;return[]}}),error=>error===reason)
 assert.equal(calls,0)
})
test('caller reason remains primary after asynchronous resolver failure',async()=>{
 const controller=new AbortController(),reason=Error('cancel DNS')
 await assert.rejects(run({signal:controller.signal,resolveHosts:async()=>{controller.abort(reason);throw Error('later resolver failure')}}),error=>error===reason)
})
